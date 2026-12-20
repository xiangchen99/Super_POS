use chrono::{TimeZone, Utc};
use golden_dragon_core::{
    Action, BatchPayMethod, Cents, CustomerAddress, Discount, DraftEdit, Order, OrderDetails,
    OrderId, Payment, PrinterSettings, Register, Status,
};
use tempfile::tempdir;
use uuid::Uuid;

fn edit(register: &mut Register, edit: DraftEdit) {
    let id = register.view().unwrap().draft.id;
    register.apply(Action::EditDraft { id, edit }).unwrap();
}

fn add_simple_item(register: &mut Register) -> (OrderId, Cents) {
    let view = register.view().unwrap();
    let item_id = view
        .catalog
        .items
        .iter()
        .find(|item| item.groups.is_empty() && !item.sold_out)
        .unwrap()
        .id;
    edit(
        register,
        DraftEdit::Add {
            item_id,
            options: Vec::new(),
        },
    );
    let view = register.view().unwrap();
    (view.draft.id, view.draft_totals.total)
}

fn apply_order(register: &mut Register, action: Action) -> Order {
    register.apply(action).unwrap().order.unwrap()
}

#[test]
fn a_cash_sale_survives_reopen_and_retry() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("demo.sqlite3");
    let mut register = Register::open(&path, true).unwrap();
    let (id, expected_total) = add_simple_item(&mut register);
    let received = Cents(1_000);
    let cash = || Action::TakeCash {
        id,
        expected_total,
        received,
    };

    let error = register
        .apply(Action::TakeCash {
            id,
            expected_total,
            received: Cents(0),
        })
        .unwrap_err();
    assert!(error.to_string().contains("covers the total"));
    assert_eq!(register.view().unwrap().draft.id, id);
    assert!(register.history(None).unwrap().is_empty());

    let first = apply_order(&mut register, cash());
    assert_ne!(register.view().unwrap().draft.id, id);
    assert!(matches!(
        first.saved.status,
        Status::Paid { payment: Payment::Cash { received: Cents(1_000), change }, .. }
        if change == Cents(received.0 - expected_total.0)
    ));
    drop(register);

    let mut reopened = Register::open(&path, false).unwrap();
    let retry = apply_order(&mut reopened, cash());
    assert_eq!(retry.number, first.number);
    assert_eq!(retry.id, first.id);
    assert_eq!(reopened.history(None).unwrap().len(), 1);
    assert!(reopened.view().unwrap().draft.lines.is_empty());
}

