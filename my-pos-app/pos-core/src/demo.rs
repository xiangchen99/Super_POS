use uuid::Uuid;

use crate::{Catalog, Category, Cents, MenuItem, ModifierGroup, ModifierOption};

pub(crate) fn catalog() -> Catalog {
    let sections: [(&str, &str, &[(&str, &str, i64)]); 6] = [
        (
            "Favorites",
            "招牌推荐",
            &[
                ("General Tso’s Chicken", "左宗棠鸡", 1395),
                ("Sesame Chicken", "芝麻鸡", 1395),
                ("Orange Chicken", "陈皮鸡", 1395),
            ],
        ),
        (
            "Appetizers",
            "头盘小吃",
            &[
                ("Pork Egg Roll", "猪肉春卷", 195),
                ("Crab Rangoon", "蟹肉馄饨", 695),
                ("Steamed Dumplings", "蒸饺", 795),
            ],
        ),
        (
            "Chicken",
            "鸡肉",
            &[
                ("Chicken with Broccoli", "西兰花鸡", 1295),
                ("Kung Pao Chicken", "宫保鸡丁", 1295),
                ("Sweet & Sour Chicken", "酸甜鸡", 1295),
            ],
        ),
        (
            "Beef & shrimp",
            "牛肉与虾",
            &[
                ("Beef with Broccoli", "西兰花牛肉", 1495),
                ("Mongolian Beef", "蒙古牛肉", 1595),
                ("Shrimp with Garlic Sauce", "鱼香虾", 1595),
            ],
        ),
        (
            "Rice & noodles",
            "炒饭炒面",
            &[
                ("House Fried Rice", "招牌炒饭", 1195),
                ("Chicken Lo Mein", "鸡肉捞面", 1095),
                ("Vegetable Fried Rice", "蔬菜炒饭", 995),
            ],
        ),
        (
            "Drinks",
            "饮料",
            &[
                ("Bottled Water", "瓶装水", 150),
                ("Canned Soda", "罐装汽水", 195),
                ("Hot Tea", "热茶", 250),
            ],
        ),
    ];
    let mut catalog = Catalog {
        tax_milli_percent: Some(8_000),
        ..Catalog::default()
    };
    for (index, (name, name_zh, items)) in sections.into_iter().enumerate() {
        let category_id = Uuid::new_v4();
        catalog.categories.push(Category {
            id: category_id,
            name: name.into(),
            name_zh: Some(name_zh.into()),
        });
        for (item_index, &(name, name_zh, price)) in items.iter().enumerate() {
            let mut groups = Vec::new();
            if matches!(index, 0 | 2 | 3) {
                groups.push(ModifierGroup {
                    id: Uuid::new_v4(),
                    name: "Rice".into(),
                    name_zh: Some("米饭".into()),
                    required: true,
                    options: vec![
                        option("White rice", "白饭", 0),
                        option("Fried rice", "炒饭", 150),
                    ],
                });
                groups.push(ModifierGroup {
                    id: Uuid::new_v4(),
                    name: "Spice level".into(),
                    name_zh: Some("辣度".into()),
                    required: false,
                    options: vec![option("Mild", "微辣", 0), option("Extra spicy", "特辣", 0)],
                });
            }
            catalog.items.push(MenuItem {
                id: Uuid::new_v4(),
                category_id,
                name: name.into(),
                name_zh: Some(name_zh.into()),
                price: Cents(price),
                taxable: true,
                sold_out: index == 3 && item_index == 2,
                groups,
            });
        }
    }
    catalog
}

fn option(name: &str, name_zh: &str, price: i64) -> ModifierOption {
    ModifierOption {
        id: Uuid::new_v4(),
        name: name.into(),
        name_zh: Some(name_zh.into()),
        price: Cents(price),
    }
}
