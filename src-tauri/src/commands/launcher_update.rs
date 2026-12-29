//! Stable Nyx releases only. IPC never accepts URLs, package paths or installer arguments.
use crate::engine;
use base64::{engine::general_purpose::STANDARD, Engine};
use semver::Version;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::Mutex;

const RELEASES: &str = "https://github.com/m00n333/nyx-launcher/releases/download";
const LIMIT: usize = 350 * 1024 * 1024;

#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Option<tempfile::NamedTempFile>)>>);

impl Pending {
    pub(super) fn busy(&self) -> bool {
        self.0.try_lock().is_err()
    }
}

fn target() -> Result<&'static str, &'static str> {
    #[cfg(target_os = "linux")]
    {
        use tauri::utils::{config::BundleType, platform::bundle_type};
        if std::env::consts::ARCH != "x86_64" {
            return Err("unsupported");
        }
        match bundle_type() {
            Some(BundleType::AppImage) => Ok("linux-x86_64-appimage"),
            Some(BundleType::Deb) => Ok("linux-x86_64-deb"),
            Some(BundleType::Rpm) => Ok("linux-x86_64-rpm"),
            Some(BundleType::Pacman) => Ok("linux-x86_64-arch"),
            None if option_env!("NYX_PACKAGE") == Some("arch") => Ok("linux-x86_64-arch"),
            _ => Err("unsupported"),
        }
    }
    #[cfg(not(target_os = "linux"))]
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("windows", "x86_64") => Ok("windows-x86_64"),
        ("macos", "aarch64") => Ok("darwin-aarch64"),
        ("macos", "x86_64") => Ok("darwin-x86_64"),
        _ => Err("unsupported"),
    }
}

fn newer(current: &Version, next: &Version) -> bool {
    next.pre.is_empty() && next.build.is_empty() && next > current
}

fn filename(target: &str, version: &str) -> Result<String, &'static str> {
    Ok(match target {
        "linux-x86_64-arch" => format!("nyx-launcher-{version}-1-x86_64.pkg.tar.zst"),
        "linux-x86_64-deb" => format!("Nyx-Launcher_{version}_amd64.deb"),
        "linux-x86_64-rpm" => format!("Nyx-Launcher-{version}-1.x86_64.rpm"),
        "linux-x86_64-appimage" => format!("Nyx-Launcher_{version}_amd64.AppImage"),
        "windows-x86_64" => format!("Nyx-Launcher_{version}_x64-setup.exe"),
        "darwin-x86_64" => format!("Nyx-Launcher_{version}_x64.app.tar.gz"),
        "darwin-aarch64" => format!("Nyx-Launcher_{version}_aarch64.app.tar.gz"),
        _ => return Err("unsupported"),
    })
}

// The plugin verifies the signed version and the bytes. Also bind the signed
// filename to the selected package so assets of one release cannot be swapped.
fn matches_asset(target: &str, version: &str, url: &str, signature: &str) -> bool {
    let Ok(name) = filename(target, version) else {
        return false;
    };
    if url != format!("{RELEASES}/v{version}/{name}") {
        return false;
    }
    let Ok(raw) = STANDARD.decode(signature.trim()) else {
        return false;
    };
    let Ok(text) = std::str::from_utf8(&raw) else {
        return false;
    };
    text.lines().nth(2).is_some_and(|line| {
        line.starts_with("trusted comment: ")
            && line
                .split('\t')
                .any(|part| part.strip_prefix("file:") == Some(name.as_str()))
    })
}

#[tauri::command]
pub async fn check_launcher_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<Option<String>, &'static str> {
    let mut state = pending.0.try_lock().map_err(|_| "busy")?;
    let platform = target()?;
    let update = app
        .updater_builder()
        .target(platform)
        .timeout(Duration::from_secs(25))
        .version_comparator(|current, release| newer(&current, &release.version))
        .build()
        .map_err(|_| "unsupported")?
        .check()
        .await
        .map_err(|_| "network")?;
    if let Some(ref u) = update {
        if !matches_asset(platform, &u.version, u.download_url.as_str(), &u.signature) {
            return Err("invalid");
        }
    }
    let version = update.as_ref().map(|u| u.version.clone());
    crate::tray::set_update(version.as_deref());
    *state = update.map(|u| (u, None));
    Ok(version)
}