#[test]
fn a_pickup_uses_its_original_prices_after_menu_edits_and_backup_restore() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("demo.sqlite3");
    let backup = directory.path().join("backup.sqlite3");
    let mut register = Register::open(&path, true).unwrap();
    let view = register.view().unwrap();
    let item = view
        .catalog
        .items
        .iter()
        .find(|item| !item.groups.is_empty())
        .unwrap();
    let sold_out = view
        .catalog
        .items
        .iter()
        .find(|item| item.sold_out)
        .unwrap();
    let id = view.draft.id;

    for item_id in [item.id, sold_out.id] {
        assert!(
            register
                .apply(Action::EditDraft {
                    id,
                    edit: DraftEdit::Add {
                        item_id,
                        options: Vec::new()
                    },
                })
                .is_err()
        );
    }
    assert!(register.view().unwrap().draft.lines.is_empty());

    let rice = &item.groups[0].options[1];
    edit(
        &mut register,
        DraftEdit::Add {
            item_id: item.id,
            options: vec![rice.id],
        },
    );
    edit(&mut register, DraftEdit::PhonePickup);
    assert!(register.apply(Action::SubmitPickup { id }).is_err());

    let promised_at = Utc.with_ymd_and_hms(2026, 12, 1, 0, 30, 0).unwrap();
    edit(
        &mut register,
        DraftEdit::PickupDetails {
            name: "Lin".into(),
            phone: "(555) 010-1234".into(),
            promised_at: Some(promised_at),
            note: String::new(),
        },
    );
    drop(register);

    let mut register = Register::open(&path, true).unwrap();
    assert_eq!(register.view().unwrap().draft.id, id);
    let order = apply_order(&mut register, Action::SubmitPickup { id });
    assert!(matches!(order.saved.status, Status::Unpaid));
    assert!(
        matches!(order.saved.ticket.details, OrderDetails::PhonePickup { promised_at: Some(at), .. } if at == promised_at)
    );
    assert_eq!(order.saved.ticket.totals.subtotal, Cents(1_545));
    assert_eq!(order.saved.ticket.totals.tax, Cents(124));
    assert_eq!(order.saved.ticket.lines[0].modifiers[0].name, "Fried rice");

    let replay = apply_order(&mut register, Action::SubmitPickup { id });
    assert_eq!(replay.number, order.number);
    let mut catalog = register.view().unwrap().catalog;
    catalog.tax_milli_percent = Some(0);
    let changed = catalog
        .items
        .iter_mut()
        .find(|entry| entry.id == item.id)
        .unwrap();
    changed.name = "Updated entrée".into();
    changed.price = Cents(2_500);
    changed.sold_out = true;
    register.apply(Action::SaveCatalog { catalog }).unwrap();

    register.backup(&backup).unwrap();
    assert!(register.backup(&backup).is_err());
    drop(register);
    let mut restored = Register::open(&backup, false).unwrap();
    let waiting = restored.view().unwrap().open_orders.pop().unwrap();
    assert_eq!(waiting.saved.ticket.totals, order.saved.ticket.totals);
    assert_eq!(waiting.saved.ticket.lines[0].name, item.name);

    let attempt_id = Uuid::new_v4();
    let expected_total = waiting.saved.ticket.totals.total;
    apply_order(
        &mut restored,
        Action::BeginCard {
            id,
            expected_total,
            attempt_id,
        },
    );
    drop(restored);

    let mut restored = Register::open(&backup, false).unwrap();
    assert!(matches!(
        restored.view().unwrap().open_orders[0].saved.status,
        Status::CardPending { .. }
    ));
    for _ in 0..2 {
        let paid = apply_order(
            &mut restored,
            Action::ResolveCard {
                id,
                attempt_id,
                approved: true,
            },
        );
        assert!(matches!(
            paid.saved.status,
            Status::Paid {
                payment: Payment::Card { .. },
                ..
            }
        ));
        assert_eq!(paid.number, order.number);
    }
    assert!(restored.view().unwrap().open_orders.is_empty());
    assert_eq!(restored.history(None).unwrap().len(), 1);
}

#[test]
fn cleared_card_attempt_cannot_be_replayed_against_the_open_order() {
    let mut register = Register::open(":memory:", true).unwrap();
    let (id, expected_total) = add_simple_item(&mut register);
    let original = Uuid::new_v4();
    let begin = |attempt_id| Action::BeginCard {
        id,
        expected_total,
        attempt_id,
    };
    let resolve = |attempt_id, approved| Action::ResolveCard {
        id,
        attempt_id,
        approved,
    };

    let first = apply_order(&mut register, begin(original));
    let retry = apply_order(&mut register, begin(original));
    assert_eq!(first.number, retry.number);
    assert!(register.apply(Action::CancelOrder { id }).is_err());
    let (next_id, next_total) = add_simple_item(&mut register);
    assert!(
        register
            .apply(Action::BeginCard {
                id: next_id,
                expected_total: next_total,
                attempt_id: Uuid::new_v4(),
            })
            .is_err()
    );

    let unpaid = apply_order(&mut register, resolve(original, false));
    assert!(matches!(unpaid.saved.status, Status::Unpaid));
    assert!(register.apply(begin(original)).is_err());

    let next = Uuid::new_v4();
    apply_order(&mut register, begin(next));
    assert!(register.apply(resolve(original, true)).is_err());
    let pending = register.view().unwrap().open_orders.pop().unwrap();
    assert!(
        matches!(pending.saved.status, Status::CardPending { attempt_id } if attempt_id == next)
    );
    apply_order(&mut register, resolve(next, false));
    let cancelled = apply_order(&mut register, Action::CancelOrder { id });
    assert!(matches!(cancelled.saved.status, Status::Cancelled { .. }));
    assert!(register.view().unwrap().open_orders.is_empty());
    assert_eq!(register.view().unwrap().draft.id, next_id);
}

