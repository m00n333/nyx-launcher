// Microsoft login in the system browser: the user types the password only on the Microsoft page.
// The browser comes back to a loopback address of this process, then the chain Xbox Live, XSTS,
// Minecraft Services runs. All these hosts belong to Microsoft/Mojang.
use crate::engine::*;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

// Keep the Prism registration and loopback address until Nyx has Minecraft API access.
const PRISM_CLIENT_ID: &str = "c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb";
// Public Entra application registration. No secret is needed for desktop PKCE.
const NYX_CLIENT_ID: &str = "6e068304-87c0-45b3-abfa-7907d28f23dd";

fn configured_client(value: &str) -> String {
    if value.eq_ignore_ascii_case("nyx") {
        NYX_CLIENT_ID.to_string()
    } else {
        value.to_string()
    }
}

const BROWSER_FLOW_TTL: Duration = Duration::from_secs(15 * 60);

/// Azure application client_id. Own builds set NYX_MS_CLIENT_ID to their own
/// registration, either at build time or in the environment of the process.
/// The legacy ADEQUATE_MS_CLIENT_ID variable is still read as a fallback.
pub(crate) fn ms_client_id() -> Result<String, String> {
    for name in ["NYX_MS_CLIENT_ID", "ADEQUATE_MS_CLIENT_ID"] {
        if let Ok(v) = std::env::var(name) {
            let v = v.trim();
            if !v.is_empty() {
                return Ok(configured_client(v));
            }
        }
    }
    if let Some(v) =
        option_env!("NYX_MS_CLIENT_ID").or_else(|| option_env!("ADEQUATE_MS_CLIENT_ID"))
    {
        let v = v.trim();
        if !v.is_empty() {
            return Ok(configured_client(v));
        }
    }
    Ok(PRISM_CLIENT_ID.to_string())
}

struct BrowserFlow {
    verifier: String,
    redirect_uri: String,
    code: Option<Result<String, String>>,
    at: Instant,
}

fn browser_flows() -> &'static Mutex<HashMap<String, BrowserFlow>> {
    static F: OnceLock<Mutex<HashMap<String, BrowserFlow>>> = OnceLock::new();
    F.get_or_init(|| Mutex::new(HashMap::new()))
}

fn random_url_token(bytes: usize) -> Result<String, String> {
    let mut buf = vec![0u8; bytes];
    getrandom::getrandom(&mut buf)
        .map_err(|e| format!("Не удалось получить случайные данные: {e}"))?;
    Ok(URL_SAFE_NO_PAD.encode(buf))
}

fn code_challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

// Entra's desktop platform registers http://localhost without a fixed port.
fn browser_redirect(client_id: &str, port: u16) -> String {
    let host = if client_id.eq_ignore_ascii_case(PRISM_CLIENT_ID) {
        "127.0.0.1"
    } else {
        "localhost"
    };
    format!("http://{host}:{port}/")
}

/// Starts the browser authorization-code flow with PKCE. The browser returns
/// to a loopback port of this process, so the launcher never sees the password
/// and the user does not have to copy a device code.
pub async fn ms_device_start() -> Result<Value, String> {
    let client_id = ms_client_id()?;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Не удалось открыть порт для входа Microsoft: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = browser_redirect(&client_id, port);
    let state = random_url_token(32)?;
    let verifier = random_url_token(48)?;
    let challenge = code_challenge(&verifier);
    {
        let mut flows = browser_flows().lock().unwrap_or_else(|e| e.into_inner());
        flows.retain(|_, f| f.at.elapsed() < BROWSER_FLOW_TTL);
        flows.insert(
            state.clone(),
            BrowserFlow {
                verifier,
                redirect_uri: redirect_uri.clone(),
                code: None,
                at: Instant::now(),
            },
        );
    }
    let expected = state.clone();
    tauri::async_runtime::spawn(async move { serve_callback(listener, expected).await });
    let mut url =
        url::Url::parse("https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize")
            .map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_mode", "query")
        .append_pair("scope", "XboxLive.signin offline_access")
        .append_pair("state", &state)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("prompt", "select_account");
    Ok(serde_json::json!({
        "device_code": state,
        "user_code": "",
        "verification_uri": url.as_str(),
        "interval": 1,
        "expires_in": BROWSER_FLOW_TTL.as_secs(),
        "mode": "browser",
    }))
}

