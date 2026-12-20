#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use golden_dragon_core::{
    Action, CustomerRecord, Error, Mutation, Order, OrderId, Register, RegisterView, Result,
    SalesReport,
};
use tauri::{Manager, State, async_runtime};

mod printer;

struct DesktopRegister {
    register: Arc<Mutex<Option<Register>>>,
    demo: bool,
    path: PathBuf,
}

impl DesktopRegister {
    async fn run<T: Send + 'static>(
        &self,
        operation: impl FnOnce(&mut Register) -> Result<T> + Send + 'static,
    ) -> std::result::Result<T, String> {
        let register = Arc::clone(&self.register);
        let path = self.path.clone();
        let demo = self.demo;
        async_runtime::spawn_blocking(move || {
            let mut slot = register
                .lock()
                .map_err(|_| "Restart the register to continue.".to_string())?;
            if slot.is_none() {
                let parent = path
                    .parent()
                    .ok_or_else(|| "The register data folder is missing.".to_string())?;
                std::fs::create_dir_all(parent)
                    .map_err(|error| report_error(Error::File(error)))?;
                *slot = Some(Register::open(path, demo).map_err(report_error)?);
            }
            operation(slot.as_mut().expect("register was opened")).map_err(report_error)
        })
        .await
        .map_err(|_| {
            "The register operation was interrupted. Check the order before retrying.".to_string()
        })?
    }
}

fn report_error(error: Error) -> String {
    if !matches!(error, Error::Rule(_)) {
        eprintln!("{error:?}");
    }
    error.to_string()
}

#[tauri::command]
async fn register_view(
    state: State<'_, DesktopRegister>,
) -> std::result::Result<RegisterView, String> {
    state.run(|register| register.view()).await
}

#[tauri::command]
async fn register_apply(
    state: State<'_, DesktopRegister>,
    action: Action,
) -> std::result::Result<Mutation, String> {
    state.run(move |register| register.apply(action)).await
}

#[tauri::command]
async fn order_history(
    state: State<'_, DesktopRegister>,
    before: Option<i64>,
) -> std::result::Result<Vec<Order>, String> {
    state.run(move |register| register.history(before)).await
}

#[tauri::command]
async fn lookup_customers(
    state: State<'_, DesktopRegister>,
    query: String,
) -> std::result::Result<Vec<CustomerRecord>, String> {
    state
        .run(move |register| register.lookup_customers(&query))
        .await
}

#[tauri::command]
async fn orders_in_range(
    state: State<'_, DesktopRegister>,
    start: String,
    end: String,
) -> std::result::Result<Vec<Order>, String> {
    state
        .run(move |register| register.orders_in_range_rfc3339(&start, &end))
        .await
}

#[tauri::command]
async fn sales_report(
    state: State<'_, DesktopRegister>,
    start: String,
    end: String,
) -> std::result::Result<SalesReport, String> {
    state
        .run(move |register| register.sales_report_rfc3339(&start, &end))
        .await
}

#[tauri::command]
fn open_map(address: String) -> std::result::Result<(), String> {
    let trimmed = address.trim();
    if trimmed.is_empty() {
        return Err("Enter a street address first.".to_string());
    }
    let mut encoded = String::new();
    for byte in trimmed.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(byte as char);
        } else if byte == b' ' {
            encoded.push('+');
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    let url = format!("https://www.google.com/maps/search/?api=1&query={encoded}");
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(&url).status();
    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("cmd")
        .args(["/C", "start", "", &url])
        .status();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = std::process::Command::new("xdg-open").arg(&url).status();
    status
        .map_err(|_| "Could not open the map application.".to_string())?
        .success()
        .then_some(())
        .ok_or_else(|| "Could not open the map application.".to_string())
}

#[tauri::command]
async fn save_backup(
    state: State<'_, DesktopRegister>,
    path: PathBuf,
) -> std::result::Result<(), String> {
    state.run(move |register| register.backup(&path)).await
}

#[tauri::command]
async fn backup_before_update(
    state: State<'_, DesktopRegister>,
) -> std::result::Result<String, String> {
    let backup_dir = state
        .path
        .parent()
        .ok_or_else(|| "The register data folder is missing.".to_string())?
        .join("backups");
    let stem = if state.demo { "demo" } else { "register" };
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    std::fs::create_dir_all(&backup_dir).map_err(|error| report_error(Error::File(error)))?;
    let mut candidate = backup_dir.join(format!("{stem}-pre-update-{stamp}.sqlite3"));
    let mut suffix = 1u32;
    while candidate.exists() {
        candidate = backup_dir.join(format!("{stem}-pre-update-{stamp}-{suffix}.sqlite3"));
        suffix += 1;
    }
    let display = candidate.display().to_string();
    state
        .run(move |register| register.backup(&candidate))
        .await?;
    Ok(display)
}