#[test]
fn a_new_live_register_requires_explicit_tax_setup() {
    let mut register = Register::open(":memory:", false).unwrap();
    let view = register.view().unwrap();
    assert!(view.catalog.items.is_empty());
    assert_eq!(view.catalog.tax_milli_percent, None);

    let demo = Register::open(":memory:", true).unwrap();
    let mut catalog = demo.view().unwrap().catalog;
    catalog.tax_milli_percent = None;
    register.apply(Action::SaveCatalog { catalog }).unwrap();
    let (id, expected_total) = add_simple_item(&mut register);
    let failure = register
        .apply(Action::TakeCash {
            id,
            expected_total,
            received: Cents(1_000),
        })
        .unwrap_err();
    assert!(failure.to_string().contains("Set the store tax rate"));
    assert!(register.history(None).unwrap().is_empty());
}

#[test]
fn checkout_accepts_a_tax_rate_with_three_decimal_places() {
    let mut register = Register::open(":memory:", true).unwrap();
    let mut catalog = register.view().unwrap().catalog;
    catalog.tax_milli_percent = Some(8_875);
    catalog
        .items
        .iter_mut()
        .find(|item| item.groups.is_empty())
        .unwrap()
        .price = Cents(20_000);
    register.apply(Action::SaveCatalog { catalog }).unwrap();
    let (id, expected_total) = add_simple_item(&mut register);
    let order = apply_order(
        &mut register,
        Action::TakeCash {
            id,
            expected_total,
            received: Cents(22_000),
        },
    );
    assert_eq!(order.saved.ticket.totals.tax, Cents(1_775));
    assert_eq!(order.saved.ticket.tax_milli_percent, 8_875);
}

#[test]
fn bilingual_menu_names_survive_checkout_and_reopen() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("bilingual.sqlite3");
    let mut register = Register::open(&path, true).unwrap();
    let view = register.view().unwrap();
    assert_eq!(
        view.catalog.categories[0].name_zh.as_deref(),
        Some("招牌推荐")
    );
    let item = view
        .catalog
        .items
        .iter()
        .find(|item| !item.groups.is_empty())
        .unwrap();
    let item_zh = item.name_zh.clone();
    let rice = &item.groups[0].options[1];
    let rice_zh = rice.name_zh.clone();
    let id = view.draft.id;

    edit(
        &mut register,
        DraftEdit::Add {
            item_id: item.id,
            options: vec![rice.id],
        },
    );
    let total = register.view().unwrap().draft_totals.total;
    let paid = apply_order(
        &mut register,
        Action::TakeCash {
            id,
            expected_total: total,
            received: Cents(2_000),
        },
    );
    assert_eq!(paid.saved.ticket.lines[0].name_zh, item_zh);
    assert_eq!(paid.saved.ticket.lines[0].modifiers[0].name_zh, rice_zh);

    // Strip name_zh to verify backward compatibility with single-language catalogs.
    let mut catalog = register.view().unwrap().catalog;
    for category in &mut catalog.categories {
        category.name_zh = None;
    }
    for entry in &mut catalog.items {
        entry.name_zh = None;
        for group in &mut entry.groups {
            group.name_zh = None;
            for option in &mut group.options {
                option.name_zh = None;
            }
        }
    }
    register.apply(Action::SaveCatalog { catalog }).unwrap();

    // Empty Some("") must be rejected by validation.
    let mut bad_catalog = register.view().unwrap().catalog;
    bad_catalog.categories[0].name_zh = Some("   ".into());
    assert!(
        register
            .apply(Action::SaveCatalog {
                catalog: bad_catalog
            })
            .is_err()
    );
    drop(register);

    let reopened = Register::open(&path, false).unwrap();
    let history = reopened.history(None).unwrap();
    assert_eq!(history[0].saved.ticket.lines[0].name_zh, item_zh);
    assert_eq!(
        history[0].saved.ticket.lines[0].modifiers[0].name_zh,
        rice_zh
    );
    assert_eq!(reopened.view().unwrap().catalog.categories[0].name_zh, None);
}

