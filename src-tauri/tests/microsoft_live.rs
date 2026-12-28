// Manual smoke test. Never log the callback URI, account identifiers or token data.
use nyx_launcher_lib::engine;

#[tokio::test]
#[ignore = "opens a browser and requires interactive Microsoft consent"]
async fn nyx_microsoft_profile() {
    let flow = engine::ms_device_start().await.expect("loopback listener");
    let uri = url::Url::parse(flow["verification_uri"].as_str().unwrap()).unwrap();
    assert_eq!(uri.host_str(), Some("login.microsoftonline.com"));
    assert_eq!(uri.scheme(), "https");
    assert!(uri
        .query_pairs()
        .any(|(key, value)| key == "client_id" && value == "6e068304-87c0-45b3-abfa-7907d28f23dd"));
    assert!(open::that_detached(uri.as_str()).is_ok());
    println!("Waiting for browser authorization");
    for _ in 0..440 {
        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        match engine::ms_login_poll(flow["device_code"].as_str().unwrap().into()).await {
            Ok(j) if j["status"] == "pending" => continue,
            Ok(j) => {
                assert!(j["status"] == "ok" && j["uuid"].as_str().is_some_and(|s| !s.is_empty()));
                assert!(j.get("token").is_none() && j.get("refresh_token").is_none());
                println!("Minecraft Java profile received");
                return;
            }
            Err(e) => {
                let reason = [
                    "AADSTS50011",
                    "AADSTS7000218",
                    "AADSTS700016",
                    "AADSTS65001",
                    "access_denied",
                    "invalid_grant",
                    "invalid_client",
                    "HTTP 403",
                    "HTTP 401",
                    "HTTP 429",
                    "Xbox Live",
                    "Xbox",
                    "нет Minecraft Java Edition",
                    "профиль на minecraft.net",
                    "Microsoft отказал",
                    "Microsoft не принял",
                    "Серверы Minecraft",
                    "Профиль Minecraft",
                ]
                .into_iter()
                .find(|k| e.contains(k))
                .unwrap_or("unclassified");
                panic!("Login failure: {reason}");
            }
        }
    }
    panic!("Browser authorization timeout");
}
