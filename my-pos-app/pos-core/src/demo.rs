use uuid::Uuid;

use crate::{Catalog, Category, Cents, MenuItem, ModifierGroup, ModifierOption};

pub(crate) fn catalog() -> Catalog {
    let sections: [(&str, &[(&str, i64)]); 6] = [
        (
            "Favorites",
            &[
                ("General Tso’s Chicken", 1395),
                ("Sesame Chicken", 1395),
                ("Orange Chicken", 1395),
            ],
        ),
        (
            "Appetizers",
            &[
                ("Pork Egg Roll", 195),
                ("Crab Rangoon", 695),
                ("Steamed Dumplings", 795),
            ],
        ),
        (
            "Chicken",
            &[
                ("Chicken with Broccoli", 1295),
                ("Kung Pao Chicken", 1295),
                ("Sweet & Sour Chicken", 1295),
            ],
        ),
        (
            "Beef & shrimp",
            &[
                ("Beef with Broccoli", 1495),
                ("Mongolian Beef", 1595),
                ("Shrimp with Garlic Sauce", 1595),
            ],
        ),
        (
            "Rice & noodles",
            &[
                ("House Fried Rice", 1195),
                ("Chicken Lo Mein", 1095),
                ("Vegetable Fried Rice", 995),
            ],
        ),
        (
            "Drinks",
            &[
                ("Bottled Water", 150),
                ("Canned Soda", 195),
                ("Hot Tea", 250),
            ],
        ),
    ];
    let mut catalog = Catalog {
        tax_milli_percent: Some(8_000),
        ..Catalog::default()
    };
    for (index, (name, items)) in sections.into_iter().enumerate() {
        let category_id = Uuid::new_v4();
        catalog.categories.push(Category {
            id: category_id,
            name: name.into(),
        });
        for (item_index, &(name, price)) in items.iter().enumerate() {
            let mut groups = Vec::new();
            if matches!(index, 0 | 2 | 3) {
                groups.push(ModifierGroup {
                    id: Uuid::new_v4(),
                    name: "Rice".into(),
                    required: true,
                    options: vec![option("White rice", 0), option("Fried rice", 150)],
                });
                groups.push(ModifierGroup {
                    id: Uuid::new_v4(),
                    name: "Spice level".into(),
                    required: false,
                    options: vec![option("Mild", 0), option("Extra spicy", 0)],
                });
            }
            catalog.items.push(MenuItem {
                id: Uuid::new_v4(),
                category_id,
                name: name.into(),
                price: Cents(price),
                taxable: true,
                sold_out: index == 3 && item_index == 2,
                groups,
            });
        }
    }
    catalog
}

fn option(name: &str, price: i64) -> ModifierOption {
    ModifierOption {
        id: Uuid::new_v4(),
        name: name.into(),
        price: Cents(price),
    }
}
