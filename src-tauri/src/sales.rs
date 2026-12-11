
use chrono::{Datelike, Days, Months, NaiveDate};
use rust_decimal::Decimal;
use sqlx::SqlitePool;
use std::{collections::HashMap, str::FromStr};
use tauri::State;

use crate::{
    error::AppErrors,
    session::{require_admin, Session},
};

#[derive(serde::Serialize)]
pub struct SalesBucket {
    pub label: String,
    pub full_label: String,
    #[serde(with = "rust_decimal::serde::str")]
    pub total: Decimal,
}

#[derive(serde::Serialize)]
pub struct TopProduct {
    pub product: String,
    #[serde(with = "rust_decimal::serde::str")]
    pub quantity: Decimal,
    #[serde(with = "rust_decimal::serde::str")]
    pub revenue: Decimal,
}

#[derive(serde::Serialize)]
pub struct SalesSummary {
    pub range_start: String,
    pub range_end: String,
    pub order_count: i64,

    #[serde(with = "rust_decimal::serde::str")]
    pub total_sales: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub items_sold: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub average_order: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub discount_total: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub cash_total: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub card_total: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub qr_total: Decimal,

    pub buckets: Vec<SalesBucket>,
    pub top_products: Vec<TopProduct>,

    #[serde(with = "rust_decimal::serde::str")]
    pub expenses_total: Decimal,

    #[serde(with = "rust_decimal::serde::str")]
    pub cash_in_hand: Decimal,
}

#[derive(sqlx::FromRow)]
struct OrderRow {
    date: String,
    time: String,
    total: String,
    discount: String,
    payment_method: String,
}

#[derive(sqlx::FromRow)]
struct ProductRow {
    item_name: String,
    variant: String,
    quantity: i64,
    price: String,
}

#[derive(sqlx::FromRow)]
struct ExpenseRow {
    price: String,
}

fn parse_money(value: &str) -> Result<Decimal, AppErrors> {
    Decimal::from_str(value)
        .map_err(|_| AppErrors::FailedToParseToDecimal)
}

fn database_error(error: sqlx::Error) -> AppErrors {
    AppErrors::FailedToGetDataFromDatabase(error.to_string())
}

fn get_bounds(range: &str, date: NaiveDate) -> Result<(NaiveDate, NaiveDate), AppErrors> {
    let invalid = || AppErrors::InvalidInput("Invalid reporting range".into());

    match range {
        "daily" => Ok((date, date + Days::new(1))),

        "weekly" => {
            let start = date - Days::new(
                date.weekday().num_days_from_monday() as u64
            );

            Ok((start, start + Days::new(7)))
        }

        "monthly" => {
            let start = date.with_day(1).ok_or_else(invalid)?;
            let end = start
                .checked_add_months(Months::new(1))
                .ok_or_else(invalid)?;

            Ok((start, end))
        }

        "yearly" => {
            let start = NaiveDate::from_ymd_opt(date.year(), 1, 1)
                .ok_or_else(invalid)?;

            let end = NaiveDate::from_ymd_opt(date.year() + 1, 1, 1)
                .ok_or_else(invalid)?;

            Ok((start, end))
        }

        _ => Err(invalid()),
    }
}

