// UI commands about accounts: Discord status, Microsoft and Ely.by login, skins and capes.
// The webview never receives stored credentials.
use crate::engine;

#[tauri::command]
pub async fn ms_device_start() -> Result<serde_json::Value, String> {
    engine::ms_device_start().await
}

#[tauri::command]
pub async fn ms_device_poll(device_code: String) -> Result<serde_json::Value, String> {
    engine::ms_login_poll(device_code).await
}

/// Binds the finished Microsoft login to the account row the frontend created.
#[tauri::command(async)]
pub fn ms_session_commit(device_code: String, account_id: String) -> Result<(), String> {
    engine::ms_login_commit(&device_code, &account_id)
}

#[tauri::command]
pub async fn ms_session_refresh(account_id: String) -> Result<serde_json::Value, String> {
    engine::ms_session_refresh(&account_id).await
}

#[tauri::command]
pub async fn ms_session_validate(account_id: String) -> Result<serde_json::Value, String> {
    engine::ms_session_validate(&account_id).await
}

#[tauri::command(async)]
pub fn ms_session_forget(account_id: String) -> Result<(), String> {
    engine::ms_forget(&account_id)
}

/// The account list the core keeps (accounts.json); None until the window has handed its list over once.
#[tauri::command(async)]
pub fn accounts_load() -> Option<engine::AccountBook> {
    engine::accounts_book()
}

/// The window's list goes to the core after every change. Rows are cut down to the whitelist there: no token, no face.
#[tauri::command(async)]
pub fn accounts_sync(accounts: Vec<serde_json::Value>, active: String) -> Result<(), String> {
    engine::accounts_replace(accounts, &active).map(|_| ())
}

// The Microsoft token comes from the protected storage and goes only to Microsoft/Mojang requests (profile, cape, skin).
fn licensed_token(account_id: &str) -> Result<String, String> {
    engine::mc_token(account_id).ok_or_else(|| "вход по лицензии Microsoft устарел".to_string())
}

#[tauri::command]
pub async fn ms_profile(account_id: String) -> Result<serde_json::Value, String> {
    engine::ms_profile(licensed_token(&account_id)?).await
}

#[tauri::command]
pub async fn ms_set_cape(account_id: String, cape_id: String) -> Result<serde_json::Value, String> {
    engine::ms_set_cape(licensed_token(&account_id)?, cape_id).await
}

#[tauri::command]
pub async fn ms_upload_skin(
    account_id: String,
    png_base64: String,
    slim: bool,
) -> Result<serde_json::Value, String> {
    engine::ms_upload_skin_png(licensed_token(&account_id)?, png_base64, slim).await
}

#[tauri::command]
pub async fn ms_reset_skin(account_id: String) -> Result<serde_json::Value, String> {
    engine::ms_reset_skin(licensed_token(&account_id)?).await
}

#[derive(serde::Serialize)]
pub struct SessionStatus {
    pub accounts: std::collections::HashMap<String, bool>,
}

/// The only session fact the webview gets: which sessions are stored.
#[tauri::command(async)]
pub fn session_status(account_ids: Vec<String>) -> Result<SessionStatus, String> {
    let (_, accounts) = engine::session_presence(&account_ids)?;
    Ok(SessionStatus { accounts })
}

#[tauri::command(async)]
pub fn set_local_skin(
    skin: Option<String>,
    cape: Option<String>,
    slim: bool,
) -> Result<(), String> {
    engine::set_local_skin(skin, cape, slim)
}

#[tauri::command(async)]
pub fn list_textures(kind: String) -> Result<Vec<engine::TextureEntry>, String> {
    engine::list_textures(&kind)
}

#[tauri::command(async)]
pub fn save_texture(
    kind: String,
    name: String,
    data: String,
    slim: bool,
) -> Result<Vec<engine::TextureEntry>, String> {
    engine::save_texture(&kind, &name, &data, slim)
}

#[tauri::command(async)]
pub fn delete_texture(kind: String, file: String) -> Result<Vec<engine::TextureEntry>, String> {
    engine::delete_texture(&kind, &file)
}

#[tauri::command(async)]
pub fn set_texture_slim(
    kind: String,
    file: String,
    slim: bool,
    manual: bool,
) -> Result<Vec<engine::TextureEntry>, String> {
    engine::set_texture_slim(&kind, &file, slim, manual)
}

/// Face of the skin the account wears: active Mojang skin, local applied skin
/// or the public head render. Returns an 8×8 PNG data URL.
#[tauri::command]
pub async fn account_face(
    account_id: String,
    nick: String,
    kind: String,
) -> Result<String, String> {
    engine::account_face(account_id, nick, kind).await
}

#[tauri::command]
pub async fn ely_login(
    attempt: u32,
    on_code: tauri::ipc::Channel<String>,
) -> Result<serde_json::Value, String> {
    engine::ely_login(attempt, move |code| {
        on_code.send(code).map_err(|_| "Отменено".to_owned())
    })
    .await
}
#[tauri::command]
pub fn ely_cancel(attempt: u32) {
    engine::ely_cancel(attempt)
}
#[tauri::command]
pub async fn ely_forget(account_id: String) -> Result<bool, String> {
    engine::ely_forget(&account_id).await
}