async fn serve_callback(listener: tokio::net::TcpListener, state: String) {
    let deadline = tokio::time::Instant::now() + BROWSER_FLOW_TTL;
    loop {
        let Ok(Ok((mut stream, _))) = tokio::time::timeout_at(deadline, listener.accept()).await
        else {
            return;
        };
        let mut buf = Vec::new();
        let mut chunk = [0u8; 1024];
        loop {
            match tokio::time::timeout(Duration::from_secs(5), stream.read(&mut chunk)).await {
                Ok(Ok(0)) | Err(_) => break,
                Ok(Ok(n)) => {
                    buf.extend_from_slice(&chunk[..n]);
                    if buf.windows(4).any(|w| w == b"\r\n\r\n") || buf.len() > 16384 {
                        break;
                    }
                }
                Ok(Err(_)) => break,
            }
        }
        let request = String::from_utf8_lossy(&buf);
        let target = request
            .lines()
            .next()
            .and_then(|l| l.split_whitespace().nth(1))
            .unwrap_or("/");
        if target.starts_with("/favicon") {
            respond(&mut stream, 404, "Not found", "Not found").await;
            continue;
        }
        let parsed = url::Url::parse(&format!("http://localhost{target}")).ok();
        let mut code = None;
        let mut error = None;
        let mut description = None;
        let mut got_state = None;
        if let Some(u) = parsed {
            for (k, v) in u.query_pairs() {
                match k.as_ref() {
                    "code" => code = Some(v.into_owned()),
                    "error" => error = Some(v.into_owned()),
                    "error_description" => description = Some(v.into_owned()),
                    "state" => got_state = Some(v.into_owned()),
                    _ => {}
                }
            }
        }
        if got_state.as_deref() != Some(state.as_str()) {
            respond(&mut stream, 400, "Вход не выполнен", "Ответ Microsoft не совпал с начатым входом. Вернитесь в лаунчер и попробуйте снова.").await;
            continue;
        }
        let outcome = if let Some(e) = error {
            let detail = description
                .filter(|d| !d.trim().is_empty())
                .map(|d| format!(": {d}"))
                .unwrap_or_default();
            Err(format!("Microsoft отказал во входе ({e}{detail})"))
        } else if let Some(c) = code {
            Ok(c)
        } else {
            Err("Microsoft не вернул код входа".to_string())
        };
        let ok = outcome.is_ok();
        {
            let mut flows = browser_flows().lock().unwrap_or_else(|e| e.into_inner());
            if let Some(flow) = flows.get_mut(&state) {
                flow.code = Some(outcome);
            }
        }
        if ok {
            respond(
                &mut stream,
                200,
                "Ответ Microsoft получен",
                "Вернитесь в Nyx Launcher. Лаунчер проверит доступ к Minecraft.",
            )
            .await;
        } else {
            respond(
                &mut stream,
                200,
                "Вход не выполнен",
                "Вернитесь в Nyx Launcher и попробуйте снова.",
            )
            .await;
        }
        return;
    }
}

async fn respond(stream: &mut tokio::net::TcpStream, status: u16, title: &str, text: &str) {
    let reason = if status == 200 { "OK" } else { "Bad Request" };
    let body = format!(
        "<!doctype html><html lang=\"ru\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>{title}</title></head><body style=\"font:16px system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem\"><h1>{title}</h1><p>{text}</p></body></html>"
    );
    let response = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes()).await;
    let _ = stream.shutdown().await;
}

#[derive(Clone)]
struct MsGrant {
    access: String,
    refresh: String,
    at: std::time::Instant,
}

const GRANT_TTL: std::time::Duration = std::time::Duration::from_secs(20 * 60);

