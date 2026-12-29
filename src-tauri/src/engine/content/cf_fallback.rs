// Public project/file metadata, no archives. Only used when the live catalog is
// unavailable. Never replace a deleted project (404) or search another provider.
use super::curseforge::cf_loader_type;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Deserialize)]
struct Project(
    u32,
    u64,
    String,
    String,
    u64,
    Vec<File>,
    #[serde(default)] String, // thumbnail
    #[serde(default)] String, // release date
    #[serde(default)] String, // last update
);
#[derive(Deserialize)]
struct File(u64, String, u64, String, Vec<String>, u32, String);

fn catalog() -> &'static [Project] {
    static INDEX: OnceLock<Vec<Project>> = OnceLock::new();
    INDEX.get_or_init(|| serde_json::from_str(include_str!("cf_catalog.json")).unwrap_or_default())
}

// Keep the decoded fallback across pages, then release it after a minute of inactivity.
// Active lookups hold an Arc, so expiry never invalidates a search in progress.
struct PackCache {
    projects: Arc<Vec<Project>>,
    used: Instant,
}
static PACKS: Mutex<Option<PackCache>> = Mutex::new(None);

fn packs() -> Arc<Vec<Project>> {
    let mut slot = PACKS.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(cache) = slot.as_mut() {
        cache.used = Instant::now();
        return cache.projects.clone();
    }
    let bytes = include_bytes!("cf_packs.json.gz");
    // serde_json reads bytewise. Buffer decompressed bytes, not just the input.
    let decoder =
        std::io::BufReader::with_capacity(64 * 1024, flate2::read::GzDecoder::new(&bytes[..]));
    let projects =
        Arc::new(serde_json::from_reader::<_, Vec<Project>>(decoder).unwrap_or_default());
    *slot = Some(PackCache {
        projects: projects.clone(),
        used: Instant::now(),
    });
    if std::thread::Builder::new()
        .name("nyx-pack-cache".into())
        .spawn(expire_packs)
        .is_err()
    {
        *slot = None;
    }
    projects
}

fn expire_packs() {
    const TTL: Duration = Duration::from_secs(60);
    let mut delay = TTL;
    loop {
        std::thread::sleep(delay);
        let mut slot = PACKS.lock().unwrap_or_else(|e| e.into_inner());
        let Some(cache) = slot.as_ref() else { return };
        delay = TTL.saturating_sub(cache.used.elapsed());
        if delay.is_zero() {
            let expired = slot.take();
            drop(slot);
            drop(expired);
            return;
        }
    }
}

impl Project {
    fn info(&self) -> Value {
        static ICONS: OnceLock<std::collections::HashMap<u64, String>> = OnceLock::new();
        let icons = ICONS.get_or_init(|| {
            serde_json::from_str(include_str!("cf_icons.json")).unwrap_or_default()
        });
        let icon = if self.6.is_empty() {
            icons.get(&self.1)
        } else {
            Some(&self.6)
        };
        json!({"logo":{"thumbnailUrl":icon},"id":self.1,"classId":self.0,"name":self.2,"slug":self.3,"downloadCount":self.4,
            "summary":"Резервный каталог CurseForge · доступны не все проекты и версии"})
    }
}

impl File {
    fn info(&self, project: u64) -> Value {
        json!({"id":self.0,"modId":project,"fileName":self.1,"displayName":self.1,
            "fileLength":self.2,"hashes":[{"algo":1,"value":self.3}],
            "gameVersions":self.4,"releaseType":self.5,"fileDate":self.6})
    }
}

