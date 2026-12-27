use crate::{
    engine::{launch_nick, Auth, ResolvedAuth},
    secrets,
};
use reqwest::{Client, Response};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;
use tokio::time::{sleep, Instant};

// Public desktop registration only. Nothing here may require a client secret.
const CLIENT_ID: &str = "nyx-launcher";
const DEVICE: &str = "https://account.ely.by/api/oauth2/v1/devicecode";
const TOKEN: &str = "https://account.ely.by/api/oauth2/v1/token";
const REVOKE: &str = "https://account.ely.by/api/oauth2/v1/revoke";
const INFO: &str = "https://account.ely.by/api/account/v1/info";
const VERIFY: &str = "https://account.ely.by/code";
const SCOPE: &str = "account_info minecraft_server_session";
const NOT_CONFIGURED: &str = "Вход Ely.by не настроен в этой сборке.";
const EXPIRED: &str = "Код истёк или вход отменён.";
const NETWORK: &str = "Ely.by недоступен. Попробуй позже.";
const INVALID: &str = "Войди в Ely.by заново.";
pub const ELY_SERVER: &str = "https://account.ely.by/api/authlib-injector";

#[derive(Deserialize, Serialize)]
struct Identity {
    id: String,
    name: String,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Session {
    access_token: String,
    // 0.2.1 Minecraft sessions use clientToken. OAuth uses a public client ID.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    client_token: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    oauth_client_id: String,
    selected_profile: Identity,
}

impl Session {
    fn account(&self) -> Result<Value, String> {
        let p = &self.selected_profile;
        if p.id.len() != 32
            || !p.id.bytes().all(|b| b.is_ascii_hexdigit())
            || p.name.is_empty()
            || launch_nick(&p.name) != p.name
            || self.access_token.is_empty()
            || !self.access_token.bytes().all(|b| b.is_ascii_graphic())
        {
            return Err(INVALID.into());
        }
        Ok(json!({"id":format!("ely-{}",p.id),"kind":"ely","nick":p.name,"uuid":p.id}))
    }
}

pub(crate) fn ely_http() -> Result<Client, String> {
    static HTTP: std::sync::OnceLock<Client> = std::sync::OnceLock::new();
    if let Some(client) = HTTP.get() {
        return Ok(client.clone());
    }
    let client = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(16))
        .build()
        .map_err(|_| NETWORK)?;
    Ok(HTTP.get_or_init(|| client).clone())
}

// Profile checks and token revocation are idempotent. Never retry a denial,
// change destination or log request bodies, response text or credentials.
async fn send_retry(request: reqwest::RequestBuilder) -> Result<Response, String> {
    for delay in [0, 500, 1500] {
        if delay > 0 {
            sleep(Duration::from_millis(delay)).await
        }
        let result = request.try_clone().ok_or(NETWORK)?.send().await;
        match result {
            Ok(r) if r.status().is_server_error() || r.status().as_u16() == 408 => continue,
            Ok(r) => return Ok(r),
            Err(e) if e.is_connect() || e.is_timeout() || e.is_request() => continue,
            Err(_) => return Err(NETWORK.into()),
        }
    }
    Err(NETWORK.into())
}

#[derive(Deserialize)]
struct Device {
    device_code: String,
    user_code: String,
    verification_uri: String,
    interval: Option<u64>,
    expires_in: u64,
}

impl Device {
    // Never open a URL supplied by an API response.
    fn browser_url(&self) -> Result<String, String> {
        if self.verification_uri != VERIFY
            || self.device_code.is_empty()
            || !(4..=32).contains(&self.user_code.len())
            || !self
                .user_code
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        {
            return Err(NETWORK.into());
        }
        Ok(format!("{VERIFY}?user_code={}", self.user_code))
    }
}

fn poll_result(reply: &Value, success: bool, interval: &mut u64) -> Result<Option<String>, String> {
    if success {
        let scope = reply["scope"].as_str().ok_or(INVALID)?;
        if !SCOPE
            .split_whitespace()
            .all(|s| scope.split_whitespace().any(|v| v == s))
            || scope.split_whitespace().count() != 2
            || !reply["token_type"]
                .as_str()
                .is_some_and(|s| s.eq_ignore_ascii_case("bearer"))
        {
            return Err(INVALID.into());
        }
        return reply["access_token"]
            .as_str()
            .filter(|v| !v.is_empty())
            .map(|v| Some(v.to_owned()))
            .ok_or_else(|| INVALID.into());
    }
    match reply["error"].as_str() {
        Some("authorization_pending") => Ok(None),
        Some("slow_down") => {
            *interval = interval.saturating_add(5);
            Ok(None)
        }
        Some("access_denied" | "expired_token" | "invalid_grant") => Err(EXPIRED.into()),
        Some("invalid_client" | "invalid_scope") => Err(NOT_CONFIGURED.into()),
        _ => Err(NETWORK.into()),
    }
}

