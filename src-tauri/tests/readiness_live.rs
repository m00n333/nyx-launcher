// Run only with XDG_DATA_HOME pointing to an empty temporary test directory.
#[cfg(target_os = "linux")]
#[tokio::test]
#[ignore = "uses Modrinth and requires isolated XDG_DATA_HOME"]
async fn readiness_installs_fabric_api_once() {
    use nyx_launcher_lib::engine;
    use std::io::Write;
    let root = std::path::PathBuf::from(std::env::var_os("XDG_DATA_HOME").unwrap());
    assert!(root
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("nyx-readiness-"));
    assert_eq!(engine::data_dir().parent(), Some(root.as_path()));
    assert!(!engine::data_dir().exists());
    let name = "Nyx QA";
    let dir = engine::profile_dir(name).join("mods");
    assert!(dir.starts_with(&root));
    std::fs::create_dir_all(&dir).unwrap();
    engine::save_profiles(&[engine::Profile {
        name: name.into(),
        loader: Some("fabric".into()),
        version: "1.21.4".into(),
        fabric: true,
        loader_version: None,
        icon: None,
    }])
    .unwrap();
    let mut jar = zip::ZipWriter::new(std::fs::File::create(dir.join("probe.jar")).unwrap());
    jar.start_file("fabric.mod.json", zip::write::SimpleFileOptions::default())
        .unwrap();
    jar.write_all(br#"{"schemaVersion":1,"id":"nyx_probe","version":"1.0.0","name":"Probe","depends":{"fabric-api":"*","minecraft":"1.21.4"}}"#).unwrap();
    jar.finish().unwrap();
    let scan = |repair| async move {
        serde_json::to_value(engine::check_build(name, repair).await.unwrap()).unwrap()
    };
    let before = scan(false).await;
    assert_eq!(before["issues"][0]["need"], "fabric-api", "{before}");
    assert_eq!(dir.read_dir().unwrap().count(), 1);
    let settings = engine::profile_dir(name).join("millida-settings.json");
    std::fs::write(&settings, br#"{"authorLocked":true}"#).unwrap();
    let locked = scan(true).await;
    assert_eq!(locked["locked"], true);
    assert_eq!(locked["installed"], serde_json::json!([]));
    assert_eq!(dir.read_dir().unwrap().count(), 1);
    std::fs::write(&settings, b"{}").unwrap();
    let after = scan(true).await;
    assert_eq!(after["installed"].as_array().unwrap().len(), 1, "{after}");
    assert_eq!(after["checked"], 2, "{after}");
    assert_eq!(after["issues"], serde_json::json!([]), "{after}");
    let again = scan(true).await;
    assert_eq!(again["installed"], serde_json::json!([]));
    assert_eq!(again["issues"], serde_json::json!([]));
    assert_eq!(dir.read_dir().unwrap().count(), 2);
}
