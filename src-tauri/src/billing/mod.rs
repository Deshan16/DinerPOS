//! Billing: menu lookup and order checkout.
//!
//! * [`items`]    - Tauri command that reads the menu.
//! * [`checkout`] - Tauri command that saves a new order.
//! * `orders`     - database logic for saving an order (no Tauri types, easy to test).
//! * `pricing`    - pure price calculations (no database, no Tauri).

pub mod checkout;
pub mod items;
mod orders;
mod pricing;