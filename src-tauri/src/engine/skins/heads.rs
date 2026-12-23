// Player heads for lists and the profile. The nickname is looked up through the public Mojang API; ready PNGs are cached on disk.
// No tokens are sent.
use crate::engine::*;
use serde_json::Value;
use std::path::PathBuf;
use std::time::{Duration, SystemTime};

// Player head avatars, cached on disk so repeat views are instant and offline.

const HEAD_PX: u32 = 64;
/// A face is 8x8 skin pixels: only a multiple of 8 gives every pixel the same
/// width on screen, anything else renders the face torn.
const HEAD_CELLS: u32 = 8;
const HEAD_PX_MAX: u32 = 512;
const TTL: Duration = Duration::from_secs(14 * 24 * 3600);
const MAX_FILES: usize = 400;

fn as_data_url(bytes: &[u8]) -> String {
    use base64::Engine as _;
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

fn heads_dir() -> PathBuf {
    data_dir().join("cache").join("heads")
}

/// Minecraft nicks are alphanumeric plus underscore; anything else must never
/// reach a cache file name.
fn cache_key(nick: &str) -> Result<String, String> {
    let key: String = nick
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .take(16)
        .collect();
    if key.is_empty() {
        return Err("пустой ник".into());
    }
    Ok(key.to_lowercase())
}

fn head_px(size: Option<u32>) -> u32 {
    let px = size.unwrap_or(HEAD_PX).clamp(HEAD_CELLS, HEAD_PX_MAX);
    (px as f32 / HEAD_CELLS as f32).round().max(1.0) as u32 * HEAD_CELLS
}

fn fresh(path: &std::path::Path) -> bool {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| SystemTime::now().duration_since(t).ok())
        .map(|age| age < TTL)
        .unwrap_or(false)
}

fn prune(dir: &std::path::Path) {
    let mut files: Vec<(SystemTime, PathBuf)> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let path = e.path();
            let modified = e.metadata().ok()?.modified().ok()?;
            Some((modified, path))
        })
        .collect();
    if files.len() <= MAX_FILES {
        return;
    }
    files.sort_by_key(|(t, _)| *t);
    for (_, path) in files.iter().take(files.len() - MAX_FILES) {
        // The head cache is limited by file count: the oldest files are deleted.
        let _ = std::fs::remove_file(path);
    }
}

/// Public Mojang lookup by nickname: profile id, then the skin URL from the
/// sessionserver profile, rendered locally into a face.
async fn download_mojang(nick: &str, px: u32) -> Result<Vec<u8>, String> {
    let res = client()
        .get(format!(
            "https://api.mojang.com/users/profiles/minecraft/{}",
            urlencode(nick)
        ))
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    if !res.status().is_success() {
        return Err("игрок не найден".into());
    }
    let profile: Value = res.json().await.map_err(|e| e.to_string())?;
    let id = profile["id"].as_str().ok_or("игрок не найден")?;
    let res = client()
        .get(format!(
            "https://sessionserver.mojang.com/session/minecraft/profile/{}",
            urlencode(id)
        ))
        .send()
        .await
        .map_err(|e| net_err(&e))?;
    if !res.status().is_success() {
        return Err("профиль недоступен".into());
    }
    let prof: Value = res.json().await.map_err(|e| e.to_string())?;
    let encoded = prof["properties"]
        .as_array()
        .and_then(|a| a.iter().find(|p| p["name"].as_str() == Some("textures")))
        .and_then(|p| p["value"].as_str())
        .ok_or("у игрока нет скина")?;
    let decoded = b64_decode(encoded).ok_or("профиль скина повреждён")?;
    let textures: Value =
        serde_json::from_slice(&decoded).map_err(|_| "профиль скина повреждён".to_string())?;
    let url = textures["textures"]["SKIN"]["url"]
        .as_str()
        .ok_or("у игрока нет скина")?;
    // Mojang's session profile still hands out http://textures.minecraft.net,
    // while fetch_texture only accepts https, so upgrade the scheme first.
    let url = url.replacen("http://", "https://", 1);
    let data_url = fetch_texture(url).await?;
    let raw = data_url.rsplit(',').next().ok_or("скин не прочитан")?;
    let bytes = b64_decode(raw).ok_or("скин не прочитан")?;
    tokio::task::spawn_blocking(move || head_from_skin(&bytes, px))
        .await
        .map_err(|e| e.to_string())?
}

/// Head from a skin texture: face at (8,8) with the hat overlay at (40,8)
/// composited on top.
fn head_from_skin(skin: &[u8], px: u32) -> Result<Vec<u8>, String> {
    use image::GenericImageView as _;
    let img = image::load_from_memory(skin).map_err(|_| "скин не картинка".to_string())?;
    let (w, h) = img.dimensions();
    // skins are 64x64 (64x32 for legacy ones) but may come at doubled
    // resolution, so regions are computed as fractions
    if w < 64 || h < 32 {
        return Err("скин меньше 64 пикселей".into());
    }
    let s = w / 8;
    let mut head = img.view(s, s, s, s).to_image();
    if h >= w {
        let hat = img.view(s * 5, s, s, s).to_image();
        image::imageops::overlay(&mut head, &hat, 0, 0);
    }
    // nearest neighbour: the face is 8x8 pixels and any filtering blurs it
    let big = image::imageops::resize(&head, px, px, image::imageops::FilterType::Nearest);
    let mut png: Vec<u8> = vec![];
    image::DynamicImage::ImageRgba8(big)
        .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(png)
}

