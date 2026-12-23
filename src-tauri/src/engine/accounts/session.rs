// Stores and hands out login tokens. The UI only gets the answer "logged in or not". The tokens themselves are in secrets.rs.
// The token is put in at game launch (resolve_launch_auth) and nowhere else.
#[cfg(test)]
use super::microsoft::ms_token_refusal;
use super::microsoft::{grant_gone, ms_refresh_token, xbox_chain};
use crate::engine::*;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::AppHandle;

/// Vault keys are derived from the account id the frontend already knows, so no
/// token value has to travel through the webview to address a session.
fn mc_token_key(account_id: &str) -> String {
    format!("acc:{}", account_id)
}

fn ms_refresh_key(account_id: &str) -> String {
    format!("msr:{}", account_id)
}

fn account_id(raw: &str) -> Result<&str, String> {
    let id = raw.trim();
    if id.is_empty() || id.contains(['\r', '\n', '\0']) {
        return Err("не указан аккаунт".into());
    }
    Ok(id)
}

pub fn mc_token(account_id: &str) -> Option<String> {
    crate::secrets::get(&mc_token_key(account_id)).filter(|t| !t.is_empty())
}

pub fn ms_forget(account_id: &str) -> Result<(), String> {
    let id = self::account_id(account_id)?;
    crate::secrets::delete(&mc_token_key(id))?;
    crate::secrets::delete(&ms_refresh_key(id))
}

/// What the frontend is allowed to know about stored secrets: whether they exist.
/// An unreadable vault is an error, not "signed out": the webview then keeps the player in and
/// asks again instead of sending them to the sign-in screen.
pub fn session_presence(account_ids: &[String]) -> Result<(bool, HashMap<String, bool>), String> {
    let keys: Vec<String> = account_ids.iter().map(|id| mc_token_key(id)).collect();
    let present = crate::secrets::present(&keys)?;
    let accounts = account_ids
        .iter()
        .map(|id| {
            let key = mc_token_key(id);
            (id.clone(), present.get(&key).copied().unwrap_or(false))
        })
        .collect();
    Ok((false, accounts))
}

struct PendingLogin {
    token: String,
    refresh: String,
    at: Instant,
}

/// A finished Microsoft login waits here until the frontend has created the
/// account row and can name the id its tokens belong to.
fn pending() -> &'static Mutex<HashMap<String, PendingLogin>> {
    static P: OnceLock<Mutex<HashMap<String, PendingLogin>>> = OnceLock::new();
    P.get_or_init(|| Mutex::new(HashMap::new()))
}

const PENDING_TTL: Duration = Duration::from_secs(20 * 60);

fn stash(device_code: String, token: String, refresh: String) {
    let mut map = pending().lock().unwrap_or_else(|e| e.into_inner());
    map.retain(|_, p| p.at.elapsed() < PENDING_TTL);
    map.insert(
        device_code,
        PendingLogin {
            token,
            refresh,
            at: Instant::now(),
        },
    );
}

fn take(device_code: &str) -> Option<PendingLogin> {
    let mut map = pending().lock().unwrap_or_else(|e| e.into_inner());
    map.remove(device_code)
}

/// Strips the tokens from a finished device-flow answer and keeps them in the core.
// Cuts the tokens out of the answer before it reaches the UI. They stay in core memory until confirmed.
fn keep_tokens(device_code: String, mut j: Value) -> Value {
    if j["status"].as_str() != Some("ok") {
        return j;
    }
    let token = j["token"].as_str().unwrap_or_default().to_string();
    let refresh = j["refresh_token"].as_str().unwrap_or_default().to_string();
    if let Some(obj) = j.as_object_mut() {
        obj.remove("token");
        obj.remove("refresh_token");
    }
    stash(device_code, token, refresh);
    j
}

/// One polling step of the Microsoft device flow.
pub async fn ms_login_poll(device_code: String) -> Result<Value, String> {
    let j = ms_device_poll(device_code.clone()).await?;
    Ok(keep_tokens(device_code, j))
}

pub fn ms_login_commit(device_code: &str, account_id: &str) -> Result<(), String> {
    commit_login(
        device_code,
        account_id,
        "вход Microsoft не найден — начни заново",
    )
}

fn commit_login(device_code: &str, account_id: &str, missing: &str) -> Result<(), String> {
    let id = self::account_id(account_id)?;
    let p = take(device_code).ok_or(missing)?;
    let mut pairs = vec![(mc_token_key(id), p.token)];
    if !p.refresh.is_empty() {
        pairs.push((ms_refresh_key(id), p.refresh));
    }
    crate::secrets::set_many(pairs)
}

