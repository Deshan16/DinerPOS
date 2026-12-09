//! The `checkout` Tauri command. Kept thin: check the login, then hand over to `orders`.

use sqlx::sqlite::SqlitePool;
use tauri::State;

use super::orders::{CheckoutLine, OrderReceipt, place_order};
use crate::{error::AppErrors, session::{Session, require_login}};

/// Saves the current order and returns a receipt.
///
/// Requires a logged-in user. The frontend sends only `variant_id` and `quantity`
/// per line; prices and the total are calculated here from the database.
///
/// # Errors
///
/// * [`AppErrors::NotLoggedIn`] if nobody is logged in.
/// * Any error from [`place_order`].
#[tauri::command]
pub async fn checkout(db: State<'_, SqlitePool>, session: State<'_, Session>, lines: Vec<CheckoutLine>) -> Result<OrderReceipt, AppErrors> {
    require_login(&session)?;
    place_order(db.inner(), &lines).await
}