/// Head from the public Mojang skin of the nickname.
async fn download(nick: &str, px: u32) -> Result<Vec<u8>, String> {
    download_mojang(nick, px).await
}

/// Head as a data URL. A stale cache entry is served when the remote fails, so
/// the UI keeps showing a head rather than a placeholder.
pub async fn head_avatar(nick: String, size: Option<u32>) -> Result<String, String> {
    let key = cache_key(&nick)?;
    let px = head_px(size);
    let dir = heads_dir();
    let path = dir.join(format!("{}@{}.png", key, px));
    let cached = std::fs::read(&path).ok();
    if let Some(bytes) = &cached {
        if fresh(&path) {
            return Ok(as_data_url(bytes));
        }
    }
    match download(&key, px).await {
        Ok(bytes) => {
            if std::fs::create_dir_all(&dir).is_ok() {
                let _ = std::fs::write(&path, &bytes);
                prune(&dir);
            }
            Ok(as_data_url(&bytes))
        }
        Err(e) => match cached {
            Some(bytes) => Ok(as_data_url(&bytes)),
            None => Err(e),
        },
    }
}

/// One Minecraft face cell in pixels. The UI scales this 8×8 PNG with nearest
/// neighbour, so the avatar stays crisp at any display size.
const FACE_PX: u32 = HEAD_CELLS;

/// The equipped skin face for an account avatar. Microsoft takes its active
/// Mojang skin first; otherwise the locally applied skin is used, and only
/// then the public player-head lookup. Returns an 8×8 PNG data URL.
pub async fn account_face(
    account_id: String,
    nick: String,
    kind: String,
) -> Result<String, String> {
    if kind == "microsoft" && !account_id.is_empty() {
        if let Some(face) = microsoft_face(&account_id).await {
            return Ok(face);
        }
    }
    if let Some(bytes) = super::csl::local_skin_bytes() {
        if let Ok(png) = head_from_skin(&bytes, FACE_PX) {
            return Ok(as_data_url(&png));
        }
    }
    head_avatar(nick, Some(FACE_PX)).await
}

async fn microsoft_face(account_id: &str) -> Option<String> {
    let token = mc_token(account_id)?;
    let prof = ms_profile(token).await.ok()?;
    let url = prof["skin"].as_str()?;
    let data_url = fetch_texture(url.to_string()).await.ok()?;
    let raw = data_url.rsplit(',').next()?;
    let bytes = b64_decode(raw)?;
    let png = head_from_skin(&bytes, FACE_PX).ok()?;
    Some(as_data_url(&png))
}

#[cfg(test)]
mod tests {
    use super::{cache_key, head_from_skin, head_px, HEAD_PX};

    fn skin(hat_alpha: u8) -> Vec<u8> {
        let mut img = image::RgbaImage::new(64, 64);
        for y in 8..16 {
            for x in 8..16 {
                img.put_pixel(x, y, image::Rgba([255, 0, 0, 255]));
            }
            for x in 40..48 {
                img.put_pixel(x, y, image::Rgba([0, 255, 0, hat_alpha]));
            }
        }
        let mut png = vec![];
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
            .unwrap();
        png
    }

    fn center_pixel(png: &[u8]) -> [u8; 4] {
        let img = image::load_from_memory(png).unwrap().to_rgba8();
        assert_eq!(img.dimensions(), (HEAD_PX, HEAD_PX));
        img.get_pixel(HEAD_PX / 2, HEAD_PX / 2).0
    }

    /// Input -> verdict: the render size must divide by the face cell, or skin
    /// pixels end up with different widths and the face looks torn.
    #[test]
    fn size_snaps_to_the_face_grid() {
        for (asked, expected) in [
            (None, 64),
            (Some(80), 80),
            (Some(84), 88),
            (Some(22), 24),
            (Some(1), 8),
            (Some(9999), 512),
        ] {
            assert_eq!(
                head_px(asked),
                expected,
                "asked size {asked:?} must snap to a multiple of 8"
            );
            assert_eq!(
                head_px(asked) % 8,
                0,
                "render is not a multiple of the face cell"
            );
        }
    }

    #[test]
    fn head_takes_face_from_skin() {
        assert_eq!(
            center_pixel(&head_from_skin(&skin(0), HEAD_PX).unwrap()),
            [255, 0, 0, 255]
        );
    }

    #[test]
    fn hat_layer_covers_the_face() {
        assert_eq!(
            center_pixel(&head_from_skin(&skin(255), HEAD_PX).unwrap()),
            [0, 255, 0, 255]
        );
    }

    #[test]
    fn garbage_is_not_a_skin() {
        assert!(head_from_skin(b"not a png at all", HEAD_PX).is_err());
    }

    #[test]
    fn key_strips_path_tricks() {
        assert_eq!(cache_key("../../evil").unwrap(), "evil");
        assert_eq!(cache_key(" Vova12_PRO ").unwrap(), "vova12_pro");
        assert!(cache_key("../").is_err());
    }
}
