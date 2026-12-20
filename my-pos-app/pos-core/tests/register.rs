use chrono::{TimeZone, Utc};
use golden_dragon_core::{
    Action, Cents, DraftEdit, Order, OrderDetails, OrderId, Payment, Register, Status,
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