/// Microsoft accepts a device code exactly once and answers a second use with
/// AADSTS70000. The Xbox chain after it can still fail on the network and the
/// UI then polls the same code again, so the redeemed grant is kept and reused.
/// The async lock also keeps two polls of one code from both redeeming it.
fn grants() -> &'static tokio::sync::Mutex<std::collections::HashMap<String, MsGrant>> {
    static G: std::sync::OnceLock<tokio::sync::Mutex<std::collections::HashMap<String, MsGrant>>> =
        std::sync::OnceLock::new();
    G.get_or_init(Default::default)
}

#[allow(dead_code)]
async fn device_login<R, RF, C, CF>(device_code: &str, redeem: R, chain: C) -> Result<Value, String>
where
    R: FnOnce(String) -> RF,
    RF: std::future::Future<Output = Result<Option<(String, String)>, String>>,
    C: FnOnce(String) -> CF,
    CF: std::future::Future<Output = Result<Value, String>>,
{
    let mut map = grants().lock().await;
    map.retain(|_, g| g.at.elapsed() < GRANT_TTL);
    let grant = match map.get(device_code) {
        Some(g) => g.clone(),
        None => match redeem(device_code.to_string()).await? {
            None => return Ok(serde_json::json!({"status":"pending"})),
            Some((access, refresh)) => {
                let g = MsGrant {
                    access,
                    refresh,
                    at: std::time::Instant::now(),
                };
                map.insert(device_code.to_string(), g.clone());
                g
            }
        },
    };
    let mut out = chain(grant.access).await?;
    out["refresh_token"] = Value::String(grant.refresh);
    Ok(out)
}

/// One polling step: {status:"pending"} or {status:"ok",nick,uuid,token}.
pub async fn ms_device_poll(device_code: String) -> Result<Value, String> {
    let pending = {
        let mut flows = browser_flows().lock().unwrap_or_else(|e| e.into_inner());
        flows.retain(|_, f| f.at.elapsed() < BROWSER_FLOW_TTL);
        flows
            .get(&device_code)
            .map(|f| (f.verifier.clone(), f.redirect_uri.clone(), f.code.clone()))
    };
    let Some((verifier, redirect_uri, code)) = pending else {
        return Err("Вход через Microsoft устарел — начни заново".into());
    };
    let Some(code) = code else {
        return Ok(serde_json::json!({"status":"pending"}));
    };
    let code = code?;
    let key = format!("browser:{device_code}");
    let mut map = grants().lock().await;
    map.retain(|_, g| g.at.elapsed() < GRANT_TTL);
    let grant = match map.get(&key) {
        Some(g) => g.clone(),
        None => {
            let (access, refresh) = redeem_browser_code(&code, &verifier, &redirect_uri).await?;
            let g = MsGrant {
                access,
                refresh,
                at: Instant::now(),
            };
            map.insert(key.clone(), g.clone());
            g
        }
    };
    let mut out = xbox_chain(&grant.access).await?;
    out["refresh_token"] = Value::String(grant.refresh);
    map.remove(&key);
    drop(map);
    let mut flows = browser_flows().lock().unwrap_or_else(|e| e.into_inner());
    flows.remove(&device_code);
    Ok(out)
}

async fn redeem_browser_code(
    code: &str,
    verifier: &str,
    redirect_uri: &str,
) -> Result<(String, String), String> {
    let client_id = ms_client_id()?;
    let r = client()
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("client_id", client_id.as_str()),
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", redirect_uri),
            ("code_verifier", verifier),
            ("scope", "XboxLive.signin offline_access"),
        ])
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    let j: Value = r.json().await.map_err(|e| e.to_string())?;
    if let Some(err) = j["error"].as_str() {
        let desc = j["error_description"].as_str().unwrap_or("");
        return Err(format!(
            "Microsoft не принял вход ({err}{})",
            if desc.is_empty() {
                String::new()
            } else {
                format!(": {desc}")
            }
        ));
    }
    let ms_token = j["access_token"]
        .as_str()
        .ok_or("нет токена Microsoft")?
        .to_string();
    let refresh = j["refresh_token"].as_str().unwrap_or("").to_string();
    Ok((ms_token, refresh))
}

