#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{menu::{Menu, MenuItem}, tray::TrayIconBuilder, Manager};

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Yıkım", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Çık / Exit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            if let Some(icon) = app.default_window_icon() {
                TrayIconBuilder::new().icon(icon.clone()).tooltip("Yıkım").menu(&menu)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        },
                        "quit" => app.exit(0),
                        _ => (),
                    }).build(app)?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Yıkım could not initialize");
}
