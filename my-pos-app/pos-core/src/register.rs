use std::{collections::HashSet, path::Path, time::Duration};

use chrono::{DateTime, Utc};
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, backup::Backup, params};
use serde::{Serialize, de::DeserializeOwned};
use uuid::Uuid;

use crate::{
    Action, BatchPayMethod, Catalog, Cents, CustomerAddress, CustomerRecord, Draft, DraftEdit,
    Error, Mutation, Order, OrderDetails, OrderId, Payment, RegisterView, Result, SalesReport,
    SavedOrder, Status, Ticket, Totals, demo, model::apply_edit,
};

const APP_ID: i64 = 0x4744_504F;
const PAGE_SIZE: i64 = 50;

pub struct Register {
    db: Connection,
}

impl Register {
    pub fn open(path: impl AsRef<Path>, is_demo: bool) -> Result<Self> {
        let mut db = Connection::open(path)?;
        db.busy_timeout(Duration::from_secs(3))?;
        db.pragma_update(None, "synchronous", "FULL")?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: i64 = tx.pragma_query_value(None, "user_version", |row| row.get(0))?;
        let app_id: i64 = tx.pragma_query_value(None, "application_id", |row| row.get(0))?;
        match (app_id, version) {
            (0, 0) => {
                let objects: i64 = tx.query_row(
                    "SELECT count(*) FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'",
                    [],
                    |row| row.get(0),
                )?;
                if objects != 0 {
                    return Err(Error::rule(
                        "This file is not a Golden Dragon register database.",
                    ));
                }
                tx.execute_batch(
                    "CREATE TABLE register (
                        id INTEGER PRIMARY KEY CHECK (id = 1),
                        catalog TEXT NOT NULL CHECK (json_valid(catalog)),
                        draft TEXT NOT NULL CHECK (json_valid(draft))
                    ) STRICT;
                    CREATE TABLE orders (
                        number INTEGER PRIMARY KEY AUTOINCREMENT,
                        id TEXT NOT NULL UNIQUE,
                        data TEXT NOT NULL CHECK (json_valid(data)),
                        status TEXT GENERATED ALWAYS AS (json_extract(data, '$.status.kind')) STORED
                            NOT NULL CHECK (status IN ('unpaid', 'cardPending', 'paid', 'cancelled'))
                    ) STRICT;
                    CREATE INDEX open_orders ON orders(number)
                        WHERE status IN ('unpaid', 'cardPending');
                    CREATE UNIQUE INDEX one_pending_card ON orders(status)
                        WHERE status = 'cardPending';
                    CREATE TABLE customers (
                        phone_digits TEXT PRIMARY KEY,
                        phone TEXT NOT NULL,
                        name TEXT NOT NULL DEFAULT '',
                        addresses TEXT NOT NULL CHECK (json_valid(addresses)),
                        note TEXT NOT NULL DEFAULT '',
                        updated_at TEXT NOT NULL
                    ) STRICT;",
                )?;
                let catalog = if is_demo {
                    demo::catalog()
                } else {
                    Catalog::default()
                };
                tx.execute(
                    "INSERT INTO register (id, catalog, draft) VALUES (1, ?1, ?2)",
                    params![encode(&catalog)?, encode(&Draft::new())?],
                )?;
                tx.pragma_update(None, "application_id", APP_ID)?;
                tx.pragma_update(None, "user_version", 2)?;
            }
            (APP_ID, 1) => {
                tx.execute_batch(
                    "CREATE TABLE IF NOT EXISTS customers (
                        phone_digits TEXT PRIMARY KEY,
                        phone TEXT NOT NULL,
                        name TEXT NOT NULL DEFAULT '',
                        addresses TEXT NOT NULL CHECK (json_valid(addresses)),
                        note TEXT NOT NULL DEFAULT '',
                        updated_at TEXT NOT NULL
                    ) STRICT;",
                )?;
                tx.pragma_update(None, "user_version", 2)?;
            }
            (APP_ID, 2) => {}
            _ => return Err(Error::rule("This database version is unsupported.")),
        }
        tx.commit()?;
        Ok(Self { db })
    }

    pub fn view(&self) -> Result<RegisterView> {
        register_view(&self.db)
    }

    pub fn order(&self, id: OrderId) -> Result<Option<Order>> {
        find_order(&self.db, id)
    }

    pub fn lookup_customers(&self, query: &str) -> Result<Vec<CustomerRecord>> {
        let trimmed = query.trim();
        let digits: String = trimmed.chars().filter(char::is_ascii_digit).collect();
        let mut stmt = self.db.prepare(
            "SELECT phone_digits, phone, name, addresses, note, updated_at
             FROM customers ORDER BY updated_at DESC LIMIT 200",
        )?;
        let rows = stmt.query_and_then([], read_customer)?;
        let mut matches = Vec::new();
        let lower = trimmed.to_lowercase();
        for row in rows {
            let record = row?;
            let hit = if trimmed.is_empty() {
                true
            } else if digits.len() >= 2 && record.phone_digits.contains(&digits) {
                true
            } else {
                record.name.to_lowercase().contains(&lower)
                    || record.phone.to_lowercase().contains(&lower)
                    || record
                        .addresses
                        .iter()
                        .any(|a| a.street.to_lowercase().contains(&lower))
            };
            if hit {
                matches.push(record);
                if matches.len() >= 20 {
                    break;
                }
            }
        }
        Ok(matches)
    }

    pub fn history(&self, before: Option<i64>) -> Result<Vec<Order>> {
        let mut stmt = self.db.prepare(
            "SELECT number, id, data FROM orders
             WHERE number <= ?1 ORDER BY number DESC LIMIT ?2",
        )?;
        let upper = before.map_or(i64::MAX, |number| number.saturating_sub(1));
        let rows = stmt.query_and_then(params![upper, PAGE_SIZE], read_order)?;
        rows.collect()
    }

    pub fn orders_in_range(&self, start: DateTime<Utc>, end: DateTime<Utc>) -> Result<Vec<Order>> {
        let mut stmt = self
            .db
            .prepare("SELECT number, id, data FROM orders ORDER BY number DESC")?;
        let rows = stmt.query_and_then([], read_order)?;
        let mut out = Vec::new();
        for row in rows {
            let order = row?;
            if order.saved.created_at >= start && order.saved.created_at < end {
                out.push(order);
            }
        }
        Ok(out)
    }

    pub fn orders_in_range_rfc3339(&self, start: &str, end: &str) -> Result<Vec<Order>> {
        let start = DateTime::parse_from_rfc3339(start)
            .map_err(|_| Error::rule("Invalid start date."))?
            .with_timezone(&Utc);
        let end = DateTime::parse_from_rfc3339(end)
            .map_err(|_| Error::rule("Invalid end date."))?
            .with_timezone(&Utc);
        self.orders_in_range(start, end)
    }

    pub fn sales_report(&self, start: DateTime<Utc>, end: DateTime<Utc>) -> Result<SalesReport> {
        let orders = self.orders_in_range(start, end)?;
        let mut report = SalesReport::default();
        for order in orders {
            let totals = order.saved.ticket.totals;
            match order.saved.status {
                Status::Paid { payment, .. } => {
                    report.paid_count += 1;
                    report.subtotal.0 += totals.subtotal.0;
                    report.discounts.0 += totals.discount.0;
                    report.tax.0 += totals.tax.0;
                    report.delivery_fees.0 += totals.delivery_fee.0;
                    report.tips.0 += totals.tip.0;
                    report.grand_total.0 += totals.total.0;
                    match payment {
                        Payment::Cash { .. } => {
                            report.cash_count += 1;
                            report.cash_total.0 += totals.total.0;
                        }
                        Payment::Card { .. } => {
                            report.card_count += 1;
                            report.card_total.0 += totals.total.0;
                        }
                    }
                    let ch = match order.saved.ticket.details {
                        OrderDetails::WalkIn => &mut report.walk_in,
                        OrderDetails::PhonePickup { .. } => &mut report.phone_pickup,
                        OrderDetails::Delivery { .. } => &mut report.delivery,
                        OrderDetails::DineIn { .. } => &mut report.dine_in,
                    };
                    ch.count += 1;
                    ch.total.0 += totals.total.0;
                }
                Status::Unpaid | Status::CardPending { .. } => {
                    report.unpaid_count += 1;
                    report.unpaid_total.0 += totals.total.0;
                }
                Status::Cancelled { .. } => {
                    report.void_count += 1;
                    report.void_total.0 += totals.total.0;
                }
            }
        }
        Ok(report)
    }

    pub fn sales_report_rfc3339(&self, start: &str, end: &str) -> Result<SalesReport> {
        let start = DateTime::parse_from_rfc3339(start)
            .map_err(|_| Error::rule("Invalid start date."))?
            .with_timezone(&Utc);
        let end = DateTime::parse_from_rfc3339(end)
            .map_err(|_| Error::rule("Invalid end date."))?
            .with_timezone(&Utc);
        self.sales_report(start, end)
    }

    pub fn apply(&mut self, action: Action) -> Result<Mutation> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let (catalog, draft) = register_data(&tx)?;
        let order = match action {
            Action::EditDraft { id, edit } => {
                let mut draft = current_draft(draft, id)?;
                draft.edit(edit, &catalog)?;
                save_draft(&tx, &draft)?;
                None
            }
            Action::ResetDraft { id } => {
                current_draft(draft, id)?;
                save_draft(&tx, &Draft::new())?;
                None
            }
            Action::SaveOrder { id } => {
                let order = match find_order(&tx, id)? {
                    Some(order) => order,
                    None => {
                        let draft = current_draft(draft, id)?;
                        let order = insert_open_order(&tx, &catalog, draft)?;
                        save_customer_from_details(&tx, &order.saved.ticket.details)?;
                        save_draft(&tx, &Draft::new())?;
                        order
                    }
                };
                Some(order)
            }
            Action::EditOrder { id, edit } => {
                let mut order = require_order(&tx, id)?;
                let is_tip = matches!(edit, DraftEdit::SetTip { .. });
                let allow_edit = matches!(order.saved.status, Status::Unpaid)
                    || (is_tip
                        && matches!(
                            order.saved.status,
                            Status::Paid {
                                payment: Payment::Card { .. },
                                ..
                            }
                        ));
                if !allow_edit {
                    return Err(Error::rule("Only an unpaid order can be modified."));
                }
                apply_edit(
                    &mut order.saved.ticket.details,
                    &mut order.saved.ticket.lines,
                    &mut order.saved.ticket.discount,
                    &mut order.saved.ticket.tip,
                    edit,
                    &catalog,
                )?;
                let fee = order.saved.ticket.details.delivery_fee();
                order.saved.ticket.totals = Totals::compute(
                    &order.saved.ticket.lines,
                    order.saved.ticket.tax_milli_percent,
                    order.saved.ticket.discount,
                    fee,
                    order.saved.ticket.tip,
                );
                save_customer_from_details(&tx, &order.saved.ticket.details)?;
                save_order(&tx, &order)?;
                Some(order)
            }
            Action::MarkSent { id } => {
                let mut order = require_order(&tx, id)?;
                if !matches!(order.saved.status, Status::Unpaid) {
                    return Err(Error::rule("Only an unpaid order can be sent."));
                }
                for line in &mut order.saved.ticket.lines {
                    line.sent_quantity = line.quantity;
                }
                save_order(&tx, &order)?;
                Some(order)
            }
            Action::ReOrder { id } => {
                let source = require_order(&tx, id)?;
                if source.saved.ticket.lines.is_empty() {
                    return Err(Error::rule("Add an item to the ticket first."));
                }
                let mut lines = source.saved.ticket.lines.clone();
                for line in &mut lines {
                    line.id = Uuid::new_v4();
                    line.sent_quantity = 0;
                }
                let tax_milli_percent = catalog
                    .tax_milli_percent
                    .unwrap_or(source.saved.ticket.tax_milli_percent);
                let discount = source.saved.ticket.discount;
                let tip = Cents(0);
                let fee = source.saved.ticket.details.delivery_fee();
                let totals = Totals::compute(&lines, tax_milli_percent, discount, fee, tip);
                let new_id = OrderId::new();
                let saved = SavedOrder {
                    ticket: Ticket {
                        details: source.saved.ticket.details.clone(),
                        lines,
                        tax_milli_percent,
                        discount,
                        tip,
                        totals,
                    },
                    status: Status::Unpaid,
                    created_at: Utc::now(),
                    cleared_attempts: Vec::new(),
                };
                let number = tx.query_row(
                    "INSERT INTO orders (id, data) VALUES (?1, ?2) RETURNING number",
                    params![new_id.0.to_string(), encode(&saved)?],
                    |row| row.get(0),
                )?;
                Some(Order {
                    id: new_id,
                    number,
                    saved,
                })
            }
            Action::MarkUnpaid { id } => {
                let mut order = require_order(&tx, id)?;
                match order.saved.status {
                    Status::Paid { .. } => {
                        order.saved.status = Status::Unpaid;
                        save_order(&tx, &order)?;
                    }
                    Status::Unpaid => {}
                    _ => return Err(Error::rule("Only a paid order can be reopened as unpaid.")),
                }
                Some(order)
            }
            Action::AssignDriver { id, driver } => {
                let mut order = require_order(&tx, id)?;
                if let Some(name) = &driver
                    && name.chars().count() > 80
                {
                    return Err(Error::rule("Driver name is too long."));
                }
                if let OrderDetails::Delivery { driver: slot, .. } = &mut order.saved.ticket.details
                {
                    *slot = driver
                        .map(|d| d.trim().to_string())
                        .filter(|d| !d.is_empty());
                    save_order(&tx, &order)?;
                } else {
                    return Err(Error::rule("Only delivery orders can have a driver."));
                }
                Some(order)
            }
            Action::SaveCustomer {
                phone,
                name,
                address,
                note,
            } => {
                if let Some(addr) = &address {
                    addr.validate()?;
                }
                upsert_customer(&tx, &phone, &name, address.as_ref(), &note)?;
                None
            }
            Action::CombineOrders {
                source_id,
                target_id,
            } => {
                if source_id == target_id {
                    return Err(Error::rule("Choose a different ticket to combine."));
                }
                let mut source = require_order(&tx, source_id)?;
                let mut target = require_order(&tx, target_id)?;
                if !matches!(source.saved.status, Status::Unpaid)
                    || !matches!(target.saved.status, Status::Unpaid)
                {
                    return Err(Error::rule("Only unpaid orders can be combined."));
                }
                if source.saved.ticket.lines.len() + target.saved.ticket.lines.len() > 100 {
                    return Err(Error::rule("Combined ticket exceeds the 100-line limit."));
                }
                target
                    .saved
                    .ticket
                    .lines
                    .append(&mut source.saved.ticket.lines);
                let fee = target.saved.ticket.details.delivery_fee();
                target.saved.ticket.totals = Totals::compute(
                    &target.saved.ticket.lines,
                    target.saved.ticket.tax_milli_percent,
                    target.saved.ticket.discount,
                    fee,
                    target.saved.ticket.tip,
                );
                source.saved.ticket.totals = Totals::compute(
                    &source.saved.ticket.lines,
                    source.saved.ticket.tax_milli_percent,
                    source.saved.ticket.discount,
                    source.saved.ticket.details.delivery_fee(),
                    source.saved.ticket.tip,
                );
                source.saved.status = Status::Cancelled { at: Utc::now() };
                save_order(&tx, &source)?;
                save_order(&tx, &target)?;
                Some(target)
            }
            Action::TransferLines {
                source_id,
                target_id,
                line_ids,
            } => {
                if line_ids.is_empty() {
                    return Err(Error::rule("Select at least one item to move."));
                }
                if target_id == Some(source_id) {
                    return Err(Error::rule("Choose a different ticket to transfer to."));
                }
                let id_set: HashSet<Uuid> = line_ids.into_iter().collect();
                let mut source = require_order(&tx, source_id)?;
                if !matches!(source.saved.status, Status::Unpaid) {
                    return Err(Error::rule("Only unpaid orders can be split."));
                }
                let mut moved = Vec::new();
                let mut remaining = Vec::new();
                for line in source.saved.ticket.lines.drain(..) {
                    if id_set.contains(&line.id) {
                        moved.push(line);
                    } else {
                        remaining.push(line);
                    }
                }
                if moved.is_empty() {
                    return Err(Error::rule("Selected items were not found on this order."));
                }
                source.saved.ticket.lines = remaining;
                source.saved.ticket.totals = Totals::compute(
                    &source.saved.ticket.lines,
                    source.saved.ticket.tax_milli_percent,
                    source.saved.ticket.discount,
                    source.saved.ticket.details.delivery_fee(),
                    source.saved.ticket.tip,
                );
                save_order(&tx, &source)?;

                if let Some(tid) = target_id {
                    let mut target = require_order(&tx, tid)?;
                    if !matches!(target.saved.status, Status::Unpaid) {
                        return Err(Error::rule(
                            "Only unpaid orders can receive transferred items.",
                        ));
                    }
                    if target.saved.ticket.lines.len() + moved.len() > 100 {
                        return Err(Error::rule("Target ticket has reached its 100-line limit."));
                    }
                    target.saved.ticket.lines.append(&mut moved);
                    target.saved.ticket.totals = Totals::compute(
                        &target.saved.ticket.lines,
                        target.saved.ticket.tax_milli_percent,
                        target.saved.ticket.discount,
                        target.saved.ticket.details.delivery_fee(),
                        target.saved.ticket.tip,
                    );
                    save_order(&tx, &target)?;
                    Some(target)
                } else {
                    let mut details = source.saved.ticket.details.clone();
                    if let OrderDetails::Delivery { delivery_fee, .. } = &mut details {
                        *delivery_fee = Cents(0);
                    }
                    let tax_milli_percent = source.saved.ticket.tax_milli_percent;
                    let totals = Totals::compute(
                        &moved,
                        tax_milli_percent,
                        None,
                        details.delivery_fee(),
                        Cents(0),
                    );
                    let new_id = OrderId::new();
                    let saved = SavedOrder {
                        ticket: Ticket {
                            details,
                            lines: moved,
                            tax_milli_percent,
                            discount: None,
                            tip: Cents(0),
                            totals,
                        },
                        status: Status::Unpaid,
                        created_at: Utc::now(),
                        cleared_attempts: Vec::new(),
                    };
                    let number = tx.query_row(
                        "INSERT INTO orders (id, data) VALUES (?1, ?2) RETURNING number",
                        params![new_id.0.to_string(), encode(&saved)?],
                        |row| row.get(0),
                    )?;
                    Some(Order {
                        id: new_id,
                        number,
                        saved,
                    })
                }
            }
            Action::BatchPay { ids, method } => {
                if ids.is_empty() {
                    return Err(Error::rule("Select at least one order to pay."));
                }
                let now = Utc::now();
                let mut seen = HashSet::new();
                let mut last = None;
                for id in ids {
                    if !seen.insert(id.0) {
                        continue;
                    }
                    let mut order = require_order(&tx, id)?;
                    if !matches!(order.saved.status, Status::Unpaid) {
                        return Err(Error::rule(format!(
                            "Order #{} is not unpaid.",
                            order.number
                        )));
                    }
                    if order.saved.ticket.lines.is_empty() {
                        return Err(Error::rule(format!(
                            "Order #{} has no items.",
                            order.number
                        )));
                    }
                    let payment = match method {
                        BatchPayMethod::Cash => Payment::Cash {
                            received: order.saved.ticket.totals.total,
                            change: Cents(0),
                        },
                        BatchPayMethod::Card => Payment::Card {
                            attempt_id: Uuid::new_v4(),
                        },
                    };
                    order.saved.status = Status::Paid { at: now, payment };
                    save_order(&tx, &order)?;
                    last = Some(order);
                }
                last
            }
            Action::SaveCatalog { catalog } => {
                catalog.validate()?;
                tx.execute(
                    "UPDATE register SET catalog = ?1 WHERE id = 1",
                    [encode(&catalog)?],
                )?;
                None
            }
            Action::SubmitPickup { id } => {
                let order = match find_order(&tx, id)? {
                    Some(order)
                        if matches!(
                            order.saved.ticket.details,
                            OrderDetails::PhonePickup { .. }
                        ) =>
                    {
                        order
                    }
                    _ => {
                        let draft = current_draft(draft, id)?;
                        if draft.details == OrderDetails::WalkIn {
                            return Err(Error::rule(
                                "Switch to phone pickup before sending this ticket.",
                            ));
                        }
                        let order = insert_order(&tx, &catalog, draft, Status::Unpaid)?;
                        save_customer_from_details(&tx, &order.saved.ticket.details)?;
                        save_draft(&tx, &Draft::new())?;
                        order
                    }
                };
                Some(order)
            }
            Action::CancelOrder { id } => {
                let mut order = require_order(&tx, id)?;
                match order.saved.status {
                    Status::Unpaid => {
                        order.saved.status = Status::Cancelled { at: Utc::now() };
                        save_order(&tx, &order)?;
                    }
                    Status::Cancelled { .. } => {}
                    _ => return Err(Error::rule("Only an unpaid order can be cancelled.")),
                }
                Some(order)
            }
            Action::TakeCash {
                id,
                expected_total,
                received,
            } => Some(take_cash(
                &tx,
                &catalog,
                draft,
                id,
                expected_total,
                received,
            )?),
            Action::BeginCard {
                id,
                expected_total,
                attempt_id,
            } => Some(begin_card(
                &tx,
                &catalog,
                draft,
                id,
                expected_total,
                attempt_id,
            )?),
            Action::ResolveCard {
                id,
                attempt_id,
                approved,
            } => Some(resolve_card(&tx, id, attempt_id, approved)?),
        };
        let register = register_view(&tx)?;
        tx.commit()?;
        Ok(Mutation { register, order })
    }

    pub fn backup(&self, path: &Path) -> Result<()> {
        if path.extension().and_then(|ext| ext.to_str()) != Some("sqlite3") {
            return Err(Error::rule("Use the .sqlite3 extension for the backup."));
        }
        let parent = path
            .parent()
            .filter(|parent| parent.is_absolute())
            .ok_or_else(|| Error::rule("Choose a folder for the backup."))?;
        let temporary = tempfile::NamedTempFile::new_in(parent)?;
        {
            let mut destination = Connection::open(temporary.path())?;
            let backup = Backup::new(&self.db, &mut destination)?;
            backup.run_to_completion(64, Duration::from_millis(10), None)?;
        }
        temporary.as_file().sync_all()?;
        temporary.persist_noclobber(path).map_err(|error| {
            if error.error.kind() == std::io::ErrorKind::AlreadyExists {
                Error::rule("A backup with that name exists. Choose a new name.")
            } else {
                Error::File(error.error)
            }
        })?;
        Ok(())
    }
}