#[test]
fn multiple_open_orders_can_be_saved_modified_paid_and_cancelled() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("multi.sqlite3");
    let mut register = Register::open(&path, true).unwrap();

    // Save first Walk-In order.
    let (id1, _) = add_simple_item(&mut register);
    let simple_item_id = register.view().unwrap().draft.lines[0].item_id;
    let first = apply_order(&mut register, Action::SaveOrder { id: id1 });
    assert_eq!(first.number, 1);
    assert_eq!(register.view().unwrap().open_orders.len(), 1);
    assert!(register.view().unwrap().draft.lines.is_empty());

    // Save second Walk-In order concurrently.
    let (id2, _) = add_simple_item(&mut register);
    let second = apply_order(&mut register, Action::SaveOrder { id: id2 });
    assert_eq!(second.number, 2);
    assert_eq!(register.view().unwrap().open_orders.len(), 2);

    // Modify order #1: increase qty, switch to PhonePickup with details.
    let line_id = first.saved.ticket.lines[0].id;
    let updated = apply_order(
        &mut register,
        Action::EditOrder {
            id: id1,
            edit: DraftEdit::Increase { line_id },
        },
    );
    assert_eq!(updated.saved.ticket.lines[0].quantity, 2);
    assert!(updated.saved.ticket.totals.total.0 > first.saved.ticket.totals.total.0);

    apply_order(
        &mut register,
        Action::EditOrder {
            id: id1,
            edit: DraftEdit::PhonePickup,
        },
    );
    let updated = apply_order(
        &mut register,
        Action::EditOrder {
            id: id1,
            edit: DraftEdit::PickupDetails {
                name: "Mei".into(),
                phone: "732-555-0199".into(),
                promised_at: None,
                note: String::new(),
            },
        },
    );
    assert!(matches!(
        updated.saved.ticket.details,
        OrderDetails::PhonePickup { .. }
    ));
    drop(register);

    // Reopen and verify both open orders persisted.
    let mut reopened = Register::open(&path, false).unwrap();
    assert_eq!(reopened.view().unwrap().open_orders.len(), 2);

    // Emptying order #1 blocks payment until an item is added back.
    let emptied = apply_order(
        &mut reopened,
        Action::EditOrder {
            id: id1,
            edit: DraftEdit::Remove { line_id },
        },
    );
    assert!(emptied.saved.ticket.lines.is_empty());
    assert!(
        reopened
            .apply(Action::TakeCash {
                id: id1,
                expected_total: Cents(0),
                received: Cents(500),
            })
            .is_err()
    );
    let refilled = apply_order(
        &mut reopened,
        Action::EditOrder {
            id: id1,
            edit: DraftEdit::Add {
                item_id: simple_item_id,
                options: Vec::new(),
            },
        },
    );
    let paid_total = refilled.saved.ticket.totals.total;
    let paid = apply_order(
        &mut reopened,
        Action::TakeCash {
            id: id1,
            expected_total: paid_total,
            received: Cents(1_000),
        },
    );
    assert!(matches!(paid.saved.status, Status::Paid { .. }));

    // Modifying a paid order must fail.
    assert!(
        reopened
            .apply(Action::EditOrder {
                id: id1,
                edit: DraftEdit::Add {
                    item_id: simple_item_id,
                    options: Vec::new(),
                },
            })
            .is_err()
    );

    // Cancelling order #2 removes it from open_orders and blocks editing.
    let cancelled = apply_order(&mut reopened, Action::CancelOrder { id: id2 });
    assert!(matches!(cancelled.saved.status, Status::Cancelled { .. }));
    assert!(reopened.view().unwrap().open_orders.is_empty());
    assert!(
        reopened
            .apply(Action::EditOrder {
                id: id2,
                edit: DraftEdit::Add {
                    item_id: simple_item_id,
                    options: Vec::new(),
                },
            })
            .is_err()
    );
    assert_eq!(reopened.history(None).unwrap().len(), 2);
}

