use std::path::PathBuf;

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use tauri::Manager;

mod billing;
mod error;
mod session;
mod auth;
mod add_user;
mod expense;
mod sales;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let db_path = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/database/POS.db"));
            println!("DB Connection {}", db_path.display());
            
            let options = SqliteConnectOptions::new()
                .filename(&db_path)
                .create_if_missing(false)
                .busy_timeout(std::time::Duration::from_secs(5))
                .foreign_keys(true);
            
            let pool = tauri::async_runtime::block_on(async {
                let pool = SqlitePoolOptions::new()
                    .max_connections(5)
                    .acquire_timeout(std::time::Duration::from_secs(10))
                    .connect_with(options)
                    .await?;
                // Applies any migration in `migrations/` that this database has not run yet.
                // sqlx::migrate!("./migrations").run(&pool).await?;
                Ok::<_, Box<dyn std::error::Error>>(pool)
            })?;
            
            app.manage(session::Session(std::sync::Mutex::new(None)));
            app.manage(pool);
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            billing::items::get_items,
            billing::checkout::checkout,
            add_user::add_user,
            add_user::get_all_users,
            auth::login,
            auth::logout,
            session::get_current_user,
            expense::add_expense,
            expense::list_expenses,
            expense::delete_expense,
            sales::get_sales_summary,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}