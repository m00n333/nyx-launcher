// Modpack (profile) commands: create, copy, settings, screenshots, graphics card.
// Files only inside the launcher data folder. JVM arguments from the settings are checked before they are saved.
use crate::engine;

#[tauri::command(async)]
pub fn duplicate_profile(name: String) -> Result<Vec<engine::Profile>, String> {
    engine::duplicate_profile(&name)
}

/// Both fields end up on a JVM command line on every launch, so they are checked
/// here as well as when the command line is built.
#[tauri::command(async)]
pub fn save_profile_settings(
    profile: String,
    jvm_args: String,
    width: u32,
    height: u32,
    java_path: Option<String>,
) -> Result<(), String> {
    if let Some(bad) = engine::rejected_jvm_arg(&jvm_args) {
        let heap = bad.starts_with("-Xmx") || bad.starts_with("-Xms");
        if heap && bad.len() > 4 && bad[4..].bytes().all(|b| b.is_ascii_digit()) {
            return Err(format!("Размер памяти «{}» без единицы: Java прочтёт его в байтах. Пиши -Xmx4G или -Xmx4096M", bad));
        }
        return Err(format!("Аргумент «{}» лаунчер не передаёт Java: можно память (-Xmx, -Xms), известные флаги -XX и безопасные -D", bad));
    }
    let java_path = java_path.map(|p| p.trim().to_string()).unwrap_or_default();
    if !java_path.is_empty() && !engine::java_path_allowed(std::path::Path::new(&java_path)) {
        return Err(engine::java_reject_reason(std::path::Path::new(&java_path)));
    }
    let mut patch = serde_json::Map::new();
    patch.insert("jvmArgs".into(), serde_json::json!(jvm_args));
    patch.insert("width".into(), serde_json::json!(width));
    patch.insert("height".into(), serde_json::json!(height));
    patch.insert("javaPath".into(), serde_json::json!(java_path));
    // An explicit path replaces a pinned version; the empty path means "auto" and
    // must not silently unpin a version the user chose in the same panel.
    if !java_path.is_empty() {
        patch.insert("javaMajor".into(), serde_json::Value::Null);
    }
    engine::merge_settings(&profile, patch);
    Ok(())
}

/// Pins a Java version for one build and installs it. `major` is the only thing
/// the webview may name here, and it is checked against the published list
/// before it reaches an Adoptium URL and a directory name.
#[tauri::command]
pub async fn set_profile_java_major(
    app: tauri::AppHandle,
    profile: String,
    major: Option<u64>,
) -> Result<String, String> {
    let Some(major) = major else {
        let mut patch = serde_json::Map::new();
        patch.insert("javaMajor".into(), serde_json::Value::Null);
        engine::merge_settings(&profile, patch);
        return Ok(String::new());
    };
    let version = engine::ensure_java_major(&app, major).await?;
    let mut patch = serde_json::Map::new();
    patch.insert("javaMajor".into(), serde_json::json!(major));
    patch.insert("javaPath".into(), serde_json::json!(""));
    engine::merge_settings(&profile, patch);
    Ok(version)
}

#[tauri::command(async)]
pub fn load_profile_settings(profile: String) -> serde_json::Value {
    std::fs::read_to_string(engine::profile_dir(&profile).join("millida-settings.json"))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or(serde_json::json!({"jvmArgs":"","width":0,"height":0,"javaPath":""}))
}

#[tauri::command]
pub async fn modpack_versions(slug: String) -> Result<serde_json::Value, String> {
    engine::modpack_versions(slug).await
}

#[tauri::command]
pub async fn update_modpack(
    app: tauri::AppHandle,
    profile: String,
    version_id: String,
) -> Result<engine::Profile, String> {
    engine::snapshot_before_mod_update(&profile, "modpack").await?;
    engine::update_modpack(app, profile, version_id).await
}

#[tauri::command(async)]
pub fn modpack_info(profile: String) -> serde_json::Value {
    engine::modpack_info(&profile)
}

