// UI commands about mods, modpacks, worlds and catalogs: install, update, delete.
// Network goes through engine (Modrinth and CurseForge). Disk: only the profile folder and the launcher data folder.
use crate::engine;

#[tauri::command]
pub async fn catalog_icon(url: String) -> Option<String> {
    engine::load_catalog_icon(&url).await
}

/// `allow_mismatch` is set only after the user confirmed installing content that
/// targets other game versions.
#[tauri::command]
pub async fn install_content(
    app: tauri::AppHandle,
    project: String,
    game_version: String,
    profile: String,
    kind: String,
    allow_mismatch: Option<bool>,
) -> Result<engine::ContentInstall, String> {
    engine::refuse_author_locked(&profile, &kind)?;
    engine::install_content(
        app,
        project,
        game_version,
        profile,
        kind,
        allow_mismatch.unwrap_or(false),
    )
    .await
}

#[tauri::command(async)]
pub fn list_content(profile: String, kind: String) -> Vec<engine::ModFile> {
    engine::list_content(&profile, &kind)
}

#[tauri::command(async)]
pub fn enabled_mod_count(profile: String) -> usize {
    engine::enabled_mod_count(&profile)
}

#[tauri::command]
pub async fn check_build(profile: String, repair: bool) -> Result<engine::BuildCheck, String> {
    engine::check_build(&profile, repair).await
}

#[tauri::command]
pub async fn scan_content(profile: String, kind: String) -> Result<engine::ScanResult, String> {
    engine::scan_content(profile, kind).await
}

#[tauri::command(async)]
pub fn toggle_content(
    profile: String,
    kind: String,
    name: String,
    enable: bool,
) -> Result<(), String> {
    engine::toggle_content(&profile, &kind, &name, enable)
}

#[tauri::command(async)]
pub fn delete_content(profile: String, kind: String, name: String) -> Result<(), String> {
    engine::delete_content_user(&profile, &kind, &name)
}

/// Installs live in the engine and survive a webview reload; the frontend polls
/// this to restore progress rows.
#[tauri::command]
pub fn active_installs() -> Vec<engine::JobInfo> {
    engine::active_jobs()
}

#[tauri::command]
pub fn cancel_install(key: String) -> bool {
    engine::cancel_job(&key)
}

#[tauri::command]
pub fn pause_install(key: String, paused: bool) -> bool {
    engine::pause_job(&key, paused)
}

#[tauri::command]
pub async fn list_versions_typed() -> Result<Vec<engine::McVersion>, String> {
    engine::list_versions_typed().await
}

#[tauri::command]
pub async fn list_loader_versions(
    loader: String,
    mc_version: String,
) -> Result<Vec<engine::LoaderBuild>, String> {
    engine::list_loader_versions(&loader, &mc_version).await
}

#[tauri::command]
pub async fn check_updates(
    profile: String,
    kind: String,
) -> Result<Vec<engine::UpdateInfo>, String> {
    engine::check_updates(profile, kind).await
}

#[tauri::command]
pub async fn update_content(profile: String, kind: String, name: String) -> Result<String, String> {
    engine::snapshot_before_mod_update(&profile, &kind).await?;
    engine::update_content(profile, kind, name).await
}

#[tauri::command]
pub async fn content_versions(
    profile: String,
    kind: String,
    name: String,
) -> Result<Vec<engine::VersionChoice>, String> {
    engine::content_versions(profile, kind, name).await
}

#[tauri::command]
pub async fn set_content_version(
    profile: String,
    kind: String,
    name: String,
    version_id: String,
) -> Result<String, String> {
    engine::snapshot_before_mod_update(&profile, &kind).await?;
    engine::set_content_version(profile, kind, name, version_id).await
}

#[tauri::command]
pub async fn update_all(profile: String, kind: String) -> Result<u32, String> {
    engine::snapshot_before_mod_update(&profile, &kind).await?;
    engine::update_all(profile, kind).await
}

#[tauri::command]
pub async fn add_local_file(profile: String, kind: String, path: String) -> Result<String, String> {
    engine::refuse_author_locked(&profile, &kind)?;
    engine::add_local_file(profile, kind, path).await
}

#[tauri::command]
pub async fn pick_content_files(kind: String) -> Result<Vec<String>, String> {
    engine::pick_content_files(kind).await
}

#[tauri::command]
pub async fn install_version(
    app: tauri::AppHandle,
    project: String,
    version_id: String,
    profile: String,
    kind: String,
    allow_mismatch: Option<bool>,
) -> Result<engine::ContentInstall, String> {
    engine::refuse_author_locked(&profile, &kind)?;
    engine::install_version(
        app,
        project,
        version_id,
        profile,
        kind,
        allow_mismatch.unwrap_or(false),
    )
    .await
}

#[tauri::command]
pub async fn cf_catalog(
    query: String,
    kind: String,
    game_version: String,
    loader: String,
    offset: u32,
    sort: String,
    reserve: Option<bool>,
) -> Result<(Vec<engine::CfHit>, u64), String> {
    let order = match sort.as_str() {
        "downloads" => 6,
        "updated" => 3,
        "newest" => 11,
        _ if query.is_empty() => 2,
        _ => 1,
    };
    if reserve == Some(true) && kind == "modpack" {
        return Ok(engine::reserve_modpacks(query, offset, order));
    }
    engine::cf_search(query, kind, game_version, loader, offset, 20, order).await
}

#[tauri::command]
pub async fn cf_versions(
    mod_id: u32,
    game_version: String,
) -> Result<Vec<engine::CfFileInfo>, String> {
    engine::cf_files(mod_id, game_version).await
}

#[tauri::command]
pub async fn cf_add(
    app: tauri::AppHandle,
    mod_id: u32,
    file_id: u64,
    profile: String,
    kind: String,
    allow_mismatch: bool,
) -> Result<engine::ContentInstall, String> {
    if !matches!(
        kind.as_str(),
        "mod" | "resourcepack" | "shader" | "datapack"
    ) {
        return Err("Invalid content kind".into());
    }
    engine::refuse_author_locked(&profile, &kind)?;
    engine::cf_install(
        app,
        engine::CfInstallReq {
            mod_id,
            file_id: Some(file_id),
            profile,
            kind,
            allow_mismatch,
            game_version: String::new(),
        },
    )
    .await
}

#[tauri::command]
pub async fn cf_add_pack(
    app: tauri::AppHandle,
    mod_id: u32,
    file_id: u64,
) -> Result<engine::Profile, String> {
    engine::cf_install_modpack(app, mod_id, Some(file_id)).await
}