#[tauri::command]
fn register_is_demo(state: State<'_, DesktopRegister>) -> bool {
    state.demo
}

#[tauri::command]
fn register_path(state: State<'_, DesktopRegister>) -> String {
    state.path.display().to_string()
}

#[tauri::command]
fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
async fn open_cash_drawer(state: State<'_, DesktopRegister>) -> std::result::Result<(), String> {
    let target = state
        .run(|register| Ok(register.view()?.catalog.printers.receipt_printer))
        .await?;
    if target.trim().is_empty() {
        return Err("Configure a receipt printer in Data Manager first.".to_string());
    }
    let bytes = printer::drawer_kick_bytes();
    async_runtime::spawn_blocking(move || printer::send_raw(&target, &bytes))
        .await
        .map_err(|_| "Could not send cash drawer command.".to_string())?
}

#[tauri::command]
async fn print_escpos_order(
    state: State<'_, DesktopRegister>,
    id: OrderId,
    kind: String,
    delta_only: bool,
    open_drawer: bool,
) -> std::result::Result<bool, String> {
    let demo = state.demo;
    let payload = state
        .run(move |register| {
            let printers = register.view()?.catalog.printers;
            let target = match kind.as_str() {
                "kitchen" => {
                    if printers.kitchen_printer.trim().is_empty() {
                        printers.receipt_printer
                    } else {
                        printers.kitchen_printer
                    }
                }
                _ => printers.receipt_printer,
            };
            if target.trim().is_empty() {
                return Ok(None);
            }
            let Some(order) = register.order(id)? else {
                return Err(Error::Rule("Order was not found.".to_string()));
            };
            let bytes = match kind.as_str() {
                "kitchen" => printer::order_kitchen_bytes(&order, demo, delta_only),
                _ => printer::order_receipt_bytes(&order, demo, open_drawer),
            };
            Ok(Some((target, bytes)))
        })
        .await?;
    let Some((target, bytes)) = payload else {
        return Ok(false);
    };
    async_runtime::spawn_blocking(move || printer::send_raw(&target, &bytes))
        .await
        .map_err(|_| "Could not send print job.".to_string())??;
    Ok(true)
}

#[tauri::command]
async fn print_escpos_report(
    state: State<'_, DesktopRegister>,
    start: String,
    end: String,
    label: String,
) -> std::result::Result<bool, String> {
    let demo = state.demo;
    let payload = state
        .run(move |register| {
            let target = register.view()?.catalog.printers.receipt_printer;
            if target.trim().is_empty() {
                return Ok(None);
            }
            let report = register.sales_report_rfc3339(&start, &end)?;
            let bytes = printer::sales_report_bytes(&report, &label, demo);
            Ok(Some((target, bytes)))
        })
        .await?;
    let Some((target, bytes)) = payload else {
        return Ok(false);
    };
    async_runtime::spawn_blocking(move || printer::send_raw(&target, &bytes))
        .await
        .map_err(|_| "Could not send report print job.".to_string())??;
    Ok(true)
}

#[tauri::command]
async fn test_printer(target: String) -> std::result::Result<(), String> {
    let bytes = printer::test_slip_bytes(&target);
    async_runtime::spawn_blocking(move || printer::send_raw(&target, &bytes))
        .await
        .map_err(|_| "Could not send test print.".to_string())?
}

#[tauri::command]
async fn list_printers() -> Vec<String> {
    async_runtime::spawn_blocking(printer::list_system_printers)
        .await
        .unwrap_or_default()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let demo = std::env::args_os().any(|arg| arg == "--demo");
            let directory = app.path().app_local_data_dir()?;
            let path = directory.join(if demo {
                "demo.sqlite3"
            } else {
                "register.sqlite3"
            });
            app.manage(DesktopRegister {
                register: Arc::new(Mutex::new(None)),
                demo,
                path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            register_view,
            register_apply,
            order_history,
            lookup_customers,
            orders_in_range,
            sales_report,
            open_map,
            save_backup,
            backup_before_update,
            register_is_demo,
            register_path,
            app_version,
            open_cash_drawer,
            print_escpos_order,
            print_escpos_report,
            test_printer,
            list_printers
        ])
        .run(tauri::generate_context!())
        .expect("could not start Golden Dragon POS");
}
