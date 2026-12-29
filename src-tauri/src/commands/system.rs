// General commands: game folder, music and sounds, autostart, tray, cache, duplicates, fallback update.
// Two things use the network: downloading Minecraft music/sounds and the fallback launcher update. Hardware info is read locally and leaves only through telemetry (see TELEMETRY.md).
use crate::engine;

#[tauri::command]
pub fn game_dir() -> String {
    engine::game_root().to_string_lossy().to_string()
}

/// Runs on the blocking pool: moving tens of gigabytes would otherwise freeze
/// the webview.
#[tauri::command]
pub async fn set_game_dir(
    app: tauri::AppHandle,
    path: String,
    move_data: bool,
) -> Result<String, String> {
    let out = tauri::async_runtime::spawn_blocking(move || engine::set_game_root(path, move_data))
        .await
        .map_err(|e| e.to_string())??;
    // the new game root must join the asset: scope, or its images stop loading
    crate::allow_assets(&app);
    Ok(out)
}

#[tauri::command]
pub async fn pick_game_dir() -> Result<Option<String>, String> {
    let start = engine::game_root();
    let picked = engine::pick_folder(
        engine::dialog()
            .set_directory(&start)
            .set_title(crate::engine::ui("Папка игры")),
    )
    .await;
    let Some(d) = picked else { return Ok(None) };
    let d = engine::game_root_from_pick(d);
    // refused at pick time, so the player sees why right away
    engine::game_root_candidate_ok(&d)?;
    engine::vouch_game_root(&d);
    Ok(Some(d.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn open_game_folder() {
    engine::open_game_folder();
}

#[tauri::command]
// Opens a link in the system browser. The address is checked inside engine::open_external_anyhow (core/external.rs).
pub fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    engine::open_external_anyhow(&app, &url)
}

#[tauri::command]
pub fn app_version() -> String {
    env!("NYX_VERSION").to_string()
}

/// Флаг, с которым система запускает лаунчер при входе пользователя.
pub const AUTOSTART_ARG: &str = "--autostart";

pub fn started_by_os() -> bool {
    // A macOS login item gets no arguments: the launch Apple event says it.
    #[cfg(target_os = "macos")]
    if crate::autostart_mac::launched_as_login_item() {
        return true;
    }
    std::env::args().any(|a| a == AUTOSTART_ARG)
}

/// Включён ли запуск вместе с системой.
#[tauri::command]
// Autostart with the system. It turns on only when the user flips the switch.
pub fn autostart_state(app: tauri::AppHandle) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    if cfg!(debug_assertions) {
        return Ok(false);
    }
    #[cfg(target_os = "macos")]
    if crate::autostart_mac::available() {
        return Ok(crate::autostart_mac::is_enabled());
    }
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

/// Включить или выключить запуск вместе с системой; ответ — что вышло на деле.
#[tauri::command]
pub fn autostart_set(app: tauri::AppHandle, on: bool) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    // Dev and test builds never register a login item: every rebuilt target/debug binary is a new
    // program to macOS, and each one used to pop «millida-launcher can run in the background» on
    // the owner's Mac (24.10.2026).
    if cfg!(debug_assertions) {
        return Ok(false);
    }
    #[cfg(target_os = "macos")]
    if crate::autostart_mac::available() {
        crate::autostart_mac::set_enabled(on)?;
        return Ok(crate::autostart_mac::is_enabled());
    }
    let launch = app.autolaunch();
    let now = launch.is_enabled().unwrap_or(false);
    if on && !now {
        launch.enable().map_err(|e| e.to_string())?;
    } else if !on && now {
        launch.disable().map_err(|e| e.to_string())?;
    }
    launch.is_enabled().map_err(|e| e.to_string())
}

/// How the window got open: `emergency` when a rescue had to turn the GPU off (the page says so in a toast).
#[derive(serde::Serialize)]
pub struct PageMode {
    pub emergency: bool,
}

/// Liveness ping from the webview; without it the self-heal path kicks in.
#[tauri::command]
pub fn frontend_ready(app: tauri::AppHandle) -> PageMode {
    let emergency = crate::webview_health::page_came_up();
    crate::background::replay(&app);
    // Release unused startup allocations once, away from the render thread.
    #[cfg(all(target_os = "linux", target_env = "gnu"))]
    tauri::async_runtime::spawn(async {
        tokio::time::sleep(std::time::Duration::from_secs(4)).await;
        let _ = tauri::async_runtime::spawn_blocking(|| {
            // SAFETY: glibc malloc_trim is thread-safe and takes only a padding size.
            unsafe { libc::malloc_trim(0) };
        })
        .await;
    });
    // The automatic update check starts at six seconds. Give it time to start,
    // then release the hidden page as soon as the updater is idle.
    if started_by_os() && !crate::background::reopened() {
        let h = app.clone();
        tauri::async_runtime::spawn(async move {
            use super::launcher_update::Pending;
            use tauri::Manager;
            tokio::time::sleep(std::time::Duration::from_secs(15)).await;
            while h.state::<Pending>().busy() {
                if crate::tray::main_visible(&h) || crate::exiting() {
                    return;
                }
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
            }
            if crate::tray::available()
                && !crate::tray::main_visible(&h)
                && !crate::background::parked()
            {
                let _ = h.clone().run_on_main_thread(move || {
                    if !crate::tray::main_visible(&h)
                        && !crate::background::parked()
                        && !crate::background::reopened()
                        && !h.state::<Pending>().busy()
                    {
                        crate::background::unload(
                            &h,
                            crate::background::Reason::Autostart,
                            None,
                            None,
                        );
                    }
                });
            }
        });
    }
    PageMode { emergency }
}

#[tauri::command]
pub async fn cache_size() -> Result<u64, String> {
    super::blocking(engine::cache_size).await
}

#[tauri::command]
// Clears the launcher cache (the cache folder inside the launcher data, not the game folder).
pub async fn clear_cache() -> Result<u64, String> {
    super::blocking(engine::clear_cache).await
}