fn checked(response: Response) -> Result<Response, String> {
    match response.status().as_u16() {
        200..=299 => Ok(response),
        400 | 401 | 403 => Err(INVALID.into()),
        _ => Err(NETWORK.into()),
    }
}

#[derive(Deserialize)]
struct Profile {
    uuid: String,
    username: String,
}

async fn identity(client: &Client, token: &str) -> Result<Identity, String> {
    let response = send_retry(client.get(INFO).bearer_auth(token)).await?;
    let p: Profile = checked(response)?.json().await.map_err(|_| INVALID)?;
    Ok(Identity {
        id: p.uuid.replace('-', "").to_ascii_lowercase(),
        name: p.username,
    })
}

// Only a short public code goes to the window. device_code and tokens stay in Rust.
static ACTIVE: AtomicU32 = AtomicU32::new(0);
static SESSION_CHANGE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub fn ely_cancel(attempt: u32) {
    let _ = ACTIVE.compare_exchange(attempt, 0, Ordering::SeqCst, Ordering::SeqCst);
}

struct Attempt(u32);
impl Drop for Attempt {
    fn drop(&mut self) {
        ely_cancel(self.0);
    }
}

impl Attempt {
    fn check(&self) -> Result<(), String> {
        if ACTIVE.load(Ordering::SeqCst) == self.0 {
            Ok(())
        } else {
            Err(EXPIRED.into())
        }
    }
}

pub async fn ely_login(
    attempt: u32,
    show_code: impl FnOnce(String) -> Result<(), String>,
) -> Result<Value, String> {
    let id = option_env!("NYX_ELY_CLIENT_ID")
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .unwrap_or(CLIENT_ID);
    if attempt == 0 {
        return Err(EXPIRED.into());
    }
    ACTIVE.store(attempt, Ordering::SeqCst);
    let attempt = Attempt(attempt);
    let client = ely_http()?;
    let response = client
        .post(DEVICE)
        .form(&[("client_id", id), ("scope", SCOPE)])
        .send()
        .await
        .map_err(|_| NETWORK)?;
    if matches!(response.status().as_u16(), 400 | 401) {
        return Err(NOT_CONFIGURED.into());
    }
    let device: Device = checked(response)?.json().await.map_err(|_| NETWORK)?;
    let url = device.browser_url()?;
    attempt.check()?;
    show_code(device.user_code)?;
    // No embedded webview fallback. The dialog also shows the manual URL.
    let _ = crate::engine::open_external(&url);
    let mut interval = device.interval.unwrap_or(5).clamp(5, 600);
    let deadline = Instant::now() + Duration::from_secs(device.expires_in.min(900));
    let token = loop {
        if Instant::now() + Duration::from_secs(interval) >= deadline {
            return Err(EXPIRED.into());
        }
        sleep(Duration::from_secs(interval)).await;
        attempt.check()?;
        if Instant::now() >= deadline {
            return Err(EXPIRED.into());
        }
        let response = client
            .post(TOKEN)
            .form(&[
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
                ("device_code", device.device_code.as_str()),
                ("client_id", id),
            ])
            .send()
            .await;
        let response = match response {
            Ok(r) if !r.status().is_server_error() && r.status().as_u16() != 429 => r,
            _ => {
                interval = (interval * 2).min(60);
                continue;
            }
        };
        let success = response.status().is_success();
        let reply: Value = response.json().await.map_err(|_| NETWORK)?;
        if let Some(token) = poll_result(&reply, success, &mut interval)? {
            break token;
        }
    };
    let result = async {
        attempt.check()?;
        let profile = identity(&client, &token).await?;
        let session = Session {
            access_token: token.clone(),
            client_token: String::new(),
            oauth_client_id: id.into(),
            selected_profile: profile,
        };
        let public = session.account()?;
        let key = format!("ely:ely-{}", session.selected_profile.id);
        let _guard = SESSION_CHANGE.lock().await;
        attempt.check()?;
        let old = secrets::get(&key).and_then(|raw| serde_json::from_str::<Session>(&raw).ok());
        secrets::set_many(vec![(
            key,
            serde_json::to_string(&session).map_err(|_| INVALID)?,
        )])?;
        Ok::<_, String>((public, old))
    }
    .await;
    match result {
        Ok((public, old)) => {
            if let Some(previous) = old.filter(|s| s.access_token != token) {
                tokio::spawn(async move {
                    let _ = revoke(&client, &previous).await;
                });
            }
            Ok(public)
        }
        Err(e) => {
            let _ = revoke_oauth(&client, id, &token).await;
            Err(e)
        }
    }
}

