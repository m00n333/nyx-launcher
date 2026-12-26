use crate::{
    engine::{launch_nick, Auth, ResolvedAuth},
    secrets,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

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
    client_token: String,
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

async fn request(method: &str, body: Value) -> Result<reqwest::Response, String> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|_| NETWORK)?
        .post(format!("https://authserver.ely.by/auth/{method}"))
        .json(&body)
        .send()
        .await
        .map_err(|_| NETWORK.into())
}

pub async fn ely_login(username: String, password: String, code: String) -> Result<Value, String> {
    let mut bytes = [0u8; 16];
    getrandom::getrandom(&mut bytes).map_err(|_| NETWORK)?;
    let client = format!("{:032x}", u128::from_be_bytes(bytes));
    let password = if code.is_empty() {
        password
    } else {
        format!("{password}:{code}")
    };
    let response = request(
        "authenticate",
        json!({"username":username.trim(),"password":password,"clientToken":client}),
    )
    .await?;
    if matches!(response.status().as_u16(), 400 | 401 | 403) {
        let err = response.json::<Value>().await.unwrap_or_default();
        return Err(
            if err["errorMessage"] == "Account protected with two factor auth." {
                "Введи код 2FA"
            } else {
                "Проверь логин, пароль и код 2FA"
            }
            .into(),
        );
    }
    if !response.status().is_success() {
        return Err(NETWORK.into());
    }
    let session: Session = response.json().await.map_err(|_| INVALID)?;
    if session.client_token != client {
        return Err(INVALID.into());
    }
    let account = session.account()?;
    secrets::set_many(vec![(
        format!("ely:ely-{}", session.selected_profile.id),
        serde_json::to_string(&session).map_err(|_| INVALID)?,
    )])?;
    Ok(account)
}

pub async fn resolve_ely(id: &str) -> Result<ResolvedAuth, String> {
    let raw = secrets::get(&format!("ely:{id}")).ok_or(INVALID)?;
    let session: Session = serde_json::from_str(&raw).map_err(|_| INVALID)?;
    if session.account()?["id"] != id {
        return Err(INVALID.into());
    }
    let status = request("validate", json!({"accessToken":session.access_token}))
        .await?
        .status();
    if !status.is_success() {
        return Err(if matches!(status.as_u16(), 400 | 401 | 403) {
            INVALID
        } else {
            NETWORK
        }
        .into());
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