pub(super) fn lookup(path: &str, params: &[(String, String)]) -> Option<Value> {
    let param = |key: &str| {
        params
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.as_str())
            .unwrap_or("")
    };
    let version = param("gameVersion");
    let loader = param("modLoaderType").parse::<u32>().unwrap_or_default();
    let fits = |f: &&File| {
        (version.is_empty() || f.4.iter().any(|v| v == version))
            && (loader == 0
                || f.4
                    .iter()
                    .any(|v| cf_loader_type(&v.to_ascii_lowercase()) == loader))
    };
    let tail = path.strip_prefix("v1/mods/")?;
    if tail == "search" {
        let class = param("classId").parse::<u32>().ok()?;
        let q = param("searchFilter").trim().to_lowercase();
        let pack_index;
        let index = if class == 4471 {
            pack_index = packs();
            pack_index.as_slice()
        } else {
            catalog()
        };
        let offset: usize = param("index").parse().unwrap_or(0);
        let limit = param("pageSize").parse().unwrap_or(20).min(50);
        let ordered = class == 4471 && q.is_empty() && !matches!(param("sortField"), "11" | "3");
        let matches = index.iter().filter(|p| {
            p.0 == class
                && (q.is_empty() || p.2.to_lowercase().contains(&q) || p.3.contains(&q))
                && p.5.iter().any(|f| fits(&f))
        });
        // The default pack list is already sorted. Keep only the requested page.
        if ordered {
            let mut count = 0;
            let mut hits = Vec::with_capacity(limit);
            for project in matches {
                if count >= offset && hits.len() < limit {
                    hits.push(project.info());
                }
                count += 1;
            }
            return (count > 0)
                .then(|| json!({"data":hits,"pagination":{"totalCount":count},"nyxReserve":true}));
        }
        let mut rows: Vec<_> = matches.collect();
        if rows.is_empty() {
            return None;
        }
        // The bundled packs are already in download order; keep ties stable between pages.
        match param("sortField") {
            "11" if class == 4471 => rows.sort_by(|a, b| b.7.cmp(&a.7)),
            "3" if class == 4471 => rows.sort_by(|a, b| b.8.cmp(&a.8)),
            _ if class != 4471 || !q.is_empty() => {
                rows.sort_by_key(|p| (p.3 != q, std::cmp::Reverse(p.4)))
            }
            _ => {}
        }
        let count = rows.len();
        let hits: Vec<_> = rows
            .into_iter()
            .skip(offset)
            .take(limit)
            .map(Project::info)
            .collect();
        return Some(json!({"data":hits,"pagination":{"totalCount":count},"nyxReserve":true}));
    }
    let mut pieces = tail.split('/');
    let id = pieces.next()?.parse::<u64>().ok()?;
    let pack_index;
    let p = if let Some(p) = catalog().iter().find(|p| p.1 == id && p.0 != 4471) {
        p
    } else {
        pack_index = packs();
        pack_index.iter().find(|p| p.1 == id)?
    };
    let data = match (pieces.next(), pieces.next(), pieces.next()) {
        (None, None, None) => p.info(),
        (Some("files"), None, None) => {
            Value::Array(p.5.iter().filter(fits).map(|f| f.info(id)).collect())
        }
        (Some("files"), Some(key), None) => {
            let fid = key.parse::<u64>().ok()?;
            p.5.iter().find(|f| f.0 == fid)?.info(id)
        }
        _ => return None,
    };
    Some(json!({"data":data}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_offline_project_has_an_icon() {
        for p in catalog() {
            assert!(p.info()["logo"]["thumbnailUrl"]
                .as_str()
                .unwrap()
                .starts_with("https://media.forgecdn.net/avatars/"));
        }
    }
    #[test]
    fn reserve_modpacks_are_unique_and_reachable_beyond_page_500() {
        let rows = packs();
        assert!(rows.len() > 10_000);
        let mut ids = std::collections::HashSet::new();
        for p in rows.iter() {
            assert!(p.0 == 4471 && ids.insert(p.1) && !p.5.is_empty());
            assert!(p
                .5
                .iter()
                .all(|f| f.3.len() == 40 && f.3.bytes().all(|c| c.is_ascii_hexdigit())));
        }
        let mut q = vec![
            ("classId".into(), "4471".into()),
            ("index".into(), "10000".into()),
        ];
        let r = lookup("v1/mods/search", &q).unwrap();
        assert_eq!(r["pagination"]["totalCount"], rows.len());
        let project = &rows[10000];
        assert_eq!(r["data"][0]["id"], project.1);
        q.pop();
        q.push(("searchFilter".into(), project.3.clone()));
        let r = lookup("v1/mods/search", &q).unwrap();
        assert_eq!(r["data"][0]["id"], project.1);
        let path = format!("v1/mods/{}/files/{}", project.1, project.5[0].0);
        assert_eq!(lookup(&path, &[]).unwrap()["data"]["modId"], project.1);
    }

    #[test]
    fn fallback_respects_game_loader_and_page() {
        let mut q = vec![
            ("classId".to_owned(), "6".to_owned()),
            ("gameVersion".into(), "1.21.4".into()),
            ("modLoaderType".into(), "4".into()),
            ("pageSize".into(), "1".into()),
        ];
        let first = lookup("v1/mods/search", &q).unwrap();
        q.push(("index".into(), "1".into()));
        let second = lookup("v1/mods/search", &q).unwrap();
        assert_ne!(first["data"][0]["id"], second["data"][0]["id"]);
        let id = first["data"][0]["id"].as_u64().unwrap();
        let files = lookup(&format!("v1/mods/{id}/files"), &q).unwrap();
        let fs = files["data"].as_array().unwrap();
        assert!(!fs.is_empty());
        for f in fs {
            let tags = f["gameVersions"].as_array().unwrap();
            assert!(tags.contains(&json!("1.21.4")) && tags.contains(&json!("Fabric")));
        }
    }

    #[test]
    fn offline_search_scopes_files_to_the_project() {
        for class in [6, 4471, 12, 6552, 6945] {
            let q = vec![("classId".into(), class.to_string())];
            let r = lookup("v1/mods/search", &q).unwrap();
            assert_eq!(r["data"].as_array().unwrap().len(), 20);
            let id = r["data"][0]["id"].as_u64().unwrap();
            let path = format!("v1/mods/{id}/files");
            let files = lookup(&path, &[]).unwrap();
            let f = &files["data"][0];
            assert_eq!(f["hashes"][0]["value"].as_str().unwrap().len(), 40);
            assert_eq!(
                &lookup(&format!("{path}/{}", f["id"]), &[]).unwrap()["data"],
                f
            );
            assert!(lookup(&format!("{path}/0"), &[]).is_none());
        }
        let query = [
            ("classId".into(), "6".into()),
            ("searchFilter".into(), "Sodium".into()),
        ];
        let r = lookup("v1/mods/search", &query).unwrap();
        assert_eq!(r["data"][0]["slug"], "sodium");
    }
}
