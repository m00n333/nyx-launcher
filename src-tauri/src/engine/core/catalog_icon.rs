// Catalog thumbnails use a separate bounded pool so scrolling cannot occupy download slots.
use super::{data_dir, http::base_builder, read_capped, sha256_hex, write_bytes_atomic};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{path::Path, sync::OnceLock, time::Duration};
use url::Url;

const MAX: usize = 256 * 1024;
static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(8);

fn sources(raw: &str) -> Option<[Url; 2]> {
    if raw.len() > 2048 {
        return None;
    }
    let mut url = Url::parse(raw).ok()?;
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    url.set_fragment(None);
    match url.host_str()? {
        "cdn.modrinth.com" if url.path().starts_with("/data/") => Some([url.clone(), url]),
        "media.forgecdn.net" | "mediafilez.forgecdn.net" if url.path().starts_with("/avatars/") => {
            let mut backup = url.clone();
            backup
                .set_host(Some(if url.host_str() == Some("media.forgecdn.net") {
                    "mediafilez.forgecdn.net"
                } else {
                    "media.forgecdn.net"
                }))
                .ok()?;
            if url.query().is_none() && url.path().starts_with("/avatars/thumbnails/") {
                url.set_path(&url.path().replace("/256/256/", "/64/64/"));
            }
            Some([url, backup])
        }
        _ => None,
    }
}

fn image(bytes: &[u8]) -> Option<String> {
    if bytes.len() > MAX {
        return None;
    }
    let mime = match image::guess_format(bytes).ok()? {
        image::ImageFormat::Png => "png",
        image::ImageFormat::WebP => "webp",
        image::ImageFormat::Jpeg => "jpeg",
        image::ImageFormat::Gif => "gif",
        _ => return None,
    };
    Some(format!(
        "data:image/{mime};base64,{}",
        STANDARD.encode(bytes)
    ))
}

fn cached(path: &Path, key: &str) -> Option<String> {
    if std::fs::metadata(path).ok()?.len() > (MAX + key.len()) as u64 {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    image(bytes.strip_prefix(key.as_bytes())?)
}

async fn fetch(url: Url, retry: bool) -> Option<Vec<u8>> {
    static PRIMARY: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    static BACKUP: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    let pool = if retry { &BACKUP } else { &PRIMARY };
    let client = pool
        .get_or_init(|| {
            let builder = base_builder(true)
                .redirect(reqwest::redirect::Policy::none())
                .timeout(Duration::from_secs(5));
            (if retry { builder.http1_only() } else { builder })
                .build()
                .ok()
        })
        .as_ref()?;
    let response = client.get(url).send().await.ok()?;
    if response.status() != reqwest::StatusCode::OK {
        return None;
    }
    read_capped(response, MAX).await.ok()
}

pub(crate) async fn load_catalog_icon(raw: &str) -> Option<String> {
    let urls = sources(raw)?;
    // Immutable catalog URLs. Use 1024 direct-mapped slots and verify the full
    // key on each hit, so collisions evict an image but can never swap logos.
    let key = sha256_hex(raw.as_bytes());
    let slot = u16::from_str_radix(&key[..4], 16).ok()? % 1024;
    let path = data_dir().join("tmp/catalog-icons").join(slot.to_string());
    let read_path = path.clone();
    let check = key.clone();
    if let Some(hit) = tokio::task::spawn_blocking(move || cached(&read_path, &check))
        .await
        .ok()
        .flatten()
    {
        return Some(hit);
    }
    let _permit = SLOTS.acquire().await.ok()?;
    for (n, url) in urls.into_iter().enumerate() {
        let Some(bytes) = fetch(url, n != 0).await else {
            continue;
        };
        let Some(data) = image(&bytes) else { continue };
        let _ = tokio::task::spawn_blocking(move || {
            let mut entry = key.into_bytes();
            entry.extend(bytes);
            write_bytes_atomic(&path, &entry)
        })
        .await;
        return Some(data);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_known_icon_paths() {
        for url in [
            "https://cdn.modrinth.com.evil.test/data/a",
            "http://media.forgecdn.net/avatars/a",
            "https://media.forgecdn.net/files/a",
            "https://user@cdn.modrinth.com/data/a",
            "https://cdn.modrinth.com:8080/data/x",
        ] {
            assert!(sources(url).is_none());
        }
        let [small, backup] =
            sources("https://media.forgecdn.net/avatars/thumbnails/29/69/256/256/logo.jpeg")
                .unwrap();
        assert!(small.path().contains("/64/64/"));
        assert_eq!(backup.host_str(), Some("mediafilez.forgecdn.net"));
        assert!(image(b"<html>unavailable").is_none());
        assert!(image(b"<svg></svg>").is_none());
    }
    #[test]
    fn cache_rejects_collisions() {
        let path = std::env::temp_dir().join(format!("nyx-icon-{}", std::process::id()));
        std::fs::write(&path, b"keyGIF89a").unwrap();
        assert!(cached(&path, "key").is_some());
        assert!(cached(&path, "bad").is_none());
        std::fs::remove_file(path).unwrap();
    }
    #[tokio::test]
    #[ignore = "requires live catalog CDNs"]
    async fn live_catalog_icons() {
        for raw in ["https://media.forgecdn.net/avatars/thumbnails/29/69/256/256/635838945588716414.jpeg","https://cdn.modrinth.com/data/AANobbMI/295862f4724dc3f78df3447ad6072b2dcd3ef0c9_96.webp"]{
            for (n,url) in sources(raw).unwrap().into_iter().enumerate(){
                let bytes=fetch(url,n!=0).await.unwrap();
                assert!(image(&bytes).is_some());
                assert!(image::load_from_memory(&bytes).is_ok());
                println!("{} attempt {}: {} bytes",raw,n,bytes.len());
            }
        }
    }
}
