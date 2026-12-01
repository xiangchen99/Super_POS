use std::{path::Path, time::Duration};

use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, Row, TransactionBehavior, backup::Backup, params};
use serde::{Serialize, de::DeserializeOwned};
use uuid::Uuid;

use crate::{
    Action, Catalog, Cents, Draft, Error, Mutation, Order, OrderDetails, OrderId, Payment,
    RegisterView, Result, SavedOrder, Status, Totals, demo,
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
                        WHERE status = 'cardPending';",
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
                tx.pragma_update(None, "user_version", 1)?;
            }
            (APP_ID, 1) => {}
            _ => return Err(Error::rule("This database version is unsupported.")),
        }
        tx.commit()?;
        Ok(Self { db })
    }

    pub fn view(&self) -> Result<RegisterView> {
        register_view(&self.db)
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
    let draft_totals = Totals::for_lines(&draft.lines, catalog.tax_milli_percent.unwrap_or(0));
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