pub async fn fetch_summary(pool: &SqlitePool, range: &str, date: NaiveDate) -> Result<SalesSummary, AppErrors> {

    let (start, end) = get_bounds(range, date)?;

    let start_text = start.format("%Y-%m-%d").to_string();
    let end_text = end.format("%Y-%m-%d").to_string();

    let orders = sqlx::query_as::<_, OrderRow>(
        r#"
        SELECT
            date,
            time,
            total,
            COALESCE(discount, '0') AS discount,
            payment_method
        FROM Orders
        WHERE date >= ? AND date < ?
        ORDER BY date, time
        "#
    )
    .bind(&start_text)
    .bind(&end_text)
    .fetch_all(pool)
    .await
    .map_err(database_error)?;

    let mut total_sales = Decimal::ZERO;
    let mut discount_total = Decimal::ZERO;

    let mut cash_total = Decimal::ZERO;
    let mut card_total = Decimal::ZERO;
    let mut qr_total = Decimal::ZERO;

    let mut hourly = HashMap::<usize, Decimal>::new();
    let mut daily = HashMap::<NaiveDate, Decimal>::new();
    let mut monthly = HashMap::<u32, Decimal>::new();

    for order in &orders {
        let gross = parse_money(&order.total)?;
        let discount = parse_money(&order.discount)?;

        let net = gross - discount;

        total_sales += net;
        discount_total += discount;

        match order.payment_method.as_str() {
            "cash" => cash_total += net,
            "card" => card_total += net,
            "qr" => qr_total += net,
            _ => {}
        }

        let order_date = NaiveDate::parse_from_str(
            &order.date,
            "%Y-%m-%d",
        ).map_err(|_| AppErrors::FailedToParseToDecimal)?;

        *daily.entry(order_date)
            .or_insert(Decimal::ZERO) += net;

        *monthly.entry(order_date.month())
            .or_insert(Decimal::ZERO) += net;

        let hour = order.time
            .get(0..2)
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(0);

        if hour < 24 {
            *hourly.entry(hour)
                .or_insert(Decimal::ZERO) += net;
        }
    }

    // Product sales
    let product_rows = sqlx::query_as::<_, ProductRow>(
        r#"
        SELECT
            i.item_name AS item_name,
            v.variant AS variant,
            od.quantity AS quantity,
            v.price AS price
        FROM Order_Details od
        JOIN Orders o
            ON o.order_id = od.order_id
        JOIN Item_Variant v
            ON v.variant_id = od.variant_id
        JOIN Item i
            ON i.item_id = v.item_id
        WHERE o.date >= ? AND o.date < ?
        "#
    )
    .bind(&start_text)
    .bind(&end_text)
    .fetch_all(pool)
    .await
    .map_err(database_error)?;

    let mut products =
        HashMap::<String, (Decimal, Decimal)>::new();

    let mut items_sold = Decimal::ZERO;

    for row in product_rows {
        let quantity = Decimal::from(row.quantity);
        let revenue = parse_money(&row.price)? * quantity;

        let name = if row.variant.trim().is_empty() {
            row.item_name
        } else {
            format!("{} {}", row.item_name, row.variant)
        };

        let entry = products
            .entry(name)
            .or_insert((Decimal::ZERO, Decimal::ZERO));

        entry.0 += quantity;
        entry.1 += revenue;

        items_sold += quantity;
    }

    let mut top_products: Vec<TopProduct> = products
        .into_iter()
        .map(|(product, (quantity, revenue))| TopProduct {
            product,
            quantity,
            revenue,
        })
        .collect();

    top_products.sort_by(|a, b| {
        b.quantity.cmp(&a.quantity)
            .then_with(|| b.revenue.cmp(&a.revenue))
    });

    top_products.truncate(10);

    // Expenses
    let expense_rows = sqlx::query_as::<_, ExpenseRow>(
        r#"
        SELECT price
        FROM Expens
        WHERE exp_date >= ? AND exp_date < ?
        "#
    )
    .bind(&start_text)
    .bind(&end_text)
    .fetch_all(pool)
    .await
    .map_err(database_error)?;

    let mut expenses_total = Decimal::ZERO;

    for expense in expense_rows {
        expenses_total += parse_money(&expense.price)?;
    }

    // Chart buckets
    let buckets = match range {
        "daily" => {
            (0..24).map(|hour| {
                SalesBucket {
                    label: hour.to_string(),
                    full_label: format!("{:02}:00", hour),
                    total: hourly.get(&hour)
                        .copied()
                        .unwrap_or(Decimal::ZERO),
                }
            }).collect()
        }

        "yearly" => {
            let names = [
                "January", "February", "March",
                "April", "May", "June",
                "July", "August", "September",
                "October", "November", "December",
            ];

            (1..=12).map(|month| {
                let name = names[(month - 1) as usize];

                SalesBucket {
                    label: name[..3].to_string(),
                    full_label: format!("{} {}", name, start.year()),
                    total: monthly.get(&month)
                        .copied()
                        .unwrap_or(Decimal::ZERO),
                }
            }).collect()
        }

        _ => {
            let mut result = Vec::new();
            let mut day = start;

            while day < end {
                result.push(SalesBucket {
                    label: if range == "weekly" {
                        day.format("%a").to_string()
                    } else {
                        day.day().to_string()
                    },

                    full_label: day.format("%a, %d %b %Y").to_string(),
                    total: daily.get(&day).copied().unwrap_or(Decimal::ZERO),
                });

                let Some(next) = day.checked_add_days(Days::new(1)) else { break; };
                day = next;
            }

            result
        }
    };

    let order_count = orders.len() as i64;

    let average_order = if order_count == 0 {
        Decimal::ZERO
    } else {
        (total_sales / Decimal::from(order_count)).round_dp(2)
    };

    Ok(SalesSummary {
        range_start: start_text,
        range_end: (end - Days::new(1))
            .format("%Y-%m-%d")
            .to_string(),

        order_count,
        total_sales,
        items_sold,
        average_order,
        discount_total,

        cash_total,
        card_total,
        qr_total,

        buckets,
        top_products,

        expenses_total,

        // This is a reporting estimate, not a cash drawer reconciliation.
        cash_in_hand: cash_total - expenses_total,
    })
}

#[tauri::command]
pub async fn get_sales_summary(pool: State<'_, SqlitePool>, session: State<'_, Session>, range: String, date: NaiveDate) -> Result<SalesSummary, AppErrors> {

    require_admin(&session)?;

    fetch_summary(pool.inner(), &range, date).await
}