#[test]
fn phase_one_condiments_custom_price_discount_tip_send_part_reorder_and_unpaid() {
    let mut register = Register::open(":memory:", true).unwrap();
    let (id, _) = add_simple_item(&mut register);
    let order = apply_order(&mut register, Action::SaveOrder { id });
    let line_id = order.saved.ticket.lines[0].id;

    // 1. Add free-form condiment with upcharge.
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::AddCondiment {
                line_id,
                name: "NO onion".into(),
                name_zh: Some("不要洋葱".into()),
                price: Cents(150),
            },
        },
    );
    assert_eq!(order.saved.ticket.lines[0].modifiers.len(), 1);
    assert_eq!(order.saved.ticket.totals.subtotal, Cents(345));

    // 2. Add custom Special Dish (bypasses catalog lookup).
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::AddCustom {
                name: "Chef Special".into(),
                name_zh: Some("厨师特菜".into()),
                price: Cents(1_000),
                taxable: true,
            },
        },
    );
    let custom_line = order.saved.ticket.lines[1].id;
    assert!(order.saved.ticket.lines[1].is_custom);
    assert_eq!(order.saved.ticket.totals.subtotal, Cents(1_345));

    // 3. Modify price & comp (Free) via SetLinePrice.
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::SetLinePrice {
                line_id: custom_line,
                price: Cents(655),
            },
        },
    );
    assert_eq!(order.saved.ticket.totals.subtotal, Cents(1_000));

    // 4. Pre-tax 10% discount (demo tax rate is 8%).
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::SetDiscount {
                discount: Some(Discount::Percent { basis_points: 1000 }),
            },
        },
    );
    assert_eq!(order.saved.ticket.totals.discount, Cents(100));
    assert_eq!(order.saved.ticket.totals.tax, Cents(72));
    assert_eq!(order.saved.ticket.totals.total, Cents(972));

    // 5. MarkSent tracks sent_quantity and delta after adding another item.
    let order = apply_order(&mut register, Action::MarkSent { id });
    assert_eq!(order.saved.ticket.lines[0].sent_quantity, 1);
    assert_eq!(order.saved.ticket.lines[1].sent_quantity, 1);
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::Increase {
                line_id: custom_line,
            },
        },
    );
    assert_eq!(order.saved.ticket.lines[1].quantity, 2);
    assert_eq!(order.saved.ticket.lines[1].sent_quantity, 1);

    // 6. Add tip and verify Fixed discount.
    let _order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::SetDiscount {
                discount: Some(Discount::Fixed { amount: Cents(200) }),
            },
        },
    );
    let order = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::SetTip { tip: Cents(300) },
        },
    );
    assert_eq!(order.saved.ticket.totals.tip, Cents(300));
    assert_eq!(order.saved.ticket.totals.discount, Cents(200));

    // 7. ReOrder clones into a new numbered unpaid order with sent_quantity = 0 and tip = 0.
    let clone = apply_order(&mut register, Action::ReOrder { id });
    assert_ne!(clone.id, id);
    assert_ne!(clone.number, order.number);
    assert!(matches!(clone.saved.status, Status::Unpaid));
    assert_eq!(clone.saved.ticket.tip, Cents(0));
    assert!(
        clone
            .saved
            .ticket
            .lines
            .iter()
            .all(|l| l.sent_quantity == 0)
    );

    // 8. Pay original by card, add post-payment tip, then reopen with MarkUnpaid.
    let attempt_id = Uuid::new_v4();
    let expected_total = order.saved.ticket.totals.total;
    apply_order(
        &mut register,
        Action::BeginCard {
            id,
            expected_total,
            attempt_id,
        },
    );
    apply_order(
        &mut register,
        Action::ResolveCard {
            id,
            attempt_id,
            approved: true,
        },
    );
    let tipped = apply_order(
        &mut register,
        Action::EditOrder {
            id,
            edit: DraftEdit::SetTip { tip: Cents(400) },
        },
    );
    assert_eq!(tipped.saved.ticket.totals.tip, Cents(400));

    let reopened = apply_order(&mut register, Action::MarkUnpaid { id });
    assert!(matches!(reopened.saved.status, Status::Unpaid));
}

