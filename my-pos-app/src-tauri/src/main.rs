#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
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
fn register_is_demo(state: State<'_, DesktopRegister>) -> bool {
    state.demo
}

#[tauri::command]
fn register_path(state: State<'_, DesktopRegister>) -> String {
    state.path.display().to_string()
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
            register_is_demo,
            register_path
        ])
        .run(tauri::generate_context!())
        .expect("could not start Golden Dragon POS");
}
