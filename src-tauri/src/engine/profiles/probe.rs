use crate::engine::*;
use std::{collections::HashMap, fs, path::Path};

fn copy_config(from: &Path, to: &Path, depth: usize) -> std::io::Result<()> {
    if depth == 0 || !from.symlink_metadata()?.is_dir() {
        return Ok(());
    }
    fs::create_dir(to)?;
    for item in fs::read_dir(from)? {
        let item = item?;
        let dest = to.join(item.file_name());
        if item.file_type()?.is_dir() {
            copy_config(&item.path(), &dest, depth - 1)?;
        } else if item.file_type()?.is_file() {
            fs::copy(item.path(), dest)?;
        }
    }
    Ok(())
}

pub type Probe = (Profile, Vec<(String, Vec<String>)>);

pub fn prepare_probe(name: &str) -> Result<Probe, String> {
    let mut profile = load_profiles()
        .into_iter()
        .find(|p| p.name == name)
        .ok_or("Сборка не найдена")?;
    let src = profile_dir(name);
    let mods = src.join("mods");
    if !mods.symlink_metadata().is_ok_and(|m| m.is_dir())
        || running_games().iter().any(|p| p == name)
    {
        return Err("Нужна закрытая сборка с модами".into());
    }
    profile.name = unique_profile_name("Nyx Detective");
    let dest = profile_dir(&profile.name);
    fs::create_dir(&dest).map_err(|e| e.to_string())?;
    // Only remove a directory we just created. Never link to the original files.
    let result = (|| -> Result<Probe, String> {
        let target = dest.join("mods");
        fs::create_dir(&target).map_err(|e| e.to_string())?;
        let mut providers = HashMap::new();
        let mut files = vec![];
        for item in fs::read_dir(mods).map_err(|e| e.to_string())? {
            let item = item.map_err(|e| e.to_string())?;
            let file = item
                .file_name()
                .into_string()
                .map_err(|_| "Некорректное имя мода")?;
            if !item.file_type().map_err(|e| e.to_string())?.is_file()
                || !file.to_ascii_lowercase().ends_with(".jar")
            {
                continue;
            }
            let path = target.join(&file);
            fs::copy(item.path(), &path).map_err(|e| e.to_string())?;
            let meta = read_file_meta(&path, "mod", &file);
            for id in std::iter::once(meta.mod_id)
                .chain(meta.provides)
                .filter(|id| !id.is_empty())
            {
                providers.insert(id, file.clone());
            }
            files.push((file, meta.requires));
        }
        if files.is_empty() {
            return Err("Нет активных модов".into());
        }
        for (_, deps) in &mut files {
            *deps = deps
                .iter()
                .filter_map(|id| providers.get(id).cloned())
                .collect();
        }
        files.sort();
        for dir in ["config", "defaultconfigs", "kubejs", "scripts"] {
            if src.join(dir).exists() {
                copy_config(&src.join(dir), &dest.join(dir), 32).map_err(|e| e.to_string())?;
            }
        }
        let mut all = load_profiles();
        all.retain(|p| profile_dir(&p.name) != dest);
        all.push(profile.clone());
        save_profiles(&all)?;
        Ok((profile, files))
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(dest);
    }
    result
}

#[test]
fn config_is_an_independent_copy_without_links() {
    let tmp = tempfile::tempdir().unwrap();
    let from = tmp.path().join("config");
    let to = tmp.path().join("copy");
    fs::create_dir_all(from.join("sub")).unwrap();
    fs::write(from.join("sub/game.json"), "original").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(tmp.path(), from.join("outside")).unwrap();
    copy_config(&from, &to, 32).unwrap();
    assert!(!to.join("outside").exists());
    fs::write(to.join("sub/game.json"), "changed").unwrap();
    assert_eq!(
        fs::read_to_string(from.join("sub/game.json")).unwrap(),
        "original"
    );
}
