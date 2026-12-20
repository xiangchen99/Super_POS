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

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrinterSettings {
    #[serde(default)]
    pub receipt_printer: String,
    #[serde(default)]
    pub kitchen_printer: String,
    #[serde(default)]
    pub auto_open_drawer_on_cash: bool,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub tax_milli_percent: Option<u32>,
    pub categories: Vec<Category>,
    pub items: Vec<MenuItem>,
    #[serde(default)]
    pub printers: PrinterSettings,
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
        validate_printer_target(&self.printers.receipt_printer)?;
        validate_printer_target(&self.printers.kitchen_printer)?;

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

fn validate_printer_target(target: &str) -> Result<()> {
    if target.chars().count() > 120 || target.chars().any(char::is_control) {
        return Err(Error::rule(
            "Enter a valid printer name or host:port (up to 120 characters).",
        ));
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

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomerAddress {
    #[serde(default)]
    pub number: String,
    #[serde(default)]
    pub street: String,
    #[serde(default)]
    pub apt: String,
    #[serde(default)]
    pub city: String,
    #[serde(default)]
    pub zip: String,
}

impl CustomerAddress {
    pub fn is_empty(&self) -> bool {
        self.number.trim().is_empty()
            && self.street.trim().is_empty()
            && self.apt.trim().is_empty()
            && self.city.trim().is_empty()
            && self.zip.trim().is_empty()
    }

    pub(crate) fn validate(&self) -> Result<()> {
        if self.number.chars().count() > 24
            || self.street.chars().count() > 80
            || self.apt.chars().count() > 24
            || self.city.chars().count() > 60
            || self.zip.chars().count() > 20
        {
            return Err(Error::rule("The delivery address is too long."));
        }
        Ok(())
    }
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomerRecord {
    pub phone_digits: String,
    pub phone: String,
    pub name: String,
    pub addresses: Vec<CustomerAddress>,
    pub note: String,
    pub updated_at: DateTime<Utc>,
}

fn default_guests() -> u16 {
    1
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
        #[serde(default)]
        note: String,
    },
    Delivery {
        name: String,
        phone: String,
        #[serde(default)]
        address: CustomerAddress,
        #[serde(default)]
        note: String,
        #[serde(default)]
        delivery_fee: Cents,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        driver: Option<String>,
        promised_at: Option<DateTime<Utc>>,
    },
    DineIn {
        table: String,
        #[serde(default = "default_guests")]
        guests: u16,
    },
}

impl OrderDetails {
    pub fn delivery_fee(&self) -> Cents {
        match self {
            Self::Delivery { delivery_fee, .. } => *delivery_fee,
            _ => Cents(0),
        }
    }

    pub(crate) fn validate(&self) -> Result<()> {
        match self {
            Self::PhonePickup { name, phone, .. } => {
                validate_name(name).map_err(|_| Error::rule("Enter a pickup name."))?;
                validate_phone(phone)?;
            }
            Self::Delivery {
                phone,
                address,
                delivery_fee,
                driver,
                ..
            } => {
                validate_phone(phone)?;
                address.validate()?;
                validate_price(*delivery_fee)?;
                if let Some(d) = driver
                    && d.chars().count() > 80
                {
                    return Err(Error::rule("Driver name is too long."));
                }
            }
            Self::DineIn { table, guests } => {
                validate_name(table).map_err(|_| Error::rule("Enter a table name."))?;
                if *guests == 0 || *guests > 99 {
                    return Err(Error::rule("Enter guests between 1 and 99."));
                }
            }
            Self::WalkIn => {}
        }
        Ok(())
    }
}

fn validate_phone(phone: &str) -> Result<()> {
    let digits = phone.chars().filter(char::is_ascii_digit).count();
    if !(7..=15).contains(&digits) || phone.chars().count() > 40 {
        return Err(Error::rule("Enter a valid callback number."));
    }
    Ok(())
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Discount {
    Percent { basis_points: u32 },
    Fixed { amount: Cents },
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
    #[serde(default)]
    pub sent_quantity: u16,
    #[serde(default)]
    pub is_custom: bool,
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
            sent_quantity: 0,
            is_custom: false,
        })
    }

    fn matches(&self, other: &Self) -> bool {
        !self.is_custom
            && !other.is_custom
            && self.item_id == other.item_id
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
#[serde(rename_all = "camelCase")]
pub struct Draft {
    pub id: OrderId,
    pub details: OrderDetails,
    pub lines: Vec<Line>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub discount: Option<Discount>,
    #[serde(default)]
    pub tip: Cents,
}

pub(crate) fn apply_edit(
    details: &mut OrderDetails,
    lines: &mut Vec<Line>,
    discount: &mut Option<Discount>,
    tip: &mut Cents,
    edit: DraftEdit,
    catalog: &Catalog,
) -> Result<()> {
    match edit {
        DraftEdit::WalkIn => *details = OrderDetails::WalkIn,
        DraftEdit::PhonePickup => match details {
            OrderDetails::PhonePickup { .. } => {}
            OrderDetails::Delivery {
                name,
                phone,
                note,
                promised_at,
                ..
            } => {
                *details = OrderDetails::PhonePickup {
                    name: name.clone(),
                    phone: phone.clone(),
                    promised_at: *promised_at,
                    note: note.clone(),
                };
            }
            _ => {
                *details = OrderDetails::PhonePickup {
                    name: String::new(),
                    phone: String::new(),
                    promised_at: None,
                    note: String::new(),
                };
            }
        },
        DraftEdit::Delivery => match details {
            OrderDetails::Delivery { .. } => {}
            OrderDetails::PhonePickup {
                name,
                phone,
                note,
                promised_at,
            } => {
                *details = OrderDetails::Delivery {
                    name: name.clone(),
                    phone: phone.clone(),
                    address: CustomerAddress::default(),
                    note: note.clone(),
                    delivery_fee: Cents(0),
                    driver: None,
                    promised_at: *promised_at,
                };
            }
            _ => {
                *details = OrderDetails::Delivery {
                    name: String::new(),
                    phone: String::new(),
                    address: CustomerAddress::default(),
                    note: String::new(),
                    delivery_fee: Cents(0),
                    driver: None,
                    promised_at: None,
                };
            }
        },
        DraftEdit::PickupDetails {
            name,
            phone,
            promised_at,
            note,
        } => {
            if !matches!(
                details,
                OrderDetails::PhonePickup { .. } | OrderDetails::Delivery { .. }
            ) {
                return Err(Error::rule(
                    "Switch to phone pickup to enter pickup details.",
                ));
            }
            if name.chars().count() > 80 || phone.chars().count() > 40 || note.chars().count() > 200
            {
                return Err(Error::rule("The pickup name, phone, or note is too long."));
            }
            *details = OrderDetails::PhonePickup {
                name,
                phone,
                promised_at,
                note,
            };
        }
        DraftEdit::DeliveryDetails {
            name,
            phone,
            address,
            note,
            delivery_fee,
            promised_at,
        } => {
            if name.chars().count() > 80 || phone.chars().count() > 40 || note.chars().count() > 200
            {
                return Err(Error::rule(
                    "The customer name, phone, or note is too long.",
                ));
            }
            address.validate()?;
            validate_price(delivery_fee)?;
            let driver = match details {
                OrderDetails::Delivery { driver, .. } => driver.clone(),
                _ => None,
            };
            *details = OrderDetails::Delivery {
                name,
                phone,
                address,
                note,
                delivery_fee,
                driver,
                promised_at,
            };
        }
        DraftEdit::SetDeliveryFee { fee } => {
            validate_price(fee)?;
            if let OrderDetails::Delivery { delivery_fee, .. } = details {
                *delivery_fee = fee;
            } else {
                return Err(Error::rule(
                    "Switch to Delivery before setting a delivery charge.",
                ));
            }
        }
        DraftEdit::DineIn { table, guests } => {
            validate_name(&table).map_err(|_| Error::rule("Enter a table name."))?;
            if guests == 0 || guests > 99 {
                return Err(Error::rule("Enter guests between 1 and 99."));
            }
            *details = OrderDetails::DineIn { table, guests };
        }
        DraftEdit::SetGuests { guests } => {
            if guests == 0 || guests > 99 {
                return Err(Error::rule("Enter guests between 1 and 99."));
            }
            if let OrderDetails::DineIn {
                guests: current, ..
            } = details
            {
                *current = guests;
            } else {
                return Err(Error::rule(
                    "Switch to Dine In before changing guest count.",
                ));
            }
        }
        DraftEdit::Add { item_id, options } => {
            let line = Line::new(catalog.available_item(item_id)?, &options)?;
            if let Some(existing) = lines.iter_mut().find(|row| row.matches(&line)) {
                existing.increase()?;
            } else {
                if lines.len() == 100 {
                    return Err(Error::rule("The ticket has reached its 100-line limit."));
                }
                lines.push(line);
            }
        }
        DraftEdit::AddCondiment {
            line_id,
            name,
            name_zh,
            price,
        } => {
            validate_name(&name)?;
            validate_optional_name(name_zh.as_deref())?;
            validate_price(price)?;
            let line = line_mut(lines, line_id)?;
            if line.modifiers.len() >= 20 {
                return Err(Error::rule("This item has reached its 20-modifier limit."));
            }
            line.modifiers.push(SelectedModifier {
                name: name.trim().to_string(),
                name_zh: name_zh.map(|value| value.trim().to_string()),
                price,
            });
        }
        DraftEdit::AddCustom {
            name,
            name_zh,
            price,
            taxable,
        } => {
            validate_name(&name)?;
            validate_optional_name(name_zh.as_deref())?;
            validate_price(price)?;
            if lines.len() == 100 {
                return Err(Error::rule("The ticket has reached its 100-line limit."));
            }
            lines.push(Line {
                id: Uuid::new_v4(),
                item_id: Uuid::nil(),
                name: name.trim().to_string(),
                name_zh: name_zh.map(|value| value.trim().to_string()),
                unit_price: price,
                taxable,
                modifiers: Vec::new(),
                quantity: 1,
                sent_quantity: 0,
                is_custom: true,
            });
        }
        DraftEdit::SetLinePrice { line_id, price } => {
            validate_price(price)?;
            line_mut(lines, line_id)?.unit_price = price;
        }
        DraftEdit::SetDiscount { discount: next } => {
            if let Some(rule) = next {
                match rule {
                    Discount::Percent { basis_points } if basis_points > 10_000 => {
                        return Err(Error::rule("Enter a discount between 0% and 100%."));
                    }
                    Discount::Fixed { amount } => validate_price(amount)?,
                    _ => {}
                }
            }
            *discount = next;
        }
        DraftEdit::SetTip { tip: next } => {
            validate_price(next)?;
            *tip = next;
        }
        DraftEdit::Increase { line_id } => {
            let line = line_mut(lines, line_id)?;
            if !line.is_custom {
                catalog.available_item(line.item_id)?;
            }
            line.increase()?;
        }
        DraftEdit::Decrease { line_id } => {
            let line = line_mut(lines, line_id)?;
            line.quantity -= 1;
            line.sent_quantity = line.sent_quantity.min(line.quantity);
            lines.retain(|line| line.quantity > 0);
        }
        DraftEdit::Remove { line_id } => lines.retain(|line| line.id != line_id),
    }
    Ok(())
}

fn line_mut(lines: &mut [Line], line_id: Uuid) -> Result<&mut Line> {
    lines
        .iter_mut()
        .find(|line| line.id == line_id)
        .ok_or_else(|| Error::rule("This item is no longer on the ticket."))
}

impl Draft {
    pub(crate) fn new() -> Self {
        Self {
            id: OrderId::new(),
            details: OrderDetails::WalkIn,
            lines: Vec::new(),
            discount: None,
            tip: Cents(0),
        }
    }

    pub(crate) fn edit(&mut self, edit: DraftEdit, catalog: &Catalog) -> Result<()> {
        apply_edit(
            &mut self.details,
            &mut self.lines,
            &mut self.discount,
            &mut self.tip,
            edit,
            catalog,
        )
    }

    pub(crate) fn snapshot_open(&self, catalog: &Catalog) -> Result<Ticket> {
        if self.lines.is_empty() {
            return Err(Error::rule("Add an item to the ticket first."));
        }
        if let OrderDetails::PhonePickup { name, phone, .. } = &self.details
            && (name.chars().count() > 80 || phone.chars().count() > 40)
        {
            return Err(Error::rule(
                "The pickup name or callback number is too long.",
            ));
        }
        for line in &self.lines {
            if !line.is_custom {
                catalog.available_item(line.item_id)?;
            }
        }
        let tax_milli_percent = catalog
            .tax_milli_percent
            .ok_or_else(|| Error::rule("Set the store tax rate in Menu before taking orders."))?;
        let fee = self.details.delivery_fee();
        Ok(Ticket {
            details: self.details.clone(),
            lines: self.lines.clone(),
            tax_milli_percent,
            discount: self.discount,
            tip: self.tip,
            totals: Totals::compute(&self.lines, tax_milli_percent, self.discount, fee, self.tip),
        })
    }

    pub(crate) fn snapshot(&self, catalog: &Catalog) -> Result<Ticket> {
        if self.lines.is_empty() {
            return Err(Error::rule("Add an item to the ticket first."));
        }
        self.details.validate()?;
        for line in &self.lines {
            if !line.is_custom {
                catalog.available_item(line.item_id)?;
            }
        }
        let tax_milli_percent = catalog
            .tax_milli_percent
            .ok_or_else(|| Error::rule("Set the store tax rate in Menu before taking orders."))?;
        let fee = self.details.delivery_fee();
        Ok(Ticket {
            details: self.details.clone(),
            lines: self.lines.clone(),
            tax_milli_percent,
            discount: self.discount,
            tip: self.tip,
            totals: Totals::compute(&self.lines, tax_milli_percent, self.discount, fee, self.tip),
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
    Delivery,
    PickupDetails {
        name: String,
        phone: String,
        promised_at: Option<DateTime<Utc>>,
        #[serde(default)]
        note: String,
    },
    DeliveryDetails {
        name: String,
        phone: String,
        address: CustomerAddress,
        #[serde(default)]
        note: String,
        delivery_fee: Cents,
        promised_at: Option<DateTime<Utc>>,
    },
    SetDeliveryFee {
        fee: Cents,
    },
    DineIn {
        table: String,
        guests: u16,
    },
    SetGuests {
        guests: u16,
    },
    Add {
        item_id: Uuid,
        options: Vec<Uuid>,
    },
    AddCondiment {
        line_id: Uuid,
        name: String,
        #[serde(default)]
        name_zh: Option<String>,
        price: Cents,
    },
    AddCustom {
        name: String,
        #[serde(default)]
        name_zh: Option<String>,
        price: Cents,
        taxable: bool,
    },
    SetLinePrice {
        line_id: Uuid,
        price: Cents,
    },
    SetDiscount {
        discount: Option<Discount>,
    },
    SetTip {
        tip: Cents,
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
#[serde(rename_all = "camelCase")]
pub struct Totals {
    pub subtotal: Cents,
    #[serde(default)]
    pub discount: Cents,
    pub tax: Cents,
    #[serde(default)]
    pub delivery_fee: Cents,
    #[serde(default)]
    pub tip: Cents,
    pub total: Cents,
}

impl Totals {
    pub fn for_lines(lines: &[Line], tax_milli_percent: u32) -> Self {
        Self::compute(lines, tax_milli_percent, None, Cents(0), Cents(0))
    }

    pub fn compute(
        lines: &[Line],
        tax_milli_percent: u32,
        discount: Option<Discount>,
        delivery_fee: Cents,
        tip: Cents,
    ) -> Self {
        let mut subtotal = 0;
        let mut taxable = 0;
        for line in lines {
            let amount = line.extended_price();
            subtotal += amount;
            if line.taxable {
                taxable += amount;
            }
        }
        let discount_cents = match discount {
            Some(Discount::Percent { basis_points }) => {
                (subtotal * i64::from(basis_points.min(10_000)) + 5_000) / 10_000
            }
            Some(Discount::Fixed { amount }) => amount.0.clamp(0, subtotal),
            None => 0,
        };
        let taxable_after = if subtotal == 0 {
            0
        } else if taxable == subtotal {
            subtotal - discount_cents
        } else {
            let share = (discount_cents * taxable + subtotal / 2) / subtotal;
            (taxable - share).max(0)
        };
        let scale = i64::from(TAX_SCALE);
        let tax = (taxable_after * i64::from(tax_milli_percent) + scale / 2) / scale;
        let fee_cents = delivery_fee.0.max(0);
        let tip_cents = tip.0.max(0);
        Self {
            subtotal: Cents(subtotal),
            discount: Cents(discount_cents),
            tax: Cents(tax),
            delivery_fee: Cents(fee_cents),
            tip: Cents(tip_cents),
            total: Cents(subtotal - discount_cents + tax + fee_cents + tip_cents),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ticket {
    pub details: OrderDetails,
    pub lines: Vec<Line>,
    pub tax_milli_percent: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub discount: Option<Discount>,
    #[serde(default)]
    pub tip: Cents,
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

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelSummary {
    pub count: u64,
    pub total: Cents,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SalesReport {
    pub paid_count: u64,
    pub subtotal: Cents,
    pub discounts: Cents,
    pub tax: Cents,
    pub delivery_fees: Cents,
    pub tips: Cents,
    pub grand_total: Cents,
    pub cash_count: u64,
    pub cash_total: Cents,
    pub card_count: u64,
    pub card_total: Cents,
    pub walk_in: ChannelSummary,
    pub phone_pickup: ChannelSummary,
    pub delivery: ChannelSummary,
    pub dine_in: ChannelSummary,
    pub unpaid_count: u64,
    pub unpaid_total: Cents,
    pub void_count: u64,
    pub void_total: Cents,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum BatchPayMethod {
    Cash,
    Card,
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
    SaveOrder {
        id: OrderId,
    },
    EditOrder {
        id: OrderId,
        edit: DraftEdit,
    },
    MarkSent {
        id: OrderId,
    },
    ReOrder {
        id: OrderId,
    },
    MarkUnpaid {
        id: OrderId,
    },
    AssignDriver {
        id: OrderId,
        driver: Option<String>,
    },
    SaveCustomer {
        phone: String,
        name: String,
        address: Option<CustomerAddress>,
        #[serde(default)]
        note: String,
    },
    CombineOrders {
        source_id: OrderId,
        target_id: OrderId,
    },
    TransferLines {
        source_id: OrderId,
        target_id: Option<OrderId>,
        line_ids: Vec<Uuid>,
    },
    BatchPay {
        ids: Vec<OrderId>,
        method: BatchPayMethod,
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
