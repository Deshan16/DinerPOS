//! Saving a new order to the database.
//!
//! This file has no Tauri types on purpose: the `checkout` command checks the login
//! and calls [`place_order`], and everything else lives here.

use std::str::FromStr;

use rust_decimal::Decimal;
use sqlx::sqlite::SqlitePool;

use super::pricing::{self, PricedLine};
use crate::error::AppErrors;

/// Largest quantity allowed for one order line (guards against typos like 10000).
pub const MAX_LINE_QUANTITY: u32 = 999;

/// One line sent by the frontend. Only ids and quantities are accepted:
/// prices are always read from the database, never trusted from the UI.
#[derive(serde::Deserialize)]
pub struct CheckoutLine {
    pub variant_id: i64,
    pub quantity: u32,
}

/// What the frontend gets back after the order is saved.
#[derive(Debug, serde::Serialize)]
pub struct OrderReceipt {
    pub order_id: i64,
    pub date: String,
    pub time: String,
    pub total: Decimal,
}

/// Rejects empty orders and quantities outside `1..=MAX_LINE_QUANTITY`.
fn validate_lines(lines: &[CheckoutLine]) -> Result<(), AppErrors> {
    if lines.is_empty() {
        return Err(AppErrors::EmptyOrder);
    }
    if lines.iter().any(|l| l.quantity == 0 || l.quantity > MAX_LINE_QUANTITY) {
        return Err(AppErrors::InvalidQuantity);
    }
    Ok(())
}

/// Saves one order and its lines in a single transaction.
///
/// 1. Validates the lines.
/// 2. Reads the current price of every variant from `Item_Variant`.
/// 3. Calculates the total from those prices.
/// 4. Inserts the `Orders` row and one `Order_Details` row per line.
///
/// If anything fails the transaction is rolled back, so an order is never half saved.
///
/// # Errors
///
/// * [`AppErrors::EmptyOrder`] / [`AppErrors::InvalidQuantity`] - bad input.
/// * [`AppErrors::ItemNotFound`] - a `variant_id` does not exist.
/// * [`AppErrors::FailedToParseToDecimal`] - a stored price is not a valid number.
/// * [`AppErrors::FailedToGetDataFromDatabase`] / [`AppErrors::FailedToUpdateDatabase`] - SQL failure.
pub async fn place_order(pool: &SqlitePool, lines: &[CheckoutLine]) -> Result<OrderReceipt, AppErrors> {
    validate_lines(lines)?;

    let mut tx = pool.begin().await
        .map_err(|e| AppErrors::FailedToGetDataFromDatabase(e.to_string()))?;

    let mut priced = Vec::with_capacity(lines.len());
    for line in lines {
        let price: Option<String> = sqlx::query_scalar("SELECT price FROM Item_Variant WHERE variant_id = ?;")
            .bind(line.variant_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|e| AppErrors::FailedToGetDataFromDatabase(e.to_string()))?;

        let price = price.ok_or(AppErrors::ItemNotFound)?;
        let unit_price = Decimal::from_str(&price).map_err(|_| AppErrors::FailedToParseToDecimal)?;

        priced.push(PricedLine { variant_id: line.variant_id, quantity: line.quantity, unit_price });
    }

    let total = pricing::order_total(&priced);
    let now = chrono::Local::now();
    let date = now.format("%Y-%m-%d").to_string();
    let time = now.format("%H:%M:%S").to_string();

    let order_id = sqlx::query("INSERT INTO Orders (date, time, total, discount) VALUES (?, ?, ?, ?);")
        .bind(&date)
        .bind(&time)
        .bind(total.to_string())
        .bind("0")
        .execute(&mut *tx)
        .await
        .map_err(|e| AppErrors::FailedToUpdateDatabase(e.to_string()))?
        .last_insert_rowid();

    for line in &priced {
        sqlx::query("INSERT INTO Order_Details (order_id, variant_id, quantity) VALUES (?, ?, ?);")
            .bind(order_id)
            .bind(line.variant_id)
            .bind(i64::from(line.quantity))
            .execute(&mut *tx)
            .await
            .map_err(|e| AppErrors::FailedToUpdateDatabase(e.to_string()))?;
    }

    tx.commit().await
        .map_err(|e| AppErrors::FailedToUpdateDatabase(e.to_string()))?;

    Ok(OrderReceipt { order_id, date, time, total })
}