/// Only a revoked or expired refresh token warrants wiping the session; a network failure, a busy
/// service or throttling must never be treated as one. Microsoft's refusals are sorted in
/// `ms_token_refusal`: only a gone grant reads "истекла".
fn needs_relogin(err: &str) -> bool {
    let e = err.to_lowercase();
    e.contains("invalid_grant") || e.contains("истекла") || grant_gone(&e)
}

/// One lock per account: Microsoft rotates the refresh token on every use and
/// answers a second use of a spent one by revoking the whole family, so
/// renewals of the same account must not overlap. A single global lock would
/// instead queue every account behind the slowest one.
fn refresh_lock(account_id: &str) -> Arc<tokio::sync::Mutex<()>> {
    static LOCKS: OnceLock<Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>> = OnceLock::new();
    let locks = LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut map = locks.lock().unwrap_or_else(|e| e.into_inner());
    map.entry(account_id.to_string()).or_default().clone()
}

/// Silent renewal. Answers with the account facts only: `ok`, `relogin` when the
/// user has to sign in again, `none` when nothing is stored, `unavailable` when
/// Microsoft could not be reached.
pub async fn ms_session_refresh(account_id: &str) -> Result<Value, String> {
    let id = self::account_id(account_id)?;
    let lock = refresh_lock(id);
    let _guard = lock.lock().await;
    // read the token under the lock: a caller that waited here would otherwise
    // send the one the winning caller has already spent
    let Some(rt) = crate::secrets::get(&ms_refresh_key(id)).filter(|t| !t.is_empty()) else {
        return Ok(serde_json::json!({ "status": "none" }));
    };
    let (ms_token, next) = match ms_refresh_token(&rt).await {
        Ok(pair) => pair,
        Err(e) if needs_relogin(&e) => {
            ms_forget(id)?;
            return Ok(serde_json::json!({ "status": "relogin" }));
        }
        Err(e) => return Err(e),
    };
    // Microsoft has rotated the refresh token and answers a second use of the spent one by
    // revoking the family: keep the new one now, even if Xbox or Minecraft fails next.
    if next != rt {
        if let Err(e) = crate::secrets::set_many(vec![(ms_refresh_key(id), next.clone())]) {
            eprintln!("[ms] the rotated refresh token was not saved: {}", e);
        }
    }
    match xbox_chain(&ms_token).await {
        Ok(j) => {
            let token = j["token"].as_str().unwrap_or_default().to_string();
            if token.is_empty() {
                return Ok(serde_json::json!({ "status": "unavailable" }));
            }
            crate::secrets::set_many(vec![(mc_token_key(id), token), (ms_refresh_key(id), next)])?;
            Ok(serde_json::json!({
                "status": "ok",
                "nick": j["nick"].as_str().unwrap_or_default(),
                "uuid": j["uuid"].as_str().unwrap_or_default(),
                "xuid": j["xuid"].as_str().unwrap_or_default(),
                "expires_in": j["expires_in"].as_i64().unwrap_or(86400),
            }))
        }
        Err(e) if needs_relogin(&e) => {
            ms_forget(id)?;
            Ok(serde_json::json!({ "status": "relogin" }))
        }
        Err(e) => Err(e),
    }
}

/// Checks the stored Minecraft token against Mojang, which is the only way to
/// judge accounts signed in before expiry was tracked.
pub async fn ms_session_validate(account_id: &str) -> Result<Value, String> {
    let id = self::account_id(account_id)?;
    let Some(token) = mc_token(id) else {
        return Ok(serde_json::json!({ "status": "none" }));
    };
    let j = ms_validate(token).await?;
    if j["ok"].as_bool().unwrap_or(false) {
        return Ok(serde_json::json!({
            "status": "ok",
            "nick": j["nick"].as_str().unwrap_or_default(),
            "uuid": j["uuid"].as_str().unwrap_or_default(),
        }));
    }
    if j["expired"].as_bool().unwrap_or(false) {
        crate::secrets::delete(&mc_token_key(id))?;
        return Ok(serde_json::json!({ "status": "expired" }));
    }
    Ok(serde_json::json!({ "status": "unavailable" }))
}

/// Credentials for one launch. The frontend names the account; the token is
/// looked up or issued here.
pub struct ResolvedAuth {
    pub auth: Auth,
    pub nick: Option<String>,
}