async fn revoke_oauth(client: &Client, id: &str, token: &str) -> bool {
    send_retry(
        client
            .post(REVOKE)
            .form(&[("client_id", id), ("token", token)]),
    )
    .await
    .is_ok_and(|r| r.status().is_success())
}

async fn revoke(client: &Client, session: &Session) -> bool {
    if !session.oauth_client_id.is_empty() {
        revoke_oauth(client, &session.oauth_client_id, &session.access_token).await
    } else {
        send_retry(
            client
                .post("https://authserver.ely.by/auth/invalidate")
                .json(
                    &json!({"accessToken":session.access_token,"clientToken":session.client_token}),
                ),
        )
        .await
        .is_ok_and(|r| r.status().is_success())
    }
}

pub async fn ely_forget(id: &str) -> Result<bool, String> {
    let session = {
        let _guard = SESSION_CHANGE.lock().await;
        let key = format!("ely:{id}");
        let session = secrets::get(&key).and_then(|raw| serde_json::from_str::<Session>(&raw).ok());
        secrets::delete(&key)?;
        session
    };
    // Local sign-out must also work without a network connection.
    match (ely_http(), session) {
        (Ok(client), Some(session)) => Ok(revoke(&client, &session).await),
        _ => Ok(false),
    }
}

pub async fn resolve_ely(id: &str) -> Result<ResolvedAuth, String> {
    let raw = secrets::get(&format!("ely:{id}")).ok_or(INVALID)?;
    let mut session: Session = serde_json::from_str(&raw).map_err(|_| INVALID)?;
    let client = ely_http()?;
    if session.oauth_client_id.is_empty() {
        checked(
            client
                .post("https://authserver.ely.by/auth/validate")
                .json(&json!({"accessToken":session.access_token}))
                .send()
                .await
                .map_err(|_| NETWORK)?,
        )?;
    } else {
        session.selected_profile = identity(&client, &session.access_token).await?;
    }
    if session.account()?["id"] != id {
        return Err(INVALID.into());
    }
    Ok(ResolvedAuth {
        nick: Some(session.selected_profile.name),
        auth: Auth {
            token: session.access_token,
            uuid: session.selected_profile.id,
            xuid: String::new(),
            yggdrasil: ELY_SERVER.into(),
        },
    })
}

#[test]
fn ely_public_account_excludes_secrets_and_checks_identity() {
    let mut session = Session {
        access_token: "private".into(),
        client_token: "secret".into(),
        oauth_client_id: String::new(),
        selected_profile: Identity {
            id: "a".repeat(32),
            name: "Alex".into(),
        },
    };
    let public = session.account().unwrap();
    assert_eq!(
        public,
        json!({"nick":"Alex","uuid":"a".repeat(32),"id":format!("ely-{}","a".repeat(32)),"kind":"ely"})
    );
    session.selected_profile.id = "z".repeat(32);
    assert!(session.account().is_err());
    session.selected_profile.id = "a".repeat(32);
    session.selected_profile.name = "--server bad".into();
    assert!(session.account().is_err());
}

#[cfg(test)]
mod tests {
    use super::*;