#[allow(dead_code)]
async fn redeem_device_code(device_code: String) -> Result<Option<(String, String)>, String> {
    let client_id = ms_client_id()?;
    let r = client()
        // Polls Microsoft: has the user signed in on the code page yet.
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("client_id", client_id.as_str()),
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("device_code", &device_code),
        ])
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    let j: Value = r.json().await.map_err(|e| e.to_string())?;
    if let Some(err) = j["error"].as_str() {
        if err == "authorization_pending" || err == "slow_down" {
            return Ok(None);
        }
        return Err(j["error_description"].as_str().unwrap_or(err).to_string());
    }
    let ms_token = j["access_token"]
        .as_str()
        .ok_or("нет токена Microsoft")?
        .to_string();
    // refresh_token comes from the offline_access scope and is what allows the
    // ~24h Minecraft token to be renewed without user interaction
    let refresh = j["refresh_token"].as_str().unwrap_or("").to_string();
    Ok(Some((ms_token, refresh)))
}

/// Xbox Live -> XSTS -> Minecraft services -> profile, as required by the
/// Microsoft login protocol. Shared by first login and silent refresh.
pub(crate) async fn xbox_chain(ms_token: &str) -> Result<Value, String> {
    // Swaps the Microsoft token for Xbox Live and Minecraft tokens. Tokens go only to xboxlive.com and minecraftservices.com.
    let xbl: Value = client().post("https://user.auth.xboxlive.com/user/authenticate")
        .json(&serde_json::json!({
            "Properties": {"AuthMethod":"RPS","SiteName":"user.auth.xboxlive.com","RpsTicket": format!("d={}", ms_token)},
            "RelyingParty":"http://auth.xboxlive.com","TokenType":"JWT"}))
        .send().await.map_err(|e| net_err(&e))?.json().await.map_err(|e| e.to_string())?;
    let xbl_token = xbl["Token"]
        .as_str()
        .ok_or("Xbox Live отказал")?
        .to_string();
    let uhs = xbl["DisplayClaims"]["xui"][0]["uhs"]
        .as_str()
        .ok_or("нет uhs")?
        .to_string();

    let xsts: Value = client()
        .post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .json(&serde_json::json!({
            "Properties": {"SandboxId":"RETAIL","UserTokens":[xbl_token]},
            "RelyingParty":"rp://api.minecraftservices.com/","TokenType":"JWT"}))
        .send()
        .await
        .map_err(|e| net_err(&e))?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let xsts_token = match xsts["Token"].as_str() {
        Some(t) => t.to_string(),
        None => return Err(xsts_error_text(xsts["XErr"].as_u64())),
    };
    // the game passes XUID as ${auth_xuid}; 1.19+ clients treat a missing one
    // as an incomplete session
    let xuid = xsts["DisplayClaims"]["xui"][0]["xid"]
        .as_str()
        .unwrap_or("")
        .to_string();

    let identity = serde_json::json!({"identityToken": format!("XBL3.0 x={};{}", uhs, xsts_token)});
    let mut mc = Value::Null;
    let mut mc_status = 0u16;
    // 429 and 5xx from the Minecraft services are transient: one login attempt
    // shouldn't die on them
    for attempt in 0..3u64 {
        let r = client()
            .post("https://api.minecraftservices.com/authentication/login_with_xbox")
            .json(&identity)
            .send()
            .await
            .map_err(|e| net_err(&e))?;
        mc_status = r.status().as_u16();
        mc = r.json().await.unwrap_or(Value::Null);
        if mc["access_token"].as_str().is_some() || !(mc_status == 429 || mc_status >= 500) {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(1500 * (attempt + 1))).await;
    }
    let mc_token = match mc["access_token"].as_str() {
        Some(t) => t.to_string(),
        None if mc_status == 429 => {
            return Err(
                "Minecraft временно ограничил запросы (HTTP 429) — подожди минуту и повтори".into(),
            )
        }
        None if mc_status >= 500 => {
            return Err(format!(
                "Серверы Minecraft сейчас недоступны (HTTP {}) — повтори позже",
                mc_status
            ))
        }
        None if mc_status == 403 && ms_client_id()?.eq_ignore_ascii_case(NYX_CLIENT_ID) => {
            return Err("Minecraft отказал Nyx Launcher в доступе (HTTP 403). Проверьте доступ приложения к Minecraft Java API.".into())
        }
        None => return Err(format!("Minecraft отказал во входе (HTTP {})", mc_status)),
    };
    // surfaced so callers can tell a live token from an expired one before
    // launching the game
    let expires_in = mc["expires_in"].as_i64().unwrap_or(86400);

    let mut prof = Value::Null;
    let mut prof_status = 0u16;
    for attempt in 0..3u64 {
        // Gets the player profile (nickname, uuid, capes) from Minecraft Services using the token.
        let r = client()
            .get("https://api.minecraftservices.com/minecraft/profile")
            .bearer_auth(&mc_token)
            .send()
            .await
            .map_err(|e| net_err(&e))?;
        prof_status = r.status().as_u16();
        prof = r.json().await.unwrap_or(Value::Null);
        if prof["name"].as_str().is_some() || !(prof_status == 429 || prof_status >= 500) {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(1500 * (attempt + 1))).await;
    }
    let nick = match prof["name"].as_str() {
        Some(n) => n.to_string(),
        None if prof_status == 404 => return Err(no_profile_text(owns_minecraft(&mc_token).await)),
        None if prof_status == 429 => {
            return Err(
                "Minecraft временно ограничил запросы (HTTP 429) — подожди минуту и повтори".into(),
            )
        }
        None if prof_status >= 500 => {
            return Err(format!(
                "Серверы Minecraft сейчас недоступны (HTTP {}) — повтори позже",
                prof_status
            ))
        }
        None => {
            return Err(format!(
                "Профиль Minecraft не получен (HTTP {})",
                prof_status
            ))
        }
    };
    Ok(serde_json::json!({
        "status":"ok", "nick": nick,
        "uuid": prof["id"].as_str().unwrap_or(""),
        "xuid": xuid,
        "expires_in": expires_in,
        "token": mc_token
    }))
}

