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

/// Popup "Thêm nhanh": cửa sổ nhỏ không viền ở góc phải dưới, tự ẩn khi mất focus (phần ẩn do giao diện xử lý).
#[cfg(desktop)]
#[tauri::command]
async fn open_quick(app: AppHandle) -> Result<(), String> {
    use tauri::{PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

    if let Some(w) = app.get_webview_window("quick") {
        w.show().map_err(|e| e.to_string())?;
        w.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }
    let (w, h) = (380.0, 60.0);
    let win = WebviewWindowBuilder::new(&app, "quick", WebviewUrl::App("index.html?quick=1".into()))
        .title("Mtask - Thêm nhanh")
        .inner_size(w, h)
        .resizable(false)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .build()
        .map_err(|e| e.to_string())?;

    if let Ok(Some(mon)) = win.primary_monitor() {
        let sf = mon.scale_factor();
        let pos = mon.position();
        let size = mon.size();
        let x = pos.x + size.width as i32 - ((w + 16.0) * sf) as i32;
        let y = pos.y + size.height as i32 - ((h + 72.0) * sf) as i32; // chừa chỗ cho thanh taskbar
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }
    let _ = win.set_focus();
    Ok(())
}

/// Đổi chiều cao popup Thêm nhanh nhưng giữ nguyên mép dưới (popup nằm sát đáy màn hình nên danh sách group mở lên phía trên).
#[cfg(desktop)]
#[tauri::command]
async fn quick_resize(app: AppHandle, height: f64) -> Result<(), String> {
    use tauri::{PhysicalPosition, PhysicalSize};
    let Some(w) = app.get_webview_window("quick") else { return Ok(()) };
    let sf = w.scale_factor().map_err(|e| e.to_string())?;
    let size = w.outer_size().map_err(|e| e.to_string())?;
    let pos = w.outer_position().map_err(|e| e.to_string())?;
    let new_h = (height * sf).round() as u32;
    if new_h == size.height { return Ok(()); }
    let bottom = pos.y + size.height as i32;
    w.set_size(PhysicalSize::new(size.width, new_h)).map_err(|e| e.to_string())?;
    w.set_position(PhysicalPosition::new(pos.x, bottom - new_h as i32)).map_err(|e| e.to_string())?;
    Ok(())
}

/// Chấm đỏ báo "có việc tới giờ chưa tick": đổi icon khay + (Windows) icon phủ trên nút taskbar.
#[cfg(desktop)]
#[tauri::command]
fn set_badge(app: AppHandle, on: bool) -> Result<(), String> {
    use tauri::image::Image;

    if let Some(tray) = app.tray_by_id("main") {
        let bytes: &[u8] = if on {
            include_bytes!("../icons/tray-badge.png")
        } else {
            include_bytes!("../icons/tray.png")
        };
        let img = Image::from_bytes(bytes).map_err(|e| e.to_string())?;
        tray.set_icon(Some(img)).map_err(|e| e.to_string())?;
    }
    #[cfg(windows)]
    {
        if let Some(w) = app.get_webview_window("main") {
            let overlay = if on {
                Some(Image::from_bytes(include_bytes!("../icons/overlay-dot.png")).map_err(|e| e.to_string())?)
            } else {
                None
            };
            w.set_overlay_icon(overlay).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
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
    let mut builder = tauri::Builder::default().plugin(tauri_plugin_notification::init());

    #[cfg(desktop)]
    {
        builder = builder.invoke_handler(tauri::generate_handler![load_data, save_data, open_quick, quick_resize, set_badge]);
    }
    #[cfg(not(desktop))]
    {
        builder = builder.invoke_handler(tauri::generate_handler![load_data, save_data]);
    }

    #[cfg(desktop)]
    {
        use tauri_plugin_window_state::{AppHandleExt, StateFlags};
        use tauri::{
            menu::{Menu, MenuItem},
            tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
            WindowEvent,
        };

        builder = builder
            // Mở lần hai thì đưa cửa sổ đang chạy lên thay vì mở bản thứ hai.
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
            .plugin(tauri_plugin_window_state::Builder::default().with_denylist(&["quick"]).build())
            .plugin(tauri_plugin_global_shortcut::Builder::new().build())
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                None,
            ))
            // Bấm đóng = ẩn xuống khay (thoát hẳn bằng menu khay).
            .on_window_event(|window, event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    if window.label() == "main" {
                        api.prevent_close();
                        // Ẩn xuống khay không phải là thoát nên plugin sẽ không tự lưu: lưu thủ công.
                        let _ = window.app_handle().save_window_state(StateFlags::all());
                        let _ = window.hide();
                    }
                }
            })
            .setup(|app| {
                let quick = MenuItem::with_id(app, "quick-add", "Thêm nhanh", true, None::<&str>)?;
                let show = MenuItem::with_id(app, "show", "Mở Mtask", true, None::<&str>)?;
                let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&quick, &show, &quit])?;

                TrayIconBuilder::with_id("main")
                    .icon(app.default_window_icon().unwrap().clone())
                    .tooltip("Mtask")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => {
                            let _ = app.save_window_state(StateFlags::all());
                            app.exit(0)
                        }
                        "show" => show_main(app),
                        "quick-add" => {
                            let app = app.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = open_quick(app).await;
                            });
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
        .expect("không chạy được Mtask");
}