    // Explicit opt-in. Never run this test against the launcher's normal vault.
    #[cfg(target_os = "linux")]
    #[tokio::test]
    #[ignore = "opens a real browser and requires confirmation on Ely.by"]
    async fn ely_live_sign_in_and_revoke() {
        let data = crate::engine::data_dir();
        assert!(
            data.parent()
                .and_then(|p| p.file_name())
                .and_then(|s| s.to_str())
                .is_some_and(|s| s.starts_with("nyx-ely-qa."))
                && !data.exists(),
            "Use a fresh, isolated XDG_DATA_HOME"
        );
        let account = ely_login(428, |_| Ok(())).await.expect("Ely.by sign-in");
        let id = account["id"].as_str().unwrap();
        let launch = resolve_ely(id).await;
        let removed = ely_forget(id).await;
        assert!(
            matches!(removed, Ok(true)),
            "test session revocation failed"
        );
        assert!(secrets::get(&format!("ely:{id}")).is_none());
        let auth = launch.expect("profile resolution").auth;
        assert!(account["uuid"] == auth.uuid && auth.yggdrasil == ELY_SERVER);
        let response = send_retry(ely_http().unwrap().get(INFO).bearer_auth(auth.token))
            .await
            .unwrap();
        assert!(
            matches!(response.status().as_u16(), 401 | 403),
            "revoked token must be refused"
        );
    }

    #[test]
    fn only_a_public_code_can_enter_the_browser_url() {
        let mut d: Device = serde_json::from_value(json!({
            "device_code":"PRIVATE","user_code":"ABCD-1234","verification_uri":VERIFY,
            "verification_uri_complete":"https://other.invalid/?token=PRIVATE","expires_in":600
        }))
        .unwrap();
        assert_eq!(
            d.browser_url().unwrap(),
            "https://account.ely.by/code?user_code=ABCD-1234"
        );
        d.verification_uri = "https://account.ely.by.other.invalid/code".into();
        assert!(d.browser_url().is_err());
        d.verification_uri = VERIFY.into();
        d.user_code = "ABCD&token=PRIVATE".into();
        assert!(d.browser_url().is_err());
    }

    #[test]
    fn pending_throttling_denial_and_errors_do_not_echo_response_data() {
        let mut delay = 5;
        let mut poll = |e: &str| {
            poll_result(
                &json!({"error":e,"error_description":"PRIVATE"}),
                false,
                &mut delay,
            )
        };
        assert_eq!(poll("authorization_pending"), Ok(None));
        assert_eq!(poll("slow_down"), Ok(None));
        for e in ["expired_token", "access_denied", "invalid_grant"] {
            assert_eq!(poll(e).unwrap_err(), EXPIRED);
        }
        assert_eq!(poll("PRIVATE").unwrap_err(), NETWORK);
        assert_eq!(delay, 10);
    }

    #[test]
    fn require_only_the_two_requested_permissions() {
        let mut reply = json!({"access_token":"PRIVATE","token_type":"Bearer","scope":"minecraft_server_session account_info"});
        let mut interval = 5;
        assert_eq!(
            poll_result(&reply, true, &mut interval).unwrap().as_deref(),
            Some("PRIVATE")
        );
        for scope in [
            "account_info",
            "minecraft_server_session",
            "account_info minecraft_server_session account_email",
        ] {
            reply["scope"] = json!(scope);
            assert_eq!(
                poll_result(&reply, true, &mut interval).unwrap_err(),
                INVALID
            );
        }
    }

    #[test]
    fn cancelled_attempt_cannot_sign_in_or_cancel_a_new_attempt() {
        ACTIVE.store(61, Ordering::SeqCst);
        let old = Attempt(61);
        ely_cancel(61);
        assert!(old.check().is_err());
        ACTIVE.store(62, Ordering::SeqCst);
        let new = Attempt(62);
        drop(old);
        assert!(new.check().is_ok());
    }

    #[test]
    fn old_and_new_vault_entries_have_the_same_public_identity() {
        let id = "1".repeat(32);
        let mut entry = json!({"selectedProfile":{"id":id,"name":"Alex"},"clientToken":"legacy","accessToken":"PRIVATE"});
        let old: Session = serde_json::from_value(entry.clone()).unwrap();
        assert!(old.oauth_client_id.is_empty());
        entry.as_object_mut().unwrap().remove("clientToken");
        entry["oauthClientId"] = json!("desktop");
        let oauth: Session = serde_json::from_value(entry).unwrap();
        assert!(oauth.client_token.is_empty());
        assert_eq!(old.account().unwrap(), oauth.account().unwrap());
        assert_eq!(
            oauth.account().unwrap(),
            json!({"nick":"Alex","uuid":id,"id":format!("ely-{id}"),"kind":"ely"})
        );
    }
}