/// The profile endpoint answers 200 only for a valid token, which is the only
/// way to check accounts stored before expiry tracking existed.
pub async fn ms_validate(token: String) -> Result<Value, String> {
    let r = client()
        .get("https://api.minecraftservices.com/minecraft/profile")
        .bearer_auth(&token)
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    let status = r.status();
    let j: Value = r.json().await.unwrap_or(Value::Null);
    Ok(serde_json::json!({
        "ok": status.is_success() && !j["name"].as_str().unwrap_or("").is_empty(),
        "expired": status.as_u16() == 401,
        "nick": j["name"].as_str().unwrap_or(""),
        "uuid": j["id"].as_str().unwrap_or(""),
    }))
}

/// Microsoft refused to renew. A revoked or expired grant reads as the session having ended (the
/// caller wipes it and asks to sign in); anything else — a busy or throttled service, a request
/// loop — keeps Microsoft's own code and description, so the session is kept and tried later.
/// Every refusal used to read "истекла" and wiped a live session (04.11.2026).
pub(crate) fn ms_token_refusal(j: &Value) -> String {
    let code = j["error"]
        .as_str()
        .filter(|c| !c.is_empty())
        .unwrap_or("no_access_token");
    let desc: String = j["error_description"]
        .as_str()
        .unwrap_or("")
        .lines()
        .next()
        .unwrap_or("")
        .chars()
        .take(200)
        .collect();
    if code == "invalid_grant" || code == "interaction_required" || grant_gone(&desc) {
        "Сессия Microsoft истекла — войди заново".into()
    } else {
        format!("microsoft token refresh refused ({}): {}", code, desc)
    }
}

/// AADSTS codes that mean the grant itself is gone: expired, revoked by a password change, or the
/// account needs an interactive sign-in. Throttling, loops and outages (AADSTS50196, 90033, ...)
/// are not here.
const GRANT_GONE_AADSTS: [&str; 8] = [
    "aadsts70000",
    "aadsts70008",
    "aadsts700082",
    "aadsts700084",
    "aadsts50173",
    "aadsts50076",
    "aadsts50079",
    "aadsts50034",
];

pub(crate) fn grant_gone(text: &str) -> bool {
    let t = text.to_lowercase();
    // A code is followed by ':' or the end, so AADSTS70000 does not match AADSTS700001.
    GRANT_GONE_AADSTS.iter().any(|c| {
        t.match_indices(c)
            .any(|(i, m)| !t[i + m.len()..].starts_with(|ch: char| ch.is_ascii_digit()))
    })
}