fn encode(value: &impl Serialize) -> Result<String> {
    Ok(serde_json::to_string(value)?)
}

fn decode<T: DeserializeOwned>(data: String) -> Result<T> {
    Ok(serde_json::from_str(&data)?)
}

fn register_data(db: &Connection) -> Result<(Catalog, Draft)> {
    let (catalog, draft) = db.query_row(
        "SELECT catalog, draft FROM register WHERE id = 1",
        [],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;
    Ok((decode(catalog)?, decode(draft)?))
}

fn register_view(db: &Connection) -> Result<RegisterView> {
    let (catalog, draft) = register_data(db)?;
    let mut stmt = db.prepare(
        "SELECT number, id, data FROM orders
         WHERE status IN ('unpaid', 'cardPending') ORDER BY number",
    )?;
    let open_orders = stmt
        .query_and_then([], read_order)?
        .collect::<Result<Vec<_>>>()?;
    let draft_totals = Totals::compute(
        &draft.lines,
        catalog.tax_milli_percent.unwrap_or(0),
        draft.discount,
        draft.details.delivery_fee(),
        draft.tip,
    );
    Ok(RegisterView {
        catalog,
        draft,
        draft_totals,
        open_orders,
    })
}

fn current_draft(draft: Draft, id: OrderId) -> Result<Draft> {
    if draft.id != id {
        return Err(Error::rule(
            "The current ticket has changed. Reopen the ticket before continuing.",
        ));
    }
    Ok(draft)
}

fn save_draft(db: &Connection, draft: &Draft) -> Result<()> {
    db.execute(
        "UPDATE register SET draft = ?1 WHERE id = 1",
        [encode(draft)?],
    )?;
    Ok(())
}

fn read_customer(row: &Row<'_>) -> Result<CustomerRecord> {
    let updated_raw: String = row.get(5)?;
    let updated_at = chrono::DateTime::parse_from_rfc3339(&updated_raw)
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now());
    Ok(CustomerRecord {
        phone_digits: row.get(0)?,
        phone: row.get(1)?,
        name: row.get(2)?,
        addresses: decode(row.get(3)?)?,
        note: row.get(4)?,
        updated_at,
    })
}