#[tauri::command(async)]
// Deletes a whole modpack when the user clicks. The path is built from the profile name inside the data folder.
pub fn delete_profile(name: String) -> Result<Vec<engine::Profile>, String> {
    engine::delete_profile(&name)
}

#[tauri::command(async)]
pub fn rename_profile(name: String, new_name: String) -> Result<Vec<engine::Profile>, String> {
    let nn = new_name.trim().to_string();
    if nn.is_empty() {
        return Err("Имя не может быть пустым".into());
    }
    let mut all = engine::load_profiles();
    if nn == name {
        return Ok(all);
    }
    if !all.iter().any(|p| p.name == name) {
        return Err("Сборка не найдена".into());
    }
    if all.iter().any(|p| p.name == nn) {
        return Err("Сборка с таким именем уже есть".into());
    }
    let old_dir = engine::profile_dir(&name);
    let new_dir = engine::profile_dir(&nn);
    if old_dir != new_dir {
        if new_dir.exists() {
            return Err("Папка с таким именем уже занята — выбери другое".into());
        }
        if old_dir.exists() {
            std::fs::rename(&old_dir, &new_dir).map_err(|e| e.to_string())?;
        }
    }
    for p in all.iter_mut() {
        if p.name == name {
            p.name = nn.clone();
        }
    }
    engine::save_profiles(&all)?;
    engine::rename_profile_group(&name, &nn);
    Ok(all)
}

/// The version and the loader build become folder and file names under
/// versions/ and parts of download URLs, so the webview cannot name them freely.
fn check_version_and_loader(
    version: &str,
    loader: &str,
    loader_version: Option<&str>,
) -> Result<(), String> {
    engine::check_version_id(version)?;
    if ![
        "vanilla",
        "fabric",
        "quilt",
        "forge",
        "neoforge",
        "legacyfabric",
    ]
    .contains(&loader)
    {
        return Err(format!(
            "Неизвестный загрузчик «{}»",
            loader.chars().take(32).collect::<String>()
        ));
    }
    if let Some(lv) = loader_version.map(str::trim).filter(|v| !v.is_empty()) {
        engine::check_loader_version(lv)?;
    }
    Ok(())
}

/// The loader itself is installed on the next launch.
#[tauri::command(async)]
pub fn set_profile_loader(
    name: String,
    version: String,
    loader: String,
    loader_version: Option<String>,
) -> Result<Vec<engine::Profile>, String> {
    check_version_and_loader(&version, &loader, loader_version.as_deref())?;
    let mut all = engine::load_profiles();
    let p = all
        .iter_mut()
        .find(|p| p.name == name)
        .ok_or("Сборка не найдена")?;
    p.version = version;
    p.fabric = loader == "fabric";
    p.loader = Some(loader);
    // empty means "recommended build": a manual change drops whatever a modpack pinned
    p.loader_version = loader_version.filter(|v| !v.trim().is_empty());
    engine::save_profiles(&all)?;
    Ok(all)
}

#[tauri::command]
pub fn open_profile_folder(name: String) {
    engine::open_profile_folder(&name);
}

#[tauri::command(async)]
pub fn list_profiles() -> Vec<engine::Profile> {
    engine::load_profiles()
}

#[tauri::command(async)]
pub fn create_profile(
    name: String,
    version: String,
    fabric: bool,
    loader: Option<String>,
    loader_version: Option<String>,
    icon: Option<String>,
) -> Result<engine::Profile, String> {
    let mut all = engine::load_profiles();
    let lid = loader.unwrap_or_else(|| {
        if fabric {
            "fabric".into()
        } else {
            "vanilla".into()
        }
    });
    check_version_and_loader(&version, &lid, loader_version.as_deref())?;
    let fab = lid == "fabric";
    let pinned = loader_version
        .filter(|v| !v.trim().is_empty())
        .filter(|_| lid != "vanilla");
    // a repeated name must not overwrite the existing build or share its folder
    let prof = engine::Profile {
        name: engine::unique_profile_name(&name),
        version,
        fabric: fab,
        loader: Some(lid),
        loader_version: pinned,
        icon,
    };
    all.insert(0, prof.clone());
    engine::save_profiles(&all)?;
    Ok(prof)
}