/// The Microsoft step of a silent renewal: the stored refresh_token for a Microsoft access token and
/// the rotated refresh_token (the old one when Microsoft keeps it). The Xbox and Minecraft steps
/// follow in `ms_session_refresh`, which keeps the rotated token even if they fail.
pub(crate) async fn ms_refresh_token(refresh_token: &str) -> Result<(String, String), String> {
    let client_id = ms_client_id()?;
    let r = client()
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("client_id", client_id.as_str()),
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token),
            ("scope", "XboxLive.signin offline_access"),
        ])
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    let j: Value = r.json().await.map_err(|e| e.to_string())?;
    let Some(ms_token) = j["access_token"].as_str() else {
        return Err(ms_token_refusal(&j));
    };
    let new_refresh = j["refresh_token"]
        .as_str()
        .filter(|t| !t.is_empty())
        .unwrap_or(refresh_token)
        .to_string();
    Ok((ms_token.to_string(), new_refresh))
}

/// Does the account hold any Minecraft entitlement (a purchase or Game Pass)? Unknown (network or
/// a throttled answer) counts as "has one", so a transient failure never tells an owner to buy the game.
async fn owns_minecraft(mc_token: &str) -> bool {
    let Ok(r) = client()
        .get("https://api.minecraftservices.com/entitlements/mcstore")
        .bearer_auth(mc_token)
        .send()
        .await
    else {
        return true;
    };
    if !r.status().is_success() {
        return true;
    }
    let j: Value = r.json().await.unwrap_or(Value::Null);
    j["items"].as_array().is_none_or(|a| !a.is_empty())
}

/// Profile 404 means one of two different things: the game is not on the account at all, or it is
/// (bought or Game Pass) but the Java profile with a nickname was never created. The fixes differ,
/// and the frontend puts a button on each text (`msFixFor` in state/msLogin.ts keys off the opening).
pub(crate) fn no_profile_text(owns: bool) -> String {
    if owns {
        "На аккаунте нет профиля Java: создай ник на minecraft.net (раздел «Профиль») и повтори вход".into()
    } else {
        "На этом аккаунте Microsoft нет Minecraft Java Edition. Game Pass: активируй Minecraft в приложении Xbox, затем создай профиль на minecraft.net".into()
    }
}