#[test]
fn phase_two_migration_customers_delivery_driver_and_dine_in() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("v1.sqlite3");

    // Seed a real v1 database (without customers table).
    {
        let mut r = Register::open(&path, true).unwrap();
        let (id, _) = add_simple_item(&mut r);
        apply_order(&mut r, Action::SaveOrder { id });
    }
    {
        let conn = rusqlite::Connection::open(&path).unwrap();
        conn.execute_batch("DROP TABLE customers; PRAGMA user_version = 1;")
            .unwrap();
    }

    // Reopening migrates v1 -> v2 without losing existing orders.
    let mut register = Register::open(&path, false).unwrap();
    assert_eq!(register.view().unwrap().open_orders.len(), 1);

    // Save customer & lookup by phone digits and name.
    let addr = CustomerAddress {
        number: "121".into(),
        street: "Vermont St".into(),
        apt: "2B".into(),
        city: "Matawan".into(),
        zip: "07747".into(),
    };
    register
        .apply(Action::SaveCustomer {
            phone: "732-555-0144".into(),
            name: "Chen".into(),
            address: Some(addr.clone()),
            note: "Ring bell".into(),
        })
        .unwrap();
    let found = register.lookup_customers("0144").unwrap();
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].name, "Chen");
    assert_eq!(found[0].addresses[0], addr);
    assert_eq!(register.lookup_customers("chen").unwrap().len(), 1);

    // Create Delivery order with non-taxable $3.50 delivery fee.
    let (del_id, _) = add_simple_item(&mut register);
    edit(&mut register, DraftEdit::Delivery);
    edit(
        &mut register,
        DraftEdit::DeliveryDetails {
            name: "Chen".into(),
            phone: "732-555-0144".into(),
            address: addr.clone(),
            note: "Ring bell".into(),
            delivery_fee: Cents(350),
            promised_at: None,
        },
    );
    let del_order = apply_order(&mut register, Action::SaveOrder { id: del_id });
    // Simple item is $1.95 @ 8% tax = $0.16; delivery fee $3.50 is non-taxable => total = $5.61.
    assert_eq!(del_order.saved.ticket.totals.tax, Cents(16));
    assert_eq!(del_order.saved.ticket.totals.delivery_fee, Cents(350));
    assert_eq!(del_order.saved.ticket.totals.total, Cents(561));

    // Assign and clear driver.
    let assigned = apply_order(
        &mut register,
        Action::AssignDriver {
            id: del_id,
            driver: Some("Driver 1".into()),
        },
    );
    assert!(
        matches!(&assigned.saved.ticket.details, OrderDetails::Delivery { driver: Some(d), .. } if d == "Driver 1")
    );

    // Create Dine-In order and update guest count.
    let (dine_id, _) = add_simple_item(&mut register);
    edit(
        &mut register,
        DraftEdit::DineIn {
            table: "T4".into(),
            guests: 3,
        },
    );
    let dine = apply_order(&mut register, Action::SaveOrder { id: dine_id });
    let dine = apply_order(
        &mut register,
        Action::EditOrder {
            id: dine.id,
            edit: DraftEdit::SetGuests { guests: 5 },
        },
    );
    assert!(matches!(
        dine.saved.ticket.details,
        OrderDetails::DineIn { guests: 5, .. }
    ));
}

