#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

use golden_dragon_core::{Action, Error, Mutation, Order, Register, RegisterView, Result};
use tauri::{Manager, State, async_runtime};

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
            save_backup,
            backup_before_update,
            register_is_demo,
            register_path,
            app_version
        ])
        .run(tauri::generate_context!())
        .expect("could not start Golden Dragon POS");
}