#[tauri::command]
pub async fn launch_profile(
    app: tauri::AppHandle,
    profile: String,
    nick: String,
    ram_mb: u32,
    auth: Option<engine::AuthArgs>,
    prep_ms: Option<u64>,
) -> Result<String, String> {
    // A running build only needs its window raised: no sign-in round trip for that.
    if let Some(outcome) = engine::bring_running_forward(&profile, false) {
        return Ok(outcome);
    }
    engine::note_launch_prep(&profile, prep_ms);
    // Tauri moves a command's future across the main thread's 1 MB stack before it reaches a worker; the launch
    // pipeline's future is big enough that a few of those copies overflowed it (0xc00000fd on «Играть»).
    engine::begin_launch()
        .run(Box::pin(async move {
            let mut p = engine::load_profiles()
                .into_iter()
                .find(|x| x.name == profile)
                .unwrap_or(engine::Profile {
                    name: "default".into(),
                    version: "latest".into(),
                    fabric: false,
                    loader: Some("vanilla".into()),
                    loader_version: None,
                    icon: None,
                });
            engine::mend_profile_version(&mut p)?;
            // The account becomes a session next to the install, not before it.
            engine::launch_with_account(app, p.version, nick, p.fabric, ram_mb, p.name, auth).await
        }))
        .await
}

#[tauri::command]
pub async fn install_modpack_version(
    app: tauri::AppHandle,
    slug: String,
    version_id: String,
) -> Result<engine::Profile, String> {
    engine::install_modpack_ver(app, slug, Some(version_id), None).await
}

#[tauri::command]
pub async fn transfer_import(
    app: tauri::AppHandle,
    folder: bool,
) -> Result<engine::Profile, String> {
    if !folder {
        return engine::import_pack_file(app, None).await;
    }
    let path = engine::pick_folder(engine::dialog())
        .await
        .ok_or("Отменено")?;
    engine::import_pack_path(app, path).await
}

#[tauri::command]
pub async fn transfer_export(profile: String) -> Result<(), String> {
    let p = engine::load_profiles()
        .into_iter()
        .find(|p| p.name == profile)
        .ok_or("Сборка не найдена")?;
    let dest = engine::save_file(
        engine::dialog()
            .add_filter("Modrinth", &["mrpack"])
            .set_file_name(format!(
                "{}.mrpack",
                engine::export_file_stem(&profile, &profile)
            )),
    )
    .await
    .ok_or("Отменено")?;
    if !dest
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("mrpack"))
    {
        return Err("Выбери файл .mrpack".into());
    }
    let loader = if p.loader_id() == "vanilla" {
        None
    } else {
        engine::export_loader_build(&profile).await
    };
    tauri::async_runtime::spawn_blocking(move || {
        let parent = dest.parent().ok_or("Выбери папку для экспорта")?;
        if parent
            .canonicalize()
            .map_err(|e| e.to_string())?
            .starts_with(
                engine::profile_dir(&profile)
                    .canonicalize()
                    .map_err(|e| e.to_string())?,
            )
        {
            return Err("Сохрани архив вне папки сборки".to_string());
        }
        let temp = tempfile::NamedTempFile::new_in(parent)
            .map_err(|e| e.to_string())?
            .into_temp_path();
        engine::export_mrpack(
            profile.clone(),
            temp.to_str().ok_or("Неверный путь")?.to_owned(),
            profile,
            "1.0.0".into(),
            String::new(),
            loader,
        )?;
        temp.persist(dest).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(())
}

#[tauri::command(async)]
pub fn prepare_mod_probe(name: String) -> Result<engine::Probe, String> {
    engine::prepare_probe(&name)
}

#[tauri::command]
pub fn release_game_window(app: tauri::AppHandle, profile: String) {
    use tauri::Manager;
    // A very short-lived JVM can already have exited during the launch animation.
    if engine::running_games().contains(&profile)
        && !app.state::<super::launcher_update::Pending>().busy()
    {
        crate::background::unload(&app, crate::background::Reason::Game, None, None);
    }
}