/// XSTS answers refusals with an XErr code; each has a different fix for the user.
fn xsts_error_text(code: Option<u64>) -> String {
    match code {
        Some(2148916233) => "У этого аккаунта Microsoft нет профиля Xbox. Зайди на minecraft.net этим аккаунтом, создай профиль и повтори".into(),
        Some(2148916235) => "Xbox недоступен в стране этого аккаунта".into(),
        Some(2148916236) | Some(2148916237) => "Аккаунту нужна проверка возраста на xbox.com, после неё повтори вход".into(),
        Some(2148916238) => "Детский аккаунт Microsoft: взрослый должен добавить его в семью на account.microsoft.com/family и разрешить онлайн-игру".into(),
        Some(c) => format!("XSTS отказал (код {})", c),
        None => "XSTS отказал (нет Xbox-профиля?)".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    #[tokio::test]
    async fn default_sign_in_preserves_prism_registration() {
        let start = ms_device_start().await.unwrap();
        let uri = url::Url::parse(start["verification_uri"].as_str().unwrap()).unwrap();
        let pairs = uri.query_pairs().collect::<HashMap<_, _>>();
        assert_eq!(uri.host_str(), Some("login.microsoftonline.com"));
        assert_eq!(pairs["client_id"], ms_client_id().unwrap());
        if ["NYX_MS_CLIENT_ID", "ADEQUATE_MS_CLIENT_ID"]
            .iter()
            .all(|n| std::env::var(n).unwrap_or_default().trim().is_empty())
            && option_env!("NYX_MS_CLIENT_ID").is_none()
            && option_env!("ADEQUATE_MS_CLIENT_ID").is_none()
        {
            assert_eq!(pairs["client_id"], PRISM_CLIENT_ID);
            assert!(pairs["redirect_uri"].starts_with("http://127.0.0.1:"));
        }
        assert_eq!(pairs["code_challenge_method"], "S256");
        assert!(!pairs.contains_key("client_secret"));
    }

    #[test]
    fn redirect_uses_the_registered_desktop_host_and_ephemeral_port() {
        assert_eq!(
            browser_redirect(&configured_client("nyx"), 47123),
            "http://localhost:47123/"
        );
        assert_eq!(
            browser_redirect(PRISM_CLIENT_ID, 49100),
            "http://127.0.0.1:49100/"
        );
    }

    #[tokio::test]
    async fn browser_callback_keeps_the_code_for_the_poll() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let state = "browser-test-state";
        browser_flows().lock().unwrap().insert(
            state.into(),
            BrowserFlow {
                verifier: "verifier".into(),
                redirect_uri: "http://localhost/".into(),
                code: None,
                at: Instant::now(),
            },
        );
        tokio::spawn(serve_callback(listener, state.into()));
        let mut stream = tokio::net::TcpStream::connect(("127.0.0.1", port))
            .await
            .unwrap();
        stream
            .write_all(
                b"GET /?code=the-code&state=browser-test-state HTTP/1.1\r\nHost: localhost\r\n\r\n",
            )
            .await
            .unwrap();
        let mut reply = Vec::new();
        stream.read_to_end(&mut reply).await.unwrap();
        assert!(String::from_utf8_lossy(&reply).contains("200 OK"));
        assert!(String::from_utf8_lossy(&reply).contains("Ответ Microsoft получен"));
        let flows = browser_flows().lock().unwrap();
        let code = flows.get(state).unwrap().code.as_ref().unwrap();
        assert_eq!(code.as_ref().unwrap(), "the-code");
        drop(flows);
        browser_flows().lock().unwrap().remove(state);
    }

    #[test]
    fn pkce_challenge_matches_the_rfc_example() {
        assert_eq!(
            code_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        );
    }

    #[tokio::test]
    async fn device_code_is_redeemed_once_across_retries() {
        let redeems = AtomicUsize::new(0);
        let redeem = |_: String| {
            redeems.fetch_add(1, Ordering::SeqCst);
            async { Ok(Some(("ms-access".to_string(), "ms-refresh".to_string()))) }
        };

        let first = device_login("dc-retry", redeem, |_| async {
            Err::<Value, _>("нет связи (xboxlive)".to_string())
        })
        .await;
        assert!(
            first.is_err(),
            "a failed Xbox chain must reach the UI as an error"
        );

        let second = device_login("dc-retry", redeem, |token| async move {
            assert_eq!(
                token, "ms-access",
                "the retry must reuse the token Microsoft already issued for this code"
            );
            Ok(serde_json::json!({"status":"ok","nick":"Steve"}))
        })
        .await
        .expect("the retry after a network failure must finish the login");

        assert_eq!(
            redeems.load(Ordering::SeqCst),
            1,
            "Microsoft refuses a second use of a device code with AADSTS70000, so a retry must not redeem it again",
        );
        assert_eq!(second["status"], "ok");
        assert_eq!(
            second["refresh_token"], "ms-refresh",
            "the refresh token must survive the retry"
        );
    }

    #[tokio::test]
    async fn pending_code_is_not_remembered() {
        let pending = device_login(
            "dc-pending",
            |_| async { Ok(None) },
            |_| async { panic!("no chain before sign-in") },
        )
        .await;
        assert_eq!(pending.unwrap()["status"], "pending");

        let redeemed = AtomicUsize::new(0);
        let done = device_login(
            "dc-pending",
            |_| {
                redeemed.fetch_add(1, Ordering::SeqCst);
                async { Ok(Some(("a".to_string(), String::new()))) }
            },
            |_| async { Ok(serde_json::json!({"status":"ok"})) },
        )
        .await;
        assert_eq!(done.unwrap()["status"], "ok");
        assert_eq!(
            redeemed.load(Ordering::SeqCst),
            1,
            "a pending answer must not stop the next poll from asking Microsoft"
        );
    }
}
