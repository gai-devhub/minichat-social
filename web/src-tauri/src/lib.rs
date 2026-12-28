use std::path::PathBuf;
use tauri::Manager;

fn resolve_icon_path(app: &tauri::AppHandle, icon_id: &str) -> Option<PathBuf> {
    let safe_id: String = icon_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .collect();
    if safe_id.is_empty() {
        return None;
    }
    let filename = format!("{safe_id}.png");

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("icons").join(&filename));
        candidates.push(res_dir.join("images").join("icons").join(&filename));
        candidates.push(res_dir.join(&filename));
    }
    // Dev mode fallbacks relative to web/src-tauri (prefer macOS HIG squircle dock icons)
    candidates.push(PathBuf::from("icons/dock").join(&filename));
    candidates.push(PathBuf::from("../public/images/icons").join(&filename));
    candidates.push(PathBuf::from("../dist/images/icons").join(&filename));

    candidates.into_iter().find(|p| p.exists())
}

#[cfg(target_os = "macos")]
fn apply_macos_dock_icon(png_bytes: &[u8]) -> bool {
    use objc2::AnyThread;
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::{MainThreadMarker, NSData};

    let Some(mtm) = MainThreadMarker::new() else {
        return false;
    };
    let data = NSData::with_bytes(png_bytes);
    let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) else {
        return false;
    };
    let ns_app = NSApplication::sharedApplication(mtm);
    unsafe {
        ns_app.setApplicationIconImage(Some(&image));
    }
    true
}

#[cfg(target_os = "macos")]
fn reset_macos_dock_icon() -> bool {
    use objc2_app_kit::NSApplication;
    use objc2_foundation::MainThreadMarker;

    let Some(mtm) = MainThreadMarker::new() else {
        return false;
    };
    let ns_app = NSApplication::sharedApplication(mtm);
    unsafe {
        ns_app.setApplicationIconImage(None);
    }
    true
}

#[tauri::command]
fn set_app_icon(app: tauri::AppHandle, icon_id: String) -> bool {
    #[cfg(target_os = "macos")]
    if icon_id == "classic" || icon_id == "default" {
        let app_clone = app.clone();
        let _ = app_clone.run_on_main_thread(move || {
            let _ = reset_macos_dock_icon();
        });
        return true;
    }

    let Some(path) = resolve_icon_path(&app, &icon_id) else {
        return false;
    };
    let Ok(bytes) = std::fs::read(&path) else {
        return false;
    };

    #[cfg(target_os = "macos")]
    {
        let app_clone = app.clone();
        let bytes_clone = bytes.clone();
        let _ = app_clone.run_on_main_thread(move || {
            let _ = apply_macos_dock_icon(&bytes_clone);
        });
        return true;
    }

    #[cfg(not(target_os = "macos"))]
    {
        if let Ok(img) = tauri::image::Image::from_bytes(&bytes) {
            for (_, win) in app.webview_windows() {
                let _ = win.set_icon(img.clone());
            }
            return true;
        }
        false
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![set_app_icon])
        .run(tauri::generate_context!())
        .expect("error while running MiniChat desktop");
}
