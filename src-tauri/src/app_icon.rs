// Changes the launcher icon: in the window, the taskbar, the Dock and on shortcuts.
// macOS: the Dock icon and the icon of the .app itself, the executable is not changed. Windows: Desktop and Start menu shortcuts that point to our .exe.
// No network. The icons are built into the binary (include_bytes). Shortcuts of other programs are not touched.
//! Иконка приложения: окно, панель задач, Dock — сразу, и ярлыки/бандл — чтобы
//! выбор было видно и при закрытом лаунчере.
//!
//! - macOS: Dock в рантайме (`setApplicationIconImage`) + своя иконка бандла
//!   `.app` через `NSWorkspace.setIcon:forFile:` (Finder и Dock у закрытого
//!   приложения). Пишет `Icon\r` и FinderInfo в корень бандла: исполняемый файл
//!   и подпись Mach-O не меняются (`codesign --verify --deep` проходит, строгая
//!   проверка ругается на FinderInfo — проверено 06.10.2026). Обновление
//!   заменяет бандл целиком, выбор возвращается на следующем старте.
//! - Windows: иконка окна и панели задач + ярлыки «Рабочий стол» и «Пуск»,
//!   которые ведут на наш .exe (`IShellLinkW::SetIconLocation` на копию .ico
//!   в данных приложения). Сам .exe не трогаем — подпись цела.
//! - Linux: окно + иконка в `~/.local/share/icons/hicolor` и `Icon=` в
//!   `~/.local/share/applications/nyx-launcher.desktop`.
//!
//! Выбор хранит интерфейс и присылает его при каждом запуске: для своих
//! вариантов — id и PNG в base64, для штатной иконки — `default` без данных.
use base64::Engine as _;
use tauri::image::Image;
use tauri::AppHandle;

/// Допустимый id иконки: он попадает в имя файла, поэтому только безопасные символы.
fn validate_icon_id(id: &str) -> Result<(), String> {
    if id.is_empty()
        || id.len() > 48
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(format!("Недопустимый идентификатор иконки: {id}"));
    }
    Ok(())
}

/// PNG из base64 (можно с data-URL-префиксом). Проверяем сигнатуру и размеры,
/// чтобы в окно и в файлы попал именно корректный PNG.
fn decode_upload(png_base64: &str) -> Result<Vec<u8>, String> {
    let raw = png_base64.trim();
    let payload = if raw.starts_with("data:") {
        raw.split_once(',')
            .map(|(_, tail)| tail)
            .ok_or_else(|| "Повреждённые данные иконки".to_string())?
    } else {
        raw
    };
    if payload.len() > 4_000_000 {
        return Err("Файл иконки слишком большой".to_string());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload.as_bytes())
        .map_err(|_| "Не удалось прочитать изображение иконки".to_string())?;
    if bytes.len() > 2_500_000 {
        return Err("Файл иконки слишком большой".to_string());
    }
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Иконка должна быть в формате PNG".to_string());
    }
    let rgba = image::load_from_memory_with_format(&bytes, image::ImageFormat::Png)
        .map_err(|_| "Не удалось декодировать PNG иконки".to_string())?
        .to_rgba8();
    let (w, h) = rgba.dimensions();
    if w == 0 || h == 0 || w > 1024 || h > 1024 {
        return Err("Слишком большой размер иконки (максимум 1024×1024)".to_string());
    }
    Ok(bytes)
}

#[cfg_attr(target_os = "macos", allow(dead_code))]
fn decode(png: &[u8]) -> Result<Image<'static>, String> {
    let rgba = image::load_from_memory_with_format(png, image::ImageFormat::Png)
        .map_err(|e| e.to_string())?
        .to_rgba8();
    let (w, h) = rgba.dimensions();
    Ok(Image::new_owned(rgba.into_raw(), w, h))
}

/// Папка с копиями иконок для ярлыков (Windows .ico, Linux .png).
#[cfg(not(target_os = "macos"))]
fn icon_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("app-icons");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[cfg(not(target_os = "macos"))]
fn apply(app: &AppHandle, id: &str, png: Option<Vec<u8>>) -> Result<(), String> {
    use tauri::Manager;
    let icon = match png.as_deref() {
        Some(bytes) => Some(decode(bytes)?),
        None => app.default_window_icon().cloned(),
    };
    for (_, window) in app.webview_windows() {
        window
            .set_icon(icon.clone().ok_or("no default icon")?)
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        // На Linux запись занимает миллисекунды; делаем синхронно, чтобы ошибки
        // доходили до интерфейса и быстрые переключения не обгоняли друг друга.
        let dir = icon_dir(app)?;
        let changed = shortcuts::apply(&dir, id, png.as_deref())?;
        if changed {
            shortcuts::request_shell_refresh();
        }
    }
    #[cfg(not(target_os = "linux"))]
    {
        // Ярлыки — в фоне: COM и диск не держат окно, ошибка ярлыка не ломает окно.
        let dir = icon_dir(app);
        let id = id.to_string();
        std::thread::spawn(move || {
            let res = dir.and_then(|d| shortcuts::apply(&d, &id, png.as_deref()));
            if let Err(e) = res {
                eprintln!("[app_icon] shortcuts: {e}");
            }
        });
    }
    Ok(())
}