#[tauri::command]
pub async fn download_launcher_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<(), &'static str> {
    let mut state = pending.0.try_lock().map_err(|_| "busy")?;
    let (update, file) = state.as_mut().ok_or("missing")?;
    if file.is_some() {
        return Ok(());
    }
    let mut response = reqwest::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(1200))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "network")?
        .get(update.download_url.clone())
        .header("User-Agent", concat!("NyxLauncher/", env!("NYX_VERSION")))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| "network")?;
    let size = response.content_length().unwrap_or(0);
    if size > LIMIT as u64 {
        return Err("invalid");
    }
    // Avoid geometric growth and copying the entire installer. Do not trust
    // Content-Length past the existing limit, even for the initial reservation.
    let mut bytes = Vec::new();
    bytes
        .try_reserve_exact(size as usize)
        .map_err(|_| "invalid")?;
    let mut previous = 0;
    while let Some(chunk) = response.chunk().await.map_err(|_| "network")? {
        if bytes.len() + chunk.len() > LIMIT {
            return Err("invalid");
        }
        bytes.extend_from_slice(&chunk);
        if let Some(pct) = (bytes.len() as u64 * 100).checked_div(size) {
            let percent = pct.min(99);
            if percent != previous {
                let _ = app.emit("launcher-download", percent);
                previous = percent;
            }
        }
    }
    let u = update.clone();
    *file = Some(
        tauri::async_runtime::spawn_blocking(move || {
            use std::io::Write;
            u.verify(&bytes).map_err(|_| "invalid")?;
            let name = filename(&u.target, &u.version)?;
            let mut f = tempfile::Builder::new()
                .suffix(&name)
                .tempfile()
                .map_err(|_| "disk")?;
            f.write_all(&bytes).map_err(|_| "disk")?;
            Ok::<_, &'static str>(f)
        })
        .await
        .map_err(|_| "disk")??,
    );
    Ok(())
}

fn idle() -> bool {
    !crate::exiting()
        && !engine::launch_underway()
        && engine::running_games().is_empty()
        && engine::active_jobs().is_empty()
}

fn install(update: Update, file: std::fs::File) -> Result<(), &'static str> {
    use std::io::Read;
    let length = file.metadata().map_err(|_| "disk")?.len();
    if length > LIMIT as u64 {
        return Err("invalid");
    }
    let mut bytes = Vec::new();
    bytes
        .try_reserve_exact(length as usize)
        .map_err(|_| "disk")?;
    file.take(LIMIT as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "disk")?;
    if bytes.len() > LIMIT {
        return Err("invalid");
    }
    update.verify(&bytes).map_err(|_| "invalid")?;
    if !idle() {
        return Err("busy");
    }
    #[cfg(target_os = "linux")]
    {
        let args: &[&str] = match update.target.as_str() {
            "linux-x86_64-arch" => &["/usr/bin/pacman", "-U", "--needed", "--noconfirm"],
            "linux-x86_64-deb" => &["/usr/bin/dpkg", "-i"],
            "linux-x86_64-rpm" => &["/usr/bin/rpm", "-U"],
            "linux-x86_64-appimage" => return update.install(bytes).map_err(|_| "install"),
            _ => return Err("unsupported"),
        };
        // Only polkit may prompt for credentials. No shell, no password in the webview.
        let dir = tempfile::Builder::new()
            .permissions(std::os::unix::fs::PermissionsExt::from_mode(0o700))
            .tempdir()
            .map_err(|_| "disk")?;
        let package = dir.path().join(filename(&update.target, &update.version)?);
        std::fs::write(&package, bytes).map_err(|_| "disk")?;
        let status = std::process::Command::new("/usr/bin/pkexec")
            .args(args)
            .arg(package)
            .status()
            .map_err(|_| "install")?;
        if !status.success() {
            return Err("install");
        }
        Ok(())
    }
    #[cfg(not(target_os = "linux"))]
    update.install(bytes).map_err(|_| "install")
}

