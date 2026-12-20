use std::collections::HashSet;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{Error, Result};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct OrderId(pub Uuid);

impl OrderId {
    pub(crate) fn new() -> Self {
        Self(Uuid::new_v4())
    }
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct Cents(pub i64);

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub tax_milli_percent: Option<u32>,
    pub categories: Vec<Category>,
    pub items: Vec<MenuItem>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: Uuid,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuItem {
    pub id: Uuid,
    pub category_id: Uuid,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
    pub price: Cents,
    pub taxable: bool,
    pub sold_out: bool,
    pub groups: Vec<ModifierGroup>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierGroup {
    pub id: Uuid,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
    pub required: bool,
    pub options: Vec<ModifierOption>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierOption {
    pub id: Uuid,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
    pub price: Cents,
}

const MAX_ITEM_PRICE: i64 = 1_000_000;
const TAX_SCALE: u32 = 100_000;

impl Catalog {
    pub(crate) fn validate(&self) -> Result<()> {
        if self.tax_milli_percent.is_some_and(|rate| rate > TAX_SCALE) {
            return Err(Error::rule("Enter a tax rate between 0% and 100%."));
        }

        let mut categories = HashSet::new();
        for category in &self.categories {
            validate_name(&category.name)?;
            validate_optional_name(category.name_zh.as_deref())?;
            insert_id(&mut categories, category.id)?;
        }

        let mut items = HashSet::new();
        for item in &self.items {
            validate_name(&item.name)?;
            validate_optional_name(item.name_zh.as_deref())?;
            validate_price(item.price)?;
            insert_id(&mut items, item.id)?;
            if !categories.contains(&item.category_id) {
                return Err(Error::rule("Every item needs a menu category."));
            }
            if item.groups.len() > 10 {
                return Err(Error::rule("An item can have up to 10 modifier groups."));
            }
            let mut groups = HashSet::new();
            let mut options = HashSet::new();
            for group in &item.groups {
                validate_name(&group.name)?;
                validate_optional_name(group.name_zh.as_deref())?;
                insert_id(&mut groups, group.id)?;
                if group.options.is_empty() {
                    return Err(Error::rule("Every modifier group needs an option."));
                }
                for option in &group.options {
                    validate_name(&option.name)?;
                    validate_optional_name(option.name_zh.as_deref())?;
                    validate_price(option.price)?;
                    insert_id(&mut options, option.id)?;
                }
            }
        }
        Ok(())
    }

    pub(crate) fn available_item(&self, id: Uuid) -> Result<&MenuItem> {
        self.items
            .iter()
            .find(|item| item.id == id && !item.sold_out)
            .ok_or_else(|| Error::rule("This item is no longer available. Check the menu."))
    }
}

fn validate_name(name: &str) -> Result<()> {
    if name.trim().is_empty() || name.chars().count() > 80 {
        return Err(Error::rule("Enter a name between 1 and 80 characters."));
    }
    Ok(())
}

fn validate_optional_name(name: Option<&str>) -> Result<()> {
    if let Some(value) = name {
        validate_name(value)?;
    }
    Ok(())
}

fn validate_price(price: Cents) -> Result<()> {
    if !(0..=MAX_ITEM_PRICE).contains(&price.0) {
        return Err(Error::rule("Enter a price between $0.00 and $10,000.00."));
    }
    Ok(())
}

fn insert_id(ids: &mut HashSet<Uuid>, id: Uuid) -> Result<()> {
    if !ids.insert(id) {
        return Err(Error::rule("Menu entries must have unique IDs."));
    }
    Ok(())
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum OrderDetails {
    WalkIn,
    PhonePickup {
        name: String,
        phone: String,
        promised_at: Option<DateTime<Utc>>,
    },
}

impl OrderDetails {
    pub(crate) fn validate(&self) -> Result<()> {
        if let Self::PhonePickup { name, phone, .. } = self {
            validate_name(name).map_err(|_| Error::rule("Enter a pickup name."))?;
            let digits = phone.chars().filter(char::is_ascii_digit).count();
            if !(7..=15).contains(&digits) || phone.chars().count() > 40 {
                return Err(Error::rule("Enter a valid callback number."));
            }
        }
        Ok(())
    }
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub id: Uuid,
    pub item_id: Uuid,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
    pub unit_price: Cents,
    pub taxable: bool,
    pub modifiers: Vec<SelectedModifier>,
    pub quantity: u16,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectedModifier {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_zh: Option<String>,
    pub price: Cents,
}

impl Line {
    fn new(item: &MenuItem, selected: &[Uuid]) -> Result<Self> {
        let mut remaining: HashSet<_> = selected.iter().copied().collect();
        if remaining.len() != selected.len() {
            return Err(Error::rule("Choose each modifier once."));
        }
        let mut modifiers = Vec::new();
        for group in &item.groups {
            let options: Vec<_> = group
                .options
                .iter()
                .filter(|option| remaining.remove(&option.id))
                .collect();
            match options.as_slice() {
                [option] => modifiers.push(SelectedModifier {
                    name: option.name.clone(),
                    name_zh: option.name_zh.clone(),
                    price: option.price,
                }),
                [] if !group.required => {}
                _ => {
                    return Err(Error::rule(format!(
                        "Choose one option for {}.",
                        group.name
                    )));
                }
            }
        }
        if !remaining.is_empty() {
            return Err(Error::rule(
                "A selected modifier has changed. Choose it again.",
            ));
        }
        Ok(Self {
            id: Uuid::new_v4(),
            item_id: item.id,
            name: item.name.clone(),
            name_zh: item.name_zh.clone(),
            unit_price: item.price,
            taxable: item.taxable,
            modifiers,
            quantity: 1,
        })
    }

    fn matches(&self, other: &Self) -> bool {
        self.item_id == other.item_id
            && self.name == other.name
            && self.name_zh == other.name_zh
            && self.unit_price == other.unit_price
            && self.taxable == other.taxable
            && self.modifiers == other.modifiers
    }

    fn extended_price(&self) -> i64 {
        let modifiers: i64 = self.modifiers.iter().map(|option| option.price.0).sum();
        (self.unit_price.0 + modifiers) * i64::from(self.quantity)
    }

    fn increase(&mut self) -> Result<()> {
        if self.quantity == 99 {
            return Err(Error::rule("Use a new ticket for more than 99 of an item."));
        }
        self.quantity += 1;
        Ok(())
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Draft {
    pub id: OrderId,
    pub details: OrderDetails,
    pub lines: Vec<Line>,
}

impl Draft {
    pub(crate) fn new() -> Self {
        Self {
            id: OrderId::new(),
            details: OrderDetails::WalkIn,
            lines: Vec::new(),
        }
    }

    pub(crate) fn edit(&mut self, edit: DraftEdit, catalog: &Catalog) -> Result<()> {
        match edit {
            DraftEdit::WalkIn => self.details = OrderDetails::WalkIn,
            DraftEdit::PhonePickup => {
                if self.details == OrderDetails::WalkIn {
                    self.details = OrderDetails::PhonePickup {
                        name: String::new(),
                        phone: String::new(),
                        promised_at: None,
                    };
                }
            }
            DraftEdit::PickupDetails {
                name,
                phone,
                promised_at,
            } => {
                if self.details == OrderDetails::WalkIn {
                    return Err(Error::rule(
                        "Switch to phone pickup to enter pickup details.",
                    ));
                }
                if name.chars().count() > 80 || phone.chars().count() > 40 {
                    return Err(Error::rule(
                        "The pickup name or callback number is too long.",
                    ));
                }
                self.details = OrderDetails::PhonePickup {
                    name,
                    phone,
                    promised_at,
                };
            }
            DraftEdit::Add { item_id, options } => {
                let line = Line::new(catalog.available_item(item_id)?, &options)?;
                if let Some(existing) = self.lines.iter_mut().find(|row| row.matches(&line)) {
                    existing.increase()?;
                } else {
                    if self.lines.len() == 100 {
                        return Err(Error::rule("The ticket has reached its 100-line limit."));
                    }
                    self.lines.push(line);
                }
            }
            DraftEdit::Increase { line_id } => {
                let line = self.line_mut(line_id)?;
                catalog.available_item(line.item_id)?;
                line.increase()?;
            }
            DraftEdit::Decrease { line_id } => {
                self.line_mut(line_id)?.quantity -= 1;
                self.lines.retain(|line| line.quantity > 0);
            }
            DraftEdit::Remove { line_id } => self.lines.retain(|line| line.id != line_id),
        }
        Ok(())
    }

    fn line_mut(&mut self, line_id: Uuid) -> Result<&mut Line> {
        self.lines
            .iter_mut()
            .find(|line| line.id == line_id)
            .ok_or_else(|| Error::rule("This item is no longer on the ticket."))
    }

    pub(crate) fn snapshot(&self, catalog: &Catalog) -> Result<Ticket> {
        if self.lines.is_empty() {
            return Err(Error::rule("Add an item to the ticket first."));
        }
        self.details.validate()?;
        for line in &self.lines {
            catalog.available_item(line.item_id)?;
        }
        let tax_milli_percent = catalog
            .tax_milli_percent
            .ok_or_else(|| Error::rule("Set the store tax rate in Menu before taking orders."))?;
        Ok(Ticket {
            details: self.details.clone(),
            lines: self.lines.clone(),
            tax_milli_percent,
            totals: Totals::for_lines(&self.lines, tax_milli_percent),
        })
    }
}

#[derive(Debug, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum DraftEdit {
    WalkIn,
    PhonePickup,
    PickupDetails {
        name: String,
        phone: String,
        promised_at: Option<DateTime<Utc>>,
    },
    Add {
        item_id: Uuid,
        options: Vec<Uuid>,
    },
    Increase {
        line_id: Uuid,
    },
    Decrease {
        line_id: Uuid,
    },
    Remove {
        line_id: Uuid,
    },
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct Totals {
    pub subtotal: Cents,
    pub tax: Cents,
    pub total: Cents,
}

impl Totals {
    pub fn for_lines(lines: &[Line], tax_milli_percent: u32) -> Self {
        let mut subtotal = 0;
        let mut taxable = 0;
        for line in lines {
            let amount = line.extended_price();
            subtotal += amount;
            if line.taxable {
                taxable += amount;
            }
        }
        let scale = i64::from(TAX_SCALE);
        let tax = (taxable * i64::from(tax_milli_percent) + scale / 2) / scale;
        Self {
            subtotal: Cents(subtotal),
            tax: Cents(tax),
            total: Cents(subtotal + tax),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ticket {
    pub details: OrderDetails,
    pub lines: Vec<Line>,
    pub tax_milli_percent: u32,
    pub totals: Totals,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Payment {
    Cash { received: Cents, change: Cents },
    Card { attempt_id: Uuid },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Status {
    Unpaid,
    CardPending { attempt_id: Uuid },
    Paid { at: DateTime<Utc>, payment: Payment },
    Cancelled { at: DateTime<Utc> },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedOrder {
    pub ticket: Ticket,
    pub status: Status,
    pub created_at: DateTime<Utc>,
    pub(crate) cleared_attempts: Vec<Uuid>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Order {
    pub id: OrderId,
    pub number: i64,
    #[serde(flatten)]
    pub saved: SavedOrder,
}

#[derive(Debug, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Action {
    EditDraft {
        id: OrderId,
        edit: DraftEdit,
    },
    ResetDraft {
        id: OrderId,
    },
    SaveCatalog {
        catalog: Catalog,
    },
    SubmitPickup {
        id: OrderId,
    },
    CancelOrder {
        id: OrderId,
    },
    TakeCash {
        id: OrderId,
        expected_total: Cents,
        received: Cents,
    },
    BeginCard {
        id: OrderId,
        expected_total: Cents,
        attempt_id: Uuid,
    },
    ResolveCard {
        id: OrderId,
        attempt_id: Uuid,
        approved: bool,
    },
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterView {
    pub catalog: Catalog,
    pub draft: Draft,
    pub draft_totals: Totals,
    pub open_orders: Vec<Order>,
}

#[derive(Debug, Serialize)]
pub struct Mutation {
    pub register: RegisterView,
    pub order: Option<Order>,
}