/// `set_icon` не меняет Dock на macOS (tauri#2985), поэтому зовём AppKit сами.
#[cfg(target_os = "macos")]
fn apply(app: &AppHandle, _id: &str, png: Option<Vec<u8>>) -> Result<(), String> {
    app.run_on_main_thread(move || {
        use objc2::{AllocAnyThread, MainThreadMarker};
        use objc2_app_kit::{NSApplication, NSImage, NSWorkspace, NSWorkspaceIconCreationOptions};
        use objc2_foundation::{NSBundle, NSData};
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let ns_app = NSApplication::sharedApplication(mtm);
        let img = png
            .as_deref()
            .and_then(|bytes| NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(bytes)));
        // unsafe: Cocoa call, sets the Dock icon.
        unsafe { ns_app.setApplicationIconImage(img.as_deref()) };
        // Иконка самого бандла — видна в Finder и в Dock, когда лаунчер закрыт.
        // Только у настоящего .app (не у dev-бинарника); нет прав на запись — пропускаем.
        let bundle = NSBundle::mainBundle().bundlePath();
        if bundle.to_string().ends_with(".app") {
            let ok = NSWorkspace::sharedWorkspace().setIcon_forFile_options(
                img.as_deref(),
                &bundle,
                NSWorkspaceIconCreationOptions(0),
            );
            if !ok {
                eprintln!("[app_icon] bundle icon not written: {bundle}");
            }
        }
    })
    .map_err(|e| e.to_string())
}