#[test]
fn phase_three_reports_date_range_combine_split_transfer_and_batch_pay() {
    let mut register = Register::open(":memory:", true).unwrap();
    let (id1, _) = add_simple_item(&mut register);
    let o1 = apply_order(&mut register, Action::SaveOrder { id: id1 });
    let (id2, _) = add_simple_item(&mut register);
    let o2 = apply_order(&mut register, Action::SaveOrder { id: id2 });

    // Combine o2 into o1 -> o1 has 2 lines, o2 cancelled.
    let combined = apply_order(
        &mut register,
        Action::CombineOrders {
            source_id: o2.id,
            target_id: o1.id,
        },
    );
    assert_eq!(combined.saved.ticket.lines.len(), 2);
    assert_eq!(register.view().unwrap().open_orders.len(), 1);

    // Split 1 line out into a brand-new ticket.
    let split_line = combined.saved.ticket.lines[1].id;
    let split_ticket = apply_order(
        &mut register,
        Action::TransferLines {
            source_id: o1.id,
            target_id: None,
            line_ids: vec![split_line],
        },
    );
    assert_eq!(split_ticket.saved.ticket.lines.len(), 1);
    assert_eq!(register.view().unwrap().open_orders.len(), 2);

    // Create o3 and transfer the split line into o3.
    let (id3, _) = add_simple_item(&mut register);
    let o3 = apply_order(&mut register, Action::SaveOrder { id: id3 });
    let moved_line = split_ticket.saved.ticket.lines[0].id;
    let o3_after = apply_order(
        &mut register,
        Action::TransferLines {
            source_id: split_ticket.id,
            target_id: Some(o3.id),
            line_ids: vec![moved_line],
        },
    );
    assert_eq!(o3_after.saved.ticket.lines.len(), 2);

    // Batch pay o1 (cash) and o3 (card).
    apply_order(
        &mut register,
        Action::BatchPay {
            ids: vec![o1.id],
            method: BatchPayMethod::Cash,
        },
    );
    apply_order(
        &mut register,
        Action::BatchPay {
            ids: vec![o3.id],
            method: BatchPayMethod::Card,
        },
    );

    // Verify sales report totals and date range query.
    let start = Utc::now() - chrono::Duration::hours(1);
    let end = Utc::now() + chrono::Duration::hours(1);
    let range = register.orders_in_range(start, end).unwrap();
    assert_eq!(range.len(), 4);

    let report = register.sales_report(start, end).unwrap();
    assert_eq!(report.paid_count, 2);
    assert_eq!(report.cash_count, 1);
    assert_eq!(report.card_count, 1);
    assert_eq!(report.void_count, 1);
    assert_eq!(report.unpaid_count, 1); // emptied split_ticket
    assert_eq!(
        report.grand_total.0,
        report.cash_total.0 + report.card_total.0
    );
    assert_eq!(report.walk_in.count, 2);
}

#[test]
fn printer_settings_round_trip_in_catalog() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("printers.sqlite3");
    {
        let mut register = Register::open(&path, true).unwrap();
        let mut catalog = register.view().unwrap().catalog;
        assert_eq!(catalog.printers, PrinterSettings::default());

        catalog.printers = PrinterSettings {
            receipt_printer: "192.168.1.50:9100".into(),
            kitchen_printer: "Kitchen_USB".into(),
            auto_open_drawer_on_cash: true,
        };
        register.apply(Action::SaveCatalog { catalog }).unwrap();

        let mut bad = register.view().unwrap().catalog;
        bad.printers.receipt_printer = "Bad\nPrinter".into();
        assert!(
            register
                .apply(Action::SaveCatalog { catalog: bad })
                .is_err()
        );

        let mut too_long = register.view().unwrap().catalog;
        too_long.printers.kitchen_printer = "x".repeat(121);
        assert!(
            register
                .apply(Action::SaveCatalog { catalog: too_long })
                .is_err()
        );
    }

    let reopened = Register::open(&path, false).unwrap();
    let printers = reopened.view().unwrap().catalog.printers;
    assert_eq!(printers.receipt_printer, "192.168.1.50:9100");
    assert_eq!(printers.kitchen_printer, "Kitchen_USB");
    assert!(printers.auto_open_drawer_on_cash);
}