#[tauri::command]
pub async fn install_launcher_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<(), &'static str> {
    let state = pending.0.try_lock().map_err(|_| "busy")?;
    let (update, file) = state.as_ref().ok_or("missing")?;
    if !idle() {
        return Err("busy");
    }
    let update = update.clone();
    let file = file
        .as_ref()
        .ok_or("missing")?
        .reopen()
        .map_err(|_| "disk")?;
    tauri::async_runtime::spawn_blocking(move || install(update, file))
        .await
        .map_err(|_| "install")??;
    crate::tray::set_update(None);
    app.request_restart();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Run explicitly on the release directory before publishing. No installer runs.
    #[test]
    #[ignore = "requires NYX_RELEASE_DIR with signed packages"]
    fn signed_release_assets() {
        use minisign_verify::{PublicKey, Signature};
        let dir = std::path::PathBuf::from(std::env::var_os("NYX_RELEASE_DIR").unwrap());
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let config = &conf["plugins"]["updater"];
        assert_eq!(config["requireSignedVersion"], true);
        let decode = |value: &str| String::from_utf8(STANDARD.decode(value).unwrap()).unwrap();
        let key = PublicKey::decode(&decode(config["pubkey"].as_str().unwrap())).unwrap();
        let release: tauri_plugin_updater::RemoteRelease =
            serde_json::from_slice(&std::fs::read(dir.join("latest.json")).unwrap()).unwrap();
        let version = release.version.to_string();
        assert_eq!(version, env!("NYX_VERSION"));
        for platform in [
            "linux-x86_64-arch",
            "linux-x86_64-deb",
            "linux-x86_64-rpm",
            "linux-x86_64-appimage",
            "windows-x86_64",
            "darwin-x86_64",
            "darwin-aarch64",
        ] {
            let name = filename(platform, &version).unwrap();
            let sig = release.signature(platform).unwrap();
            assert!(matches_asset(
                platform,
                &version,
                release.download_url(platform).unwrap().as_str(),
                sig
            ));
            let signature = Signature::decode(&decode(sig)).unwrap();
            let mut bytes = std::fs::read(dir.join(&name)).unwrap();
            key.verify(&bytes, &signature, true).unwrap();
            assert!(signature
                .trusted_comment()
                .split('\t')
                .any(|s| s == format!("version:{version}")));
            bytes[0] ^= 1;
            assert!(key.verify(&bytes, &signature, true).is_err());
            println!("{name}: verified, tampered copy rejected");
        }
    }

    #[test]
    fn stable_upgrades_only() {
        let current = Version::parse("0.1.3").unwrap();
        for value in ["0.1.2", "0.1.3", "0.2.0-beta.1", "0.3.0+dev"] {
            assert!(!newer(&current, &Version::parse(value).unwrap()));
        }
        assert!(newer(&current, &Version::parse("0.1.10").unwrap()));
    }

    #[test]
    fn rejects_wrong_asset_origin_and_platform() {
        let v = "0.1.4";
        let name = filename("linux-x86_64-arch", v).unwrap();
        let sig = STANDARD.encode(format!(
            "comment\nsig\ntrusted comment: timestamp:1\tfile:{name}\tversion:{v}\n"
        ));
        let url = format!("{RELEASES}/v{v}/{name}");
        assert!(matches_asset("linux-x86_64-arch", v, &url, &sig));
        assert!(!matches_asset("linux-x86_64-deb", v, &url, &sig));
        assert!(!matches_asset(
            "linux-x86_64-arch",
            v,
            &url.replace("github.com", "example.org"),
            &sig
        ));
        assert!(!matches_asset("linux-x86_64-arch", v, &url, "invalid"));
        assert!(filename("linux-aarch64-arch", v).is_err());
    }
}
