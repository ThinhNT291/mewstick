use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager};

/// File dữ liệu nằm trong thư mục dữ liệu riêng của app
/// (Windows: %AppData%\io.github.thinhnt291.mewstick\tasks.json, Android: bộ nhớ riêng của app).
fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("tasks.json"))
}

#[tauri::command]
fn load_data(app: AppHandle) -> Result<Option<String>, String> {
    let path = data_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path).map(Some).map_err(|e| e.to_string())
}

/// Ghi qua file tạm rồi đổi tên để mất điện/crash giữa chừng không làm hỏng file cũ.
#[tauri::command]
fn save_data(app: AppHandle, json: String) -> Result<(), String> {
    let path = data_file(&app)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[cfg(desktop)]
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![load_data, save_data]);

    #[cfg(desktop)]
    {
        use tauri::{
            menu::{Menu, MenuItem},
            tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
            Emitter, WindowEvent,
        };

        builder = builder
            // Mở lần hai thì đưa cửa sổ đang chạy lên thay vì mở bản thứ hai.
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
            .plugin(tauri_plugin_window_state::Builder::default().build())
            .plugin(tauri_plugin_global_shortcut::Builder::new().build())
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ))
            // Bấm đóng = ẩn xuống khay (thoát hẳn bằng menu khay).
            .on_window_event(|window, event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            })
            .setup(|app| {
                let quick = MenuItem::with_id(app, "quick-add", "Thêm nhanh", true, None::<&str>)?;
                let show = MenuItem::with_id(app, "show", "Mở Mewstick", true, None::<&str>)?;
                let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&quick, &show, &quit])?;

                TrayIconBuilder::new()
                    .icon(app.default_window_icon().unwrap().clone())
                    .tooltip("Mewstick")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => app.exit(0),
                        "show" => show_main(app),
                        "quick-add" => {
                            show_main(app);
                            let _ = app.emit("tray", "quick-add");
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            show_main(tray.app_handle());
                        }
                    })
                    .build(app)?;
                Ok(())
            });
    }

    builder
        .run(tauri::generate_context!())
        .expect("không chạy được Mewstick");
}