fn save_customer_from_details(db: &Connection, details: &OrderDetails) -> Result<()> {
    match details {
        OrderDetails::PhonePickup {
            name, phone, note, ..
        } => upsert_customer(db, phone, name, None, note),
        OrderDetails::Delivery {
            name,
            phone,
            address,
            note,
            ..
        } => upsert_customer(
            db,
            phone,
            name,
            (!address.is_empty()).then_some(address),
            note,
        ),
        _ => Ok(()),
    }
}

fn upsert_customer(
    db: &Connection,
    phone: &str,
    name: &str,
    address: Option<&CustomerAddress>,
    note: &str,
) -> Result<()> {
    let digits: String = phone.chars().filter(char::is_ascii_digit).collect();
    if digits.len() < 7 {
        return Ok(());
    }
    let existing: Option<(String, String, String, String)> = db
        .query_row(
            "SELECT name, addresses, note, phone FROM customers WHERE phone_digits = ?1",
            [&digits],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .optional()?;
    let (prev_name, mut addresses, prev_note, prev_phone) = match existing {
        Some((n, addr_json, nt, ph)) => (n, decode::<Vec<CustomerAddress>>(addr_json)?, nt, ph),
        None => (String::new(), Vec::new(), String::new(), String::new()),
    };
    if let Some(addr) = address
        && !addr.is_empty()
    {
        addresses.retain(|existing_addr| existing_addr != addr);
        addresses.insert(0, addr.clone());
        addresses.truncate(5);
    }
    let merged_name = if name.trim().is_empty() {
        prev_name
    } else {
        name.trim().to_string()
    };
    let merged_note = if note.trim().is_empty() {
        prev_note
    } else {
        note.trim().to_string()
    };
    let merged_phone = if phone.trim().is_empty() {
        prev_phone
    } else {
        phone.trim().to_string()
    };
    db.execute(
        "INSERT INTO customers (phone_digits, phone, name, addresses, note, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(phone_digits) DO UPDATE SET
            phone = excluded.phone,
            name = excluded.name,
            addresses = excluded.addresses,
            note = excluded.note,
            updated_at = excluded.updated_at",
        params![
            digits,
            merged_phone,
            merged_name,
            encode(&addresses)?,
            merged_note,
            Utc::now().to_rfc3339()
        ],
    )?;
    Ok(())
}

fn read_order(row: &Row<'_>) -> Result<Order> {
    let id: String = row.get(1)?;
    let id = Uuid::parse_str(&id).map_err(|error| {
        Error::Database(rusqlite::Error::FromSqlConversionFailure(
            1,
            rusqlite::types::Type::Text,
            Box::new(error),
        ))
    })?;
    Ok(Order {
        id: OrderId(id),
        number: row.get(0)?,
        saved: decode(row.get(2)?)?,
    })
}

fn find_order(db: &Connection, id: OrderId) -> Result<Option<Order>> {
    let mut stmt = db.prepare("SELECT number, id, data FROM orders WHERE id = ?1")?;
    let mut rows = stmt.query([id.0.to_string()])?;
    rows.next()?.map(read_order).transpose()
}

fn require_order(db: &Connection, id: OrderId) -> Result<Order> {
    find_order(db, id)?.ok_or_else(|| Error::rule("This order could not be found."))
}

fn insert_open_order(db: &Connection, catalog: &Catalog, draft: Draft) -> Result<Order> {
    let saved = SavedOrder {
        ticket: draft.snapshot_open(catalog)?,
        status: Status::Unpaid,
        created_at: Utc::now(),
        cleared_attempts: Vec::new(),
    };
    let number = db.query_row(
        "INSERT INTO orders (id, data) VALUES (?1, ?2) RETURNING number",
        params![draft.id.0.to_string(), encode(&saved)?],
        |row| row.get(0),
    )?;
    Ok(Order {
        id: draft.id,
        number,
        saved,
    })
}

fn insert_order(db: &Connection, catalog: &Catalog, draft: Draft, status: Status) -> Result<Order> {
    let saved = SavedOrder {
        ticket: draft.snapshot(catalog)?,
        status,
        created_at: Utc::now(),
        cleared_attempts: Vec::new(),
    };
    let number = db.query_row(
        "INSERT INTO orders (id, data) VALUES (?1, ?2) RETURNING number",
        params![draft.id.0.to_string(), encode(&saved)?],
        |row| row.get(0),
    )?;
    Ok(Order {
        id: draft.id,
        number,
        saved,
    })
}

fn save_order(db: &Connection, order: &Order) -> Result<()> {
    db.execute(
        "UPDATE orders SET data = ?1 WHERE number = ?2",
        params![encode(&order.saved)?, order.number],
    )?;
    Ok(())
}

fn ensure_total(actual: Cents, expected: Cents) -> Result<()> {
    if actual != expected {
        return Err(Error::rule(
            "The total changed. Review the current total before taking payment.",
        ));
    }
    Ok(())
}

fn walk_in_for_payment(
    draft: Draft,
    id: OrderId,
    catalog: &Catalog,
    expected: Cents,
) -> Result<Draft> {
    let draft = current_draft(draft, id)?;
    if draft.details != OrderDetails::WalkIn {
        return Err(Error::rule(
            "Send the pickup to the kitchen before taking payment.",
        ));
    }
    ensure_total(draft.snapshot(catalog)?.totals.total, expected)?;
    Ok(draft)
}

fn take_cash(
    db: &Connection,
    catalog: &Catalog,
    draft: Draft,
    id: OrderId,
    expected: Cents,
    received: Cents,
) -> Result<Order> {
    if !(expected.0..=999_999_999_999).contains(&received.0) || expected.0 < 0 {
        return Err(Error::rule(
            "Enter an amount received that covers the total.",
        ));
    }
    let paid = Status::Paid {
        at: Utc::now(),
        payment: Payment::Cash {
            received,
            change: Cents(received.0 - expected.0),
        },
    };
    if let Some(mut order) = find_order(db, id)? {
        if order.saved.ticket.lines.is_empty() {
            return Err(Error::rule("Add an item to the ticket first."));
        }
        ensure_total(order.saved.ticket.totals.total, expected)?;
        match order.saved.status {
            Status::Unpaid => {
                order.saved.status = paid;
                save_order(db, &order)?;
            }
            Status::Paid {
                payment:
                    Payment::Cash {
                        received: recorded, ..
                    },
                ..
            } if recorded == received => {}
            _ => return Err(Error::rule("This order cannot take a cash payment.")),
        }
        return Ok(order);
    }
    let draft = walk_in_for_payment(draft, id, catalog, expected)?;
    let order = insert_order(db, catalog, draft, paid)?;
    save_draft(db, &Draft::new())?;
    Ok(order)
}

fn begin_card(
    db: &Connection,
    catalog: &Catalog,
    draft: Draft,
    id: OrderId,
    expected: Cents,
    attempt_id: Uuid,
) -> Result<Order> {
    let existing = find_order(db, id)?;
    if let Some(order) = &existing {
        if order.saved.ticket.lines.is_empty() {
            return Err(Error::rule("Add an item to the ticket first."));
        }
        ensure_total(order.saved.ticket.totals.total, expected)?;
        if order.saved.cleared_attempts.contains(&attempt_id) {
            return Err(Error::rule(
                "This card attempt was already cleared. Start a new attempt.",
            ));
        }
        match order.saved.status {
            Status::Unpaid => {}
            Status::CardPending {
                attempt_id: recorded,
            }
            | Status::Paid {
                payment: Payment::Card {
                    attempt_id: recorded,
                },
                ..
            } if recorded == attempt_id => {
                return Ok(order.clone());
            }
            _ => return Err(Error::rule("This order cannot start a new card payment.")),
        }
    }
    let pending = db
        .query_row(
            "SELECT 1 FROM orders WHERE status = 'cardPending'",
            [],
            |_| Ok(()),
        )
        .optional()?;
    if pending.is_some() {
        return Err(Error::rule(
            "Resolve the pending card payment before starting another.",
        ));
    }
    let status = Status::CardPending { attempt_id };
    if let Some(mut order) = existing {
        order.saved.status = status;
        save_order(db, &order)?;
        return Ok(order);
    }
    let draft = walk_in_for_payment(draft, id, catalog, expected)?;
    let order = insert_order(db, catalog, draft, status)?;
    save_draft(db, &Draft::new())?;
    Ok(order)
}

fn resolve_card(db: &Connection, id: OrderId, attempt_id: Uuid, approved: bool) -> Result<Order> {
    let mut order = require_order(db, id)?;
    match order.saved.status {
        Status::CardPending {
            attempt_id: recorded,
        } if recorded == attempt_id => {
            order.saved.status = if approved {
                Status::Paid {
                    at: Utc::now(),
                    payment: Payment::Card { attempt_id },
                }
            } else {
                order.saved.cleared_attempts.push(attempt_id);
                Status::Unpaid
            };
            save_order(db, &order)?;
        }
        Status::Paid {
            payment: Payment::Card {
                attempt_id: recorded,
            },
            ..
        } if approved && recorded == attempt_id => {}
        Status::Unpaid if !approved && order.saved.cleared_attempts.contains(&attempt_id) => {}
        _ => {
            return Err(Error::rule(
                "This card attempt is no longer pending. Check the order status.",
            ));
        }
    }
    Ok(order)
}