// Builds the login data for a game launch. The Microsoft or Ely.by token goes to the game itself, like in any launcher.
pub async fn resolve_launch_auth(app: &AppHandle, args: Option<AuthArgs>) -> ResolvedAuth {
    let args = args.unwrap_or_default();
    let offline = ResolvedAuth {
        auth: Auth::default(),
        nick: None,
    };
    match args.kind.unwrap_or_default().as_str() {
        "microsoft" => {
            let Some(id) = args.account_id.as_deref() else {
                return offline;
            };
            let mut token = mc_token(id);
            let mut uuid = args.uuid.unwrap_or_default();
            let mut xuid = args.xuid.unwrap_or_default();
            // The Minecraft token lives about a day: check it and renew silently
            // through the stored refresh token when it is gone or expired. A
            // network error keeps the stored token instead of downgrading to offline.
            let stored_ok = match token.as_deref() {
                Some(t) => match super::microsoft::ms_validate(t.to_string()).await {
                    Ok(v) => v["ok"].as_bool().unwrap_or(false),
                    Err(_) => true,
                },
                None => false,
            };
            if !stored_ok {
                match ms_session_refresh(id).await {
                    Ok(v) if v["status"].as_str() == Some("ok") => {
                        token = mc_token(id);
                        if let Some(u) = v["uuid"].as_str().filter(|u| !u.is_empty()) {
                            uuid = u.to_string();
                        }
                        if let Some(x) = v["xuid"].as_str().filter(|x| !x.is_empty()) {
                            xuid = x.to_string();
                        }
                    }
                    Ok(v) if v["status"].as_str() == Some("relogin") => {
                        crate::engine::warn(app, "Сессия Microsoft истекла — войди заново в разделе «Аккаунты». Запуск в офлайн-режиме");
                        token = None;
                    }
                    Ok(_) => {}
                    Err(e) => {
                        crate::engine::warn(app, &format!("Не удалось проверить сессию Microsoft ({}), используется сохранённая", e));
                    }
                }
            }
            let Some(token) = token else { return offline };
            ResolvedAuth {
                auth: Auth {
                    token,
                    uuid,
                    xuid,
                    yggdrasil: String::new(),
                },
                nick: None,
            }
        }
        _ => offline,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relogin_only_on_revoked_grant() {
        assert!(needs_relogin("invalid_grant"));
        assert!(needs_relogin("Сессия Microsoft истекла — войди заново"));
        assert!(needs_relogin("AADSTS70000: expired"));
        assert!(!needs_relogin("нет соединения с сервером"));
        // A busy, throttled or looping service keeps the session: it is tried again later.
        assert!(!needs_relogin(
            "microsoft token refresh refused (temporarily_unavailable): AADSTS90033: try later"
        ));
        assert!(!needs_relogin(
            "microsoft token refresh refused (server_error): AADSTS50196: request loop"
        ));
        assert!(!needs_relogin(
            "microsoft token refresh refused (no_access_token): "
        ));
    }

    #[test]
    fn microsoft_refusals_end_the_session_only_for_a_gone_grant() {
        let refusal = |error: &str, desc: &str| {
            ms_token_refusal(&serde_json::json!({ "error": error, "error_description": desc }))
        };
        assert!(needs_relogin(&refusal(
            "invalid_grant",
            "AADSTS70008: The refresh token has expired"
        )));
        assert!(needs_relogin(&refusal(
            "interaction_required",
            "AADSTS50076: MFA required"
        )));
        assert!(!needs_relogin(&refusal(
            "temporarily_unavailable",
            "AADSTS90033: A transient error has occurred"
        )));
        assert!(!needs_relogin(&refusal(
            "server_error",
            "AADSTS50196: request loop"
        )));
        assert!(!needs_relogin(&ms_token_refusal(&serde_json::json!({}))));
        // AADSTS700001 is another code than AADSTS70000.
        assert!(!grant_gone("AADSTS700001: other"));
    }

    #[test]
    fn account_id_is_validated() {
        assert!(account_id("  ").is_err());
        assert!(account_id("ac\nc1").is_err());
        assert_eq!(account_id(" acc1 ").unwrap(), "acc1");
    }

    #[test]
    fn refresh_lock_is_shared_per_account() {
        let a = refresh_lock("acc-a");
        let a_again = refresh_lock("acc-a");
        let b = refresh_lock("acc-b");
        assert!(
            Arc::ptr_eq(&a, &a_again),
            "both renewals of one account must contend for the same lock, otherwise they \
             send the same refresh token twice and Microsoft revokes the token family",
        );
        assert!(
            !Arc::ptr_eq(&a, &b),
            "different accounts must get different locks"
        );

        let held = a.try_lock().expect("a fresh lock must be free");
        assert!(
            a_again.try_lock().is_err(),
            "a second renewal of the same account has to wait for the first one to finish",
        );
        assert!(
            b.try_lock().is_ok(),
            "another account must not queue behind an unrelated renewal",
        );
        drop(held);
    }

    #[test]
    fn pending_login_is_taken_once() {
        stash("dc-test".into(), "t".into(), "r".into());
        assert!(take("dc-test").is_some());
        assert!(take("dc-test").is_none());
    }
}