#[cfg(windows)]
mod shortcuts {
    use std::path::{Path, PathBuf};
    use windows::core::{Interface, HSTRING};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READWRITE,
    };
    use windows::Win32::UI::Shell::{
        FOLDERID_CommonPrograms, FOLDERID_Desktop, FOLDERID_Programs, FOLDERID_PublicDesktop,
        IShellLinkW, SHChangeNotify, SHGetKnownFolderPath, ShellLink, KF_FLAG_DEFAULT,
        SHCNE_ASSOCCHANGED, SHCNF_IDLIST,
    };

    const ICO: &[(&str, &[u8])] = &[
        ("spark", include_bytes!("../icons/alt/spark/icon.ico")),
        ("flame", include_bytes!("../icons/alt/flame/icon.ico")),
        ("amethyst", include_bytes!("../icons/alt/amethyst/icon.ico")),
        ("legend", include_bytes!("../icons/alt/legend/icon.ico")),
        ("gold", include_bytes!("../icons/alt/gold/icon.ico")),
        ("diamond", include_bytes!("../icons/alt/diamond/icon.ico")),
        ("emerald", include_bytes!("../icons/alt/emerald/icon.ico")),
        ("quartz", include_bytes!("../icons/alt/quartz/icon.ico")),
        ("obsidian", include_bytes!("../icons/alt/obsidian/icon.ico")),
    ];

    fn known(id: &windows::core::GUID) -> Option<PathBuf> {
        // unsafe: Windows system call, asks for the path to the Desktop and the Start menu.
        unsafe {
            let p = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
            let out = p.to_string().ok().map(PathBuf::from);
            CoTaskMemFree(Some(p.0 as _));
            out
        }
    }

    /// .lnk в папке (и на уровень глубже — папка в «Пуске»).
    fn links(dir: &Path, depth: u8, out: &mut Vec<PathBuf>) {
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() && depth > 0 {
                links(&p, depth - 1, out);
            } else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lnk")) {
                out.push(p);
            }
        }
    }

    pub fn apply(dir: &Path, id: &str, png: Option<&[u8]>) -> Result<(), String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let icon: PathBuf = match png.and(ICO.iter().find(|(k, _)| *k == id)) {
            Some((k, bytes)) => {
                // Своё имя на каждую иконку: кэш иконок Windows держится за путь.
                let p = dir.join(format!("{k}.ico"));
                if std::fs::read(&p).ok().as_deref() != Some(*bytes) {
                    std::fs::write(&p, bytes).map_err(|e| e.to_string())?;
                }
                p
            }
            None => exe.clone(),
        };
        let mut found = Vec::new();
        for f in [
            FOLDERID_Desktop,
            FOLDERID_PublicDesktop,
            FOLDERID_Programs,
            FOLDERID_CommonPrograms,
        ] {
            if let Some(d) = known(&f) {
                links(&d, 1, &mut found);
            }
        }
        let exe_l = exe.to_string_lossy().to_lowercase();
        // unsafe: Windows COM. Opens the .lnk files it found and changes the icon only on those that point to our .exe (paths are compared below).
        unsafe {
            let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let mut changed = 0;
            for lnk in found {
                let Ok(link) =
                    CoCreateInstance::<_, IShellLinkW>(&ShellLink, None, CLSCTX_INPROC_SERVER)
                else {
                    continue;
                };
                let Ok(file) = link.cast::<IPersistFile>() else {
                    continue;
                };
                let path = HSTRING::from(lnk.as_os_str());
                if file.Load(&path, STGM_READWRITE).is_err() {
                    continue;
                }
                let mut buf = [0u16; 1024];
                if link.GetPath(&mut buf, std::ptr::null_mut(), 0).is_err() {
                    continue;
                }
                let n = buf.iter().position(|c| *c == 0).unwrap_or(buf.len());
                if String::from_utf16_lossy(&buf[..n]).to_lowercase() != exe_l {
                    continue; // чужой ярлык
                }
                // Общие ярлыки без прав администратора не сохранятся — это нормально.
                if link
                    .SetIconLocation(&HSTRING::from(icon.as_os_str()), 0)
                    .is_ok()
                    && file.Save(&path, true).is_ok()
                {
                    changed += 1;
                }
            }
            if changed > 0 {
                SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
            }
            if init.is_ok() {
                CoUninitialize();
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod shortcuts {
    use std::io::Cursor;
    use std::path::{Path, PathBuf};
    use std::process::{Command, Stdio};

    use serde::{Deserialize, Serialize};

    const DESKTOP: &str = "nyx-launcher.desktop";
    const ICON_NAME: &str = "nyx-launcher";
    const MANAGED: &str = "# Managed by Nyx Launcher";
    const SIZES: &[(&str, u32)] = &[
        ("32x32", 32),
        ("48x48", 48),
        ("64x64", 64),
        ("128x128", 128),
        ("256x256", 256),
        ("512x512", 512),
    ];
    const THEME_SIZES: &[u32] = &[32, 48, 64, 128, 256, 512];

    #[derive(Serialize, Deserialize, Default)]
    struct ManagedThemes {
        themes: Vec<ManagedTheme>,
    }

    #[derive(Serialize, Deserialize, Clone)]
    struct ManagedTheme {
        name: String,
        index_created: bool,
        icon_dirs: Vec<String>,
    }

    fn data_home() -> Option<PathBuf> {
        std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .filter(|p| p.is_absolute())
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")))
    }

    fn config_home() -> Option<PathBuf> {
        std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .filter(|p| p.is_absolute())
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
    }

    fn user_entry() -> Option<PathBuf> {
        Some(data_home()?.join("applications").join(DESKTOP))
    }

    fn hicolor_dir() -> Option<PathBuf> {
        Some(data_home()?.join("icons").join("hicolor"))
    }

    fn theme_root(theme: &str) -> Option<PathBuf> {
        Some(data_home()?.join("icons").join(theme))
    }

    fn system_entry() -> Option<PathBuf> {
        let dirs = std::env::var("XDG_DATA_DIRS")
            .unwrap_or_else(|_| "/usr/local/share:/usr/share".to_string());
        dirs.split(':')
            .filter(|s| !s.is_empty())
            .map(|d| PathBuf::from(d).join("applications").join(DESKTOP))
            .find(|p| p.is_file())
    }

    fn system_data_dirs() -> Vec<PathBuf> {
        let raw = std::env::var("XDG_DATA_DIRS")
            .unwrap_or_else(|_| "/usr/local/share:/usr/share".to_string());
        let mut out: Vec<PathBuf> = raw
            .split(':')
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .collect();
        let usr = PathBuf::from("/usr/share");
        if !out.contains(&usr) {
            out.push(usr);
        }
        out
    }

    fn safe_theme_name(name: &str) -> bool {
        !name.is_empty()
            && name.len() <= 64
            && name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.')
    }

    /// Активная тема иконок Qt (qt6ct / KDE). Breeze и подобные темы имеют
    /// приоритет над hicolor, и без записи в них Qt показывает системную иконку.
    fn active_qt_theme() -> Option<String> {
        let cfg = config_home()?;
        if let Ok(text) = std::fs::read_to_string(cfg.join("qt6ct/qt6ct.conf")) {
            for line in text.lines() {
                if let Some(v) = line.trim().strip_prefix("icon_theme=") {
                    let v = v.trim();
                    if !v.is_empty() && v != "hicolor" && safe_theme_name(v) {
                        return Some(v.to_string());
                    }
                }
            }
        }
        if let Ok(text) = std::fs::read_to_string(cfg.join("kdeglobals")) {
            let mut in_icons = false;
            for line in text.lines() {
                let t = line.trim();
                if t.starts_with('[') {
                    in_icons = t == "[Icons]";
                    continue;
                }
                if in_icons {
                    if let Some(v) = t.strip_prefix("Theme=") {
                        let v = v.trim();
                        if !v.is_empty() && v != "hicolor" && safe_theme_name(v) {
                            return Some(v.to_string());
                        }
                    }
                }
            }
        }
        None
    }

    fn system_theme_index(theme: &str) -> Option<String> {
        for dir in system_data_dirs() {
            let idx = dir.join("icons").join(theme).join("index.theme");
            if let Ok(text) = std::fs::read_to_string(&idx) {
                return Some(text);
            }
        }
        None
    }

    fn parse_ini(text: &str) -> Vec<(String, Vec<(String, String)>)> {
        let mut sections: Vec<(String, Vec<(String, String)>)> = Vec::new();
        let mut current: Option<usize> = None;
        for raw in text.lines() {
            let line = raw.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if line.starts_with('[') && line.ends_with(']') {
                sections.push((line[1..line.len() - 1].to_string(), Vec::new()));
                current = Some(sections.len() - 1);
            } else if let (Some(i), Some((k, v))) = (current, line.split_once('=')) {
                sections[i]
                    .1
                    .push((k.trim().to_string(), v.trim().to_string()));
            }
        }
        sections
    }

    fn ini_get<'a>(section: &'a [(String, String)], key: &str) -> Option<&'a str> {
        section
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.as_str())
    }

    /// Папки приложений из index.theme темы: (размер, относительный путь).
    fn theme_app_dirs(index_text: &str) -> Vec<(u32, String)> {
        let sections = parse_ini(index_text);
        let dirs = sections
            .iter()
            .find(|(n, _)| n == "Icon Theme")
            .and_then(|(_, kv)| ini_get(kv, "Directories"))
            .unwrap_or("");
        let mut out = Vec::new();
        for dir in dirs.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()) {
            let Some((_, kv)) = sections.iter().find(|(n, _)| n == dir) else {
                continue;
            };
            let is_apps =
                ini_get(kv, "Context").is_some_and(|c| c.eq_ignore_ascii_case("Applications"));
            if !is_apps {
                continue;
            }
            let Some(size) = ini_get(kv, "Size").and_then(|s| s.parse::<u32>().ok()) else {
                continue;
            };
            out.push((size, dir.to_string()));
        }
        out
    }

    /// Шаблон пути приложений темы: `apps/{size}` (Breeze) или `{size}x{size}/apps` (hicolor).
    fn app_pattern(app_dirs: &[(u32, String)]) -> Option<String> {
        let (size, dir) = app_dirs.iter().min_by_key(|(s, _)| *s)?;
        let wildcard = format!("{size}x{size}");
        let size_text = size.to_string();
        let segments: Vec<String> = dir
            .split('/')
            .map(|seg| {
                if seg == wildcard {
                    "{size}x{size}".to_string()
                } else if seg == size_text {
                    "{size}".to_string()
                } else {
                    seg.to_string()
                }
            })
            .collect();
        Some(segments.join("/"))
    }

    fn expand_pattern(pattern: &str, size: u32) -> String {
        pattern
            .replace("{size}x{size}", &format!("{size}x{size}"))
            .replace("{size}", &size.to_string())
    }

    fn add_app_dirs_to_index(index: &str, tags: &[String], sizes: &[u32]) -> String {
        let mut lines: Vec<String> = index.lines().map(|s| s.to_string()).collect();
        let parsed = parse_ini(index);
        let existing: Vec<String> = parsed
            .iter()
            .find(|(n, _)| n == "Icon Theme")
            .and_then(|(_, kv)| ini_get(kv, "Directories"))
            .unwrap_or("")
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        let missing: Vec<(String, u32)> = tags
            .iter()
            .cloned()
            .zip(sizes.iter().cloned())
            .filter(|(tag, _)| !existing.contains(tag))
            .collect();
        if missing.is_empty() {
            return index.to_string();
        }
        let mut in_meta = false;
        for line in lines.iter_mut() {
            let t = line.trim().to_string();
            if t.starts_with('[') {
                in_meta = t == "[Icon Theme]";
                continue;
            }
            if in_meta {
                if let Some(rest) = t.strip_prefix("Directories=") {
                    let mut new_line = format!("Directories={}", rest.trim_end_matches(','));
                    for (tag, _) in &missing {
                        new_line.push(',');
                        new_line.push_str(tag);
                    }
                    *line = new_line;
                    break;
                }
            }
        }
        let mut text = lines.join("\n");
        if !text.ends_with('\n') {
            text.push('\n');
        }
        for (tag, size) in missing {
            text.push_str(&format!(
                "\n[{tag}]\nSize={size}\nContext=Applications\nType=Threshold\n"
            ));
        }
        text
    }

    fn manifest_path(app_dir: &Path) -> PathBuf {
        app_dir.join("icon-themes.json")
    }

    fn backup_dir(app_dir: &Path) -> PathBuf {
        app_dir.join("icon-theme-backups")
    }

    fn load_managed(app_dir: &Path) -> ManagedThemes {
        std::fs::read(manifest_path(app_dir))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    fn save_managed(app_dir: &Path, managed: &ManagedThemes) -> Result<(), String> {
        if managed.themes.is_empty() {
            let _ = std::fs::remove_file(manifest_path(app_dir));
            return Ok(());
        }
        let data = serde_json::to_vec_pretty(managed).map_err(|e| e.to_string())?;
        std::fs::write(manifest_path(app_dir), data).map_err(|e| e.to_string())
    }

    fn base_template() -> &'static str {
        "[Desktop Entry]\nType=Application\nName=Nyx Launcher\nGenericName=Minecraft Launcher\n\
Comment=Автономный лаунчер Minecraft\nExec=/usr/bin/nyx-launcher\nTryExec=/usr/bin/nyx-launcher\n\
Icon=nyx-launcher\nTerminal=false\nCategories=Game;\nStartupNotify=true\nStartupWMClass=nyx-launcher\n"
    }

    fn strip_managed(text: &str) -> String {
        let mut out = String::new();
        for line in text.lines() {
            if line.trim() != MANAGED {
                out.push_str(line);
                out.push('\n');
            }
        }
        out
    }

    fn ensure_newline(mut text: String) -> String {
        if !text.ends_with('\n') {
            text.push('\n');
        }
        text
    }

    /// Меняет строку `Icon=`; если её нет — дописывает.
    pub fn retarget(text: &str, icon: &str) -> String {
        let mut out = String::new();
        let mut seen = false;
        for line in text.lines() {
            if !seen && line.starts_with("Icon=") {
                out.push_str("Icon=");
                out.push_str(icon);
                seen = true;
            } else {
                out.push_str(line);
            }
            out.push('\n');
        }
        if !seen {
            out.push_str("Icon=");
            out.push_str(icon);
            out.push('\n');
        }
        out
    }

    fn refresh_icon_cache(base: &Path) {
        if !base.is_dir() {
            return;
        }
        let ok = Command::new("gtk-update-icon-cache")
            .args(["-f", "-q", "-t"])
            .arg(base)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if !ok {
            // Без утилиты убираем старый кэш, чтобы тема не игнорировала новые файлы.
            let _ = std::fs::remove_file(base.join("icon-theme.cache"));
        }
    }

    fn refresh_desktop_database() {
        if let Some(home) = data_home() {
            let _ = Command::new("update-desktop-database")
                .arg("-q")
                .arg(home.join("applications"))
                .status();
        }
    }

    /// Кладём выбранную иконку во все размеры пользовательской темы hicolor:
    /// по имени `nyx-launcher` её находят GTK-меню и запасной вариант Qt.
    fn write_user_icons(png: &[u8]) -> Result<bool, String> {
        let Some(base) = hicolor_dir() else {
            return Ok(false);
        };
        let img = image::load_from_memory_with_format(png, image::ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        let mut changed = false;
        for (dir_size, size) in SIZES {
            let dir = base.join(dir_size).join("apps");
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            let resized = img.resize_exact(*size, *size, image::imageops::FilterType::Triangle);
            let mut buf = Cursor::new(Vec::new());
            resized
                .write_to(&mut buf, image::ImageFormat::Png)
                .map_err(|e| e.to_string())?;
            let bytes = buf.into_inner();
            let path = dir.join(format!("{ICON_NAME}.png"));
            if std::fs::read(&path).ok().as_deref() != Some(bytes.as_slice()) {
                std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
                changed = true;
            }
        }
        if changed {
            refresh_icon_cache(&base);
        }
        Ok(changed)
    }

    fn remove_user_icons() -> bool {
        let Some(base) = hicolor_dir() else {
            return false;
        };
        let mut changed = false;
        for (dir_size, _) in SIZES {
            if std::fs::remove_file(
                base.join(dir_size)
                    .join("apps")
                    .join(format!("{ICON_NAME}.png")),
            )
            .is_ok()
            {
                changed = true;
            }
        }
        if changed {
            refresh_icon_cache(&base);
        }
        changed
    }

    /// Пишем иконку в пользовательскую копию активной темы Qt (например, Breeze).
    /// При наличии системной иконки с тем же именем Qt выбирает системную из
    /// hicolor, поэтому для дока/меню нужна именно активная тема.
    fn write_active_theme_icons(app_dir: &Path, png: &[u8]) -> Result<bool, String> {
        let Some(theme) = active_qt_theme() else {
            return Ok(false);
        };
        let Some(sys_index) = system_theme_index(&theme) else {
            return Ok(false);
        };
        let Some(pattern) = app_pattern(&theme_app_dirs(&sys_index)) else {
            return Ok(false);
        };
        let Some(root) = theme_root(&theme) else {
            return Ok(false);
        };
        let img = image::load_from_memory_with_format(png, image::ImageFormat::Png)
            .map_err(|e| e.to_string())?;
        let mut changed = false;
        let mut tags = Vec::new();
        let mut icon_dirs = Vec::new();
        for size in THEME_SIZES {
            let rel = expand_pattern(&pattern, *size);
            let dir = root.join(&rel);
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            let resized = img.resize_exact(*size, *size, image::imageops::FilterType::Triangle);
            let mut buf = Cursor::new(Vec::new());
            resized
                .write_to(&mut buf, image::ImageFormat::Png)
                .map_err(|e| e.to_string())?;
            let bytes = buf.into_inner();
            let path = dir.join(format!("{ICON_NAME}.png"));
            if std::fs::read(&path).ok().as_deref() != Some(bytes.as_slice()) {
                std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
                changed = true;
            }
            tags.push(rel.clone());
            icon_dirs.push(rel);
        }
        let idx = root.join("index.theme");
        let existing_idx = std::fs::read_to_string(&idx).ok();
        let base = existing_idx.clone().unwrap_or(sys_index);
        let new_idx = add_app_dirs_to_index(&base, &tags, THEME_SIZES);
        if existing_idx.as_deref() != Some(new_idx.as_str()) {
            let mut managed = load_managed(app_dir);
            if let Some(entry) = managed.themes.iter_mut().find(|t| t.name == theme) {
                for d in &icon_dirs {
                    if !entry.icon_dirs.contains(d) {
                        entry.icon_dirs.push(d.clone());
                    }
                }
            } else {
                let bdir = backup_dir(app_dir);
                std::fs::create_dir_all(&bdir).map_err(|e| e.to_string())?;
                let created = existing_idx.is_none();
                if let Some(old) = &existing_idx {
                    std::fs::write(bdir.join(format!("{theme}.orig")), old)
                        .map_err(|e| e.to_string())?;
                }
                managed.themes.push(ManagedTheme {
                    name: theme.clone(),
                    index_created: created,
                    icon_dirs: icon_dirs.clone(),
                });
            }
            save_managed(app_dir, &managed)?;
            std::fs::write(&idx, new_idx).map_err(|e| e.to_string())?;
            changed = true;
        }
        if changed {
            refresh_icon_cache(&root);
        }
        Ok(changed)
    }

    fn remove_active_theme_icons(app_dir: &Path) -> Result<bool, String> {
        let mut managed = load_managed(app_dir);
        if managed.themes.is_empty() {
            return Ok(false);
        }
        let mut changed = false;
        for entry in managed.themes.drain(..) {
            if !safe_theme_name(&entry.name) {
                continue;
            }
            let Some(root) = theme_root(&entry.name) else {
                continue;
            };
            for rel in &entry.icon_dirs {
                if std::fs::remove_file(root.join(rel).join(format!("{ICON_NAME}.png"))).is_ok() {
                    changed = true;
                }
            }
            let idx = root.join("index.theme");
            if entry.index_created {
                if std::fs::remove_file(&idx).is_ok() {
                    changed = true;
                }
            } else {
                let backup = backup_dir(app_dir).join(format!("{}.orig", entry.name));
                if let Ok(bytes) = std::fs::read(&backup) {
                    if std::fs::write(&idx, &bytes).is_ok() {
                        changed = true;
                    }
                }
                let _ = std::fs::remove_file(&backup);
            }
            // Убираем пустые папки, которые создали сами.
            for rel in &entry.icon_dirs {
                let mut cur = root.join(rel);
                while cur != root && cur.starts_with(&root) {
                    if std::fs::remove_dir(&cur).is_err() {
                        break;
                    }
                    match cur.parent() {
                        Some(parent) => cur = parent.to_path_buf(),
                        None => break,
                    }
                }
            }
            let _ = std::fs::remove_dir(&root);
            if root.is_dir() {
                refresh_icon_cache(&root);
            }
        }
        save_managed(app_dir, &managed)?;
        Ok(changed)
    }

    fn desktop_dirs() -> Vec<PathBuf> {
        let mut out = Vec::new();
        let Some(home) = std::env::var_os("HOME").map(PathBuf::from) else {
            return out;
        };
        if let Some(cfg) = config_home() {
            if let Ok(text) = std::fs::read_to_string(cfg.join("user-dirs.dirs")) {
                for line in text.lines() {
                    let t = line.trim();
                    if let Some(v) = t.strip_prefix("XDG_DESKTOP_DIR=") {
                        let v = v.trim().trim_matches('"');
                        let p = if let Some(rest) = v.strip_prefix("$HOME") {
                            home.join(rest.trim_start_matches('/'))
                        } else {
                            PathBuf::from(v)
                        };
                        if p.is_absolute() && !out.contains(&p) {
                            out.push(p);
                        }
                    }
                }
            }
        }
        if let Some(xdg) = std::env::var_os("XDG_DESKTOP_DIR")
            .map(PathBuf::from)
            .filter(|p| p.is_absolute())
        {
            if !out.contains(&xdg) {
                out.push(xdg);
            }
        }
        let legacy = home.join("Desktop");
        if legacy.is_dir() && !out.contains(&legacy) {
            out.push(legacy);
        }
        out
    }

    fn is_our_shortcut(text: &str, file: &Path) -> bool {
        if file.file_name().is_some_and(|n| n == DESKTOP) {
            return true;
        }
        text.lines()
            .any(|l| l.trim_start().starts_with("Exec=") && l.contains("nyx-launcher"))
    }

    /// Ярлыки Nyx на рабочем столе (если есть) тоже переводятся на выбранную иконку.
    fn sync_desktop_shortcuts(icon: Option<&Path>, managed_icon_dir: &Path) -> bool {
        let mut changed = false;
        for d in desktop_dirs() {
            let Ok(rd) = std::fs::read_dir(&d) else {
                continue;
            };
            for e in rd.flatten() {
                let p = e.path();
                if p.extension().and_then(|x| x.to_str()) != Some("desktop") {
                    continue;
                }
                let Ok(text) = std::fs::read_to_string(&p) else {
                    continue;
                };
                if !is_our_shortcut(&text, &p) {
                    continue;
                }
                let new_text = match icon {
                    Some(icon_path) => retarget(&text, &icon_path.to_string_lossy()),
                    None => {
                        let mut out = String::new();
                        let mut seen = false;
                        for line in text.lines() {
                            if !seen && line.starts_with("Icon=") {
                                let cur = line.trim_start_matches("Icon=").trim();
                                if Path::new(cur).starts_with(managed_icon_dir) {
                                    out.push_str("Icon=nyx-launcher\n");
                                } else {
                                    out.push_str(line);
                                    out.push('\n');
                                }
                                seen = true;
                            } else {
                                out.push_str(line);
                                out.push('\n');
                            }
                        }
                        out
                    }
                };
                if new_text != text && std::fs::write(&p, new_text).is_ok() {
                    changed = true;
                }
            }
        }
        changed
    }

    /// Перезапускаем оболочку Serpantinum (если она запущена): Quickshell кэширует
    /// `image://icon/<имя>` в памяти и сам файл иконки не перечитывает.
    pub fn request_shell_refresh() {
        let script = r#"
PATH="$HOME/.local/bin:$PATH"
export PATH
p="$(command -v serpantinumd 2>/dev/null || true)"
if [ -z "$p" ] && [ -x "$HOME/.local/bin/serpantinumd" ]; then p="$HOME/.local/bin/serpantinumd"; fi
[ -n "$p" ] || exit 0
pgrep -x quickshell >/dev/null 2>&1 || exit 0
sleep 0.15
"$p" stop >/dev/null 2>&1
i=0
while pgrep -x quickshell >/dev/null 2>&1 && [ "$i" -lt 30 ]; do sleep 0.1; i=$((i+1)); done
sleep 0.2
setsid "$p" start </dev/null >/dev/null 2>&1 &
"#;
        let _ = Command::new("sh")
            .arg("-c")
            .arg(script)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn();
    }

    pub fn apply(dir: &Path, id: &str, png: Option<&[u8]>) -> Result<bool, String> {
        let Some(file) = user_entry() else {
            return Ok(false);
        };
        let mut changed = false;
        match png {
            Some(bytes) => {
                let icon_path = dir.join(format!("{id}.png"));
                if std::fs::read(&icon_path).ok().as_deref() != Some(bytes) {
                    std::fs::write(&icon_path, bytes).map_err(|e| e.to_string())?;
                    changed = true;
                }
                if write_user_icons(bytes)? {
                    changed = true;
                }
                if write_active_theme_icons(dir, bytes)? {
                    changed = true;
                }

                let orig = dir.join("desktop.orig");
                let base = match std::fs::read_to_string(&file) {
                    Ok(text) if text.contains(MANAGED) => strip_managed(&text),
                    Ok(text) => {
                        if !orig.exists() {
                            std::fs::write(&orig, &text).map_err(|e| e.to_string())?;
                        }
                        text
                    }
                    Err(_) => system_entry()
                        .and_then(|p| std::fs::read_to_string(p).ok())
                        .unwrap_or_else(|| base_template().to_string()),
                };

                if let Some(parent) = file.parent() {
                    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
                let staged = file.with_extension("desktop.new");
                let mut content = ensure_newline(retarget(&base, &icon_path.to_string_lossy()));
                content.push_str(MANAGED);
                content.push('\n');
                if std::fs::read_to_string(&file).ok().as_deref() != Some(content.as_str()) {
                    std::fs::write(&staged, content).map_err(|e| e.to_string())?;
                    std::fs::rename(&staged, &file).map_err(|e| e.to_string())?;
                    refresh_desktop_database();
                    changed = true;
                }
                if sync_desktop_shortcuts(Some(&icon_path), dir) {
                    changed = true;
                }
            }
            None => {
                // Штатная иконка: убираем пользовательский override и иконки из темы.
                let orig = dir.join("desktop.orig");
                if orig.is_file() {
                    if let Some(parent) = file.parent() {
                        let _ = std::fs::create_dir_all(parent);
                    }
                    let staged = file.with_extension("desktop.new");
                    if let Ok(bytes) = std::fs::read(&orig) {
                        let same = std::fs::read(&file).ok().as_deref() == Some(bytes.as_slice());
                        if !same
                            && std::fs::write(&staged, &bytes).is_ok()
                            && std::fs::rename(&staged, &file).is_ok()
                        {
                            changed = true;
                        }
                    }
                    let _ = std::fs::remove_file(&orig);
                } else if let Ok(text) = std::fs::read_to_string(&file) {
                    if text.contains(MANAGED) && std::fs::remove_file(&file).is_ok() {
                        changed = true;
                    }
                }
                if remove_user_icons() {
                    changed = true;
                }
                if remove_active_theme_icons(dir)? {
                    changed = true;
                }
                let _ = std::fs::remove_file(dir.join("desktop-icon.orig"));
                if sync_desktop_shortcuts(None, dir) {
                    changed = true;
                }
                refresh_desktop_database();
            }
        }
        Ok(changed)
    }
}

#[tauri::command]
pub fn set_app_icon(app: AppHandle, id: String, png_base64: Option<String>) -> Result<(), String> {
    let id = id.trim();
    if id.is_empty() || id == "default" {
        return apply(&app, "default", None);
    }
    validate_icon_id(id)?;
    let encoded = png_base64
        .as_deref()
        .ok_or_else(|| "Не передано изображение иконки".to_string())?;
    let png = decode_upload(encoded)?;
    apply(&app, id, Some(png))
}

/// Только dev-сборка: `NYX_APP_ICON=default` возвращает штатную иконку на старте.
#[cfg(debug_assertions)]
pub fn apply_from_env(app: &AppHandle) {
    // После старта: dev-сборка сама ставит свою иконку в Dock уже после setup.
    if let Ok(id) = std::env::var("NYX_APP_ICON") {
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(3));
            match set_app_icon(app, id, None) {
                Ok(()) => eprintln!("[app_icon] applied from env"),
                Err(e) => eprintln!("[app_icon] {e}"),
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icon_ids_are_validated_and_uploads_are_png() {
        assert!(validate_icon_id("01-night").is_ok());
        assert!(validate_icon_id("custom").is_ok());
        assert!(validate_icon_id("../escape").is_err());
        assert!(validate_icon_id("").is_err());

        assert!(decode_upload("not base64!").is_err());
        let not_png = base64::engine::general_purpose::STANDARD.encode(b"hello world");
        assert!(decode_upload(&not_png).is_err());
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn desktop_entry_icon_is_replaced_once() {
        let t = "[Desktop Entry]\nName=Nyx\nIcon=/opt/icon.png\nExec=x\n";
        let r = shortcuts::retarget(t, "/data/gold.png");
        assert!(r.contains("Icon=/data/gold.png\n"));
        assert!(!r.contains("/opt/icon.png"));
        assert!(r.contains("Exec=x\n"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_icon_switch_writes_user_theme_and_restores_override() {
        let base = std::env::temp_dir().join(format!("nyx-app-icon-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let data = base.join("data");
        let app_dir = base.join("appdata");
        std::fs::create_dir_all(data.join("applications")).unwrap();
        std::fs::create_dir_all(&app_dir).unwrap();
        let user_entry = data.join("applications").join("nyx-launcher.desktop");
        let custom = "[Desktop Entry]\nName=Nyx Launcher\nIcon=nyx-launcher\nExec=/usr/bin/nyx-launcher\nX-Custom=1\n";
        std::fs::write(&user_entry, custom).unwrap();

        let prev = std::env::var_os("XDG_DATA_HOME");
        std::env::set_var("XDG_DATA_HOME", &data);
        let png = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/icons/32x32.png")).unwrap();
        shortcuts::apply(&app_dir, "01-night", Some(&png)).unwrap();

        let desktop = std::fs::read_to_string(&user_entry).unwrap();
        assert!(
            desktop.contains("X-Custom=1"),
            "чужие поля ярлыка должны сохраняться"
        );
        assert!(desktop.contains(&format!("Icon={}", app_dir.join("01-night.png").display())));
        assert!(desktop.contains("# Managed by Nyx Launcher"));
        for size in ["32x32", "64x64", "128x128", "256x256", "512x512"] {
            let icon = data
                .join("icons/hicolor")
                .join(size)
                .join("apps/nyx-launcher.png");
            assert!(icon.is_file(), "нет иконки {size}");
        }

        shortcuts::apply(&app_dir, "default", None).unwrap();
        assert_eq!(std::fs::read_to_string(&user_entry).unwrap(), custom);
        for size in ["32x32", "64x64", "128x128", "256x256", "512x512"] {
            let icon = data
                .join("icons/hicolor")
                .join(size)
                .join("apps/nyx-launcher.png");
            assert!(!icon.exists(), "иконка {size} должна удаляться при сбросе");
        }

        match prev {
            Some(v) => std::env::set_var("XDG_DATA_HOME", v),
            None => std::env::remove_var("XDG_DATA_HOME"),
        }
        let _ = std::fs::remove_dir_all(&base);
    }
}
