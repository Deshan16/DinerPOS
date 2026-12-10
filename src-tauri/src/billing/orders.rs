//! Saving a new order to the database.
//!
//! This file has no Tauri types on purpose: the `checkout` command checks the login
//! and calls [`place_order`], and everything else lives here.

use std::str::FromStr;

use rust_decimal::Decimal;
use sqlx::sqlite::SqlitePool;

use super::pricing::{self, DiscountKind, PricedLine};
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

/// How the customer paid. Stored in `Orders.payment_method`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PaymentMethod {
    Cash,
    Card,
    Qr,
}

impl PaymentMethod {
    fn as_str(self) -> &'static str {
        match self {
            PaymentMethod::Cash => "cash",
            PaymentMethod::Card => "card",
            PaymentMethod::Qr => "qr",
        }
    }
}

/// A discount as typed by the cashier: a kind and a value. The backend turns it into
/// an amount itself, so the saved discount can never disagree with the saved prices.
#[derive(serde::Deserialize)]
pub struct DiscountInput {
    pub kind: DiscountKind,
    pub value: Decimal,
}

/// Everything the frontend sends when the cashier completes an order.
#[derive(serde::Deserialize)]
pub struct CheckoutRequest {
    pub lines: Vec<CheckoutLine>,
    pub payment_method: PaymentMethod,
    #[serde(default)]
    pub discount: Option<DiscountInput>,
}

/// What the frontend gets back after the order is saved.
///
/// `total` is the subtotal before discount (this is what `Orders.total` holds),
/// and `payable = total - discount` is what the customer pays.
#[derive(Debug, serde::Serialize)]
pub struct OrderReceipt {
    pub order_id: i64,
    pub date: String,
    pub time: String,
    pub total: Decimal,
    pub discount: Decimal,
    pub payable: Decimal,
    pub payment_method: String,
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

/// Money is stored as text without trailing zeros (`"2550"`, `"2.5"`), like `Item_Variant.price`.
fn money_text(amount: Decimal) -> String {
    amount.normalize().to_string()
}

/// Saves one order and its lines in a single transaction.
///
/// 1. Validates the lines.
/// 2. Reads the current price of every variant from `Item_Variant`.
/// 3. Calculates the total, then the discount and the payable amount.
/// 4. Inserts the `Orders` row and one `Order_Details` row per line.
///
/// If anything fails the transaction is rolled back, so an order is never half saved.
///
/// # Errors
///
/// * [`AppErrors::EmptyOrder`] / [`AppErrors::InvalidQuantity`] - bad input.
/// * [`AppErrors::InvalidDiscount`] - negative, or bigger than the order total.
/// * [`AppErrors::ItemNotFound`] - a `variant_id` does not exist.
/// * [`AppErrors::FailedToParseToDecimal`] - a stored price is not a valid number.
/// * [`AppErrors::FailedToGetDataFromDatabase`] / [`AppErrors::FailedToUpdateDatabase`] - SQL failure.
pub async fn place_order(pool: &SqlitePool, request: &CheckoutRequest) -> Result<OrderReceipt, AppErrors> {
    validate_lines(&request.lines)?;
    if request.discount.is_some() && request.payment_method != PaymentMethod::Cash {
        return Err(AppErrors::InvalidDiscount);
    }

    let mut tx = pool.begin().await
        .map_err(|e| AppErrors::FailedToGetDataFromDatabase(e.to_string()))?;

    let mut priced = Vec::with_capacity(request.lines.len());
    for line in &request.lines {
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
    let discount = match &request.discount {
        Some(input) => pricing::discount_amount(total, input.kind, input.value).ok_or(AppErrors::InvalidDiscount)?,
        None => Decimal::ZERO,
    };
    let payable = total - discount;

    let now = chrono::Local::now();
    let date = now.format("%Y-%m-%d").to_string();
    let time = now.format("%H:%M:%S").to_string();

    let order_id = sqlx::query("INSERT INTO Orders (date, time, total, discount, payment_method) VALUES (?, ?, ?, ?, ?);")
        .bind(&date)
        .bind(&time)
        .bind(money_text(total))
        .bind(money_text(discount))
        .bind(request.payment_method.as_str())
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

    Ok(OrderReceipt {
        order_id,
        date,
        time,
        total,
        discount,
        payable,
        payment_method: request.payment_method.as_str().to_string(),
    })
}