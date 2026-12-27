use crate::engine::{ely_http, read_capped, sha256_hex, write_bytes_atomic};
use std::path::{Path, PathBuf};
use std::time::Duration;

// by.ely:authlib revisions cross-checked byte-for-byte against both Maven mirrors.
// No runtime metadata is trusted to supply a URL or hash. Versions before 1.5
// lack the missing-texture lookup and use the existing injector instead.
const MIRRORS: [&str; 2] = [
    "https://dl.freesmlauncher.org/ely/libraries",
    "https://files.pineconemc.ru/maven",
];

#[rustfmt::skip]
const PINS: &[(&str, usize, &str)] = &[
    ("1.5.6-ely.6", 63087, "ee1c4b04ffd19934ab3d9d7f916c7d8a029eff929762519fc604b83b4715406d"),
    ("1.5.8-ely.6", 64025, "fb9c8a11412dba276b1e4327ba2bb48e94d698f018d43211095db534b056c10c"),
    ("1.5.12-ely.6", 65994, "39d9ca052a8afd1a66685d16a39992cc4de1fda511d9e045c800e005d52b17b7"),
    ("1.5.13-ely.6", 64912, "75b6f68b6f07f06b4b44a9c98d398dbd98100092c54e0f310be1249af897b6a5"),
    ("1.5.21-ely.5", 68012, "9491bf85550c0bd2ac81f96eada133a08e20deb735446eea7a3a96ac92fda12c"),
    ("1.5.22-ely.5", 68136, "0ab7787a1d1508671b9dd5fb22e4fa95c683367493620cdb63e579ea4b098342"),
    ("1.5.24-ely.5", 68277, "113724c43c7874299c2e5f631736a5d91a1e0a137478d5c1c739c62ff8b778f8"),
    ("1.5.25-ely.5", 68308, "e82b1c9e8b585b652f233ce0ed411e4bc1d84db5f56867f5785bc1ff05f3b50c"),
    ("1.6.25-ely.5", 74775, "4eca0c10f79c4754da6cf4c11c6d90f51e732cddb1a5d3eecfde9d82aa81fb8a"),
    ("2.1.28-ely.6", 81300, "95b33b8d4bd3fcbdc5d6399428623873139eb8528d631561b7119455c061ef26"),
    ("2.3.31-ely.6", 91505, "985b16c36bff19c84a8c1c91d11af570d892585eccc507297b60686b52e0ac62"),
    ("3.2.38-ely.5", 105465, "ea429055e58d320832520ffd0894251eb190867d7ba01e96e04ddbfbc20700ff"),
    ("3.3.39-ely.6", 103207, "af404f48180a61d22011effa57c68fd022f6d717c2822b8de0dc46eb3f3dfe08"),
    ("3.5.41-ely.7", 109278, "766ceaf1e55123fadd42bc1b51e832b6bcd110e3bc9c9b1567e12f34d5742a66"),
    ("3.11.49-ely.7", 124779, "8a903bb2cedac11f040868a02b55b06f70220181c5418db2c727798d0e4b0bc8"),
    ("3.11.50-ely.7", 124914, "12657e9ce286e849085553e696a6d3756cad55e9c6a2f9227df22ad2f5bfb13b"),
    ("3.16.29-ely.7", 121705, "e8966164ce64cd7d9c0c5df8599c36eac4cfe242a2030b06043356881f2d0156"),
    ("3.18.38-ely.7", 122985, "dc4744e37e8651822e2d33eab95ddd0ae05ea31e492e3964a2452606bbbe3459"),
    ("4.0.43-ely.6", 126342, "defb948c982b6b27676b2da2d43965ca159174bb1c9b2439a447537849c9e91b"),
    ("5.0.46-ely.5", 110923, "03b0cfc59fe5b12a8edd06f3a171682e806e83ba3f9dfb9eca570a6c02e0bc3a"),
    ("5.0.47-ely.5", 115379, "477f9251a38bfa978a0eb82fc4473e886b03d53891453619e1630e1e7fb15078"),
    ("5.0.50-ely.5", 118578, "7a17491d2f50d9ecfae3ffb3056f3f0bb8ac1e01e53ac9d45c03e37972b0fb4f"),
    ("5.0.51-ely.5", 118650, "7136d36ef28ad8c997274811e1ad5d52d950875034c6ceb042eb6f61fbf78b0e"),
    ("6.0.52-ely.5", 119890, "0eea90cdb18f1b23b8be99ebb72284c7543177a42905f1c381532f3a1a98f4d2"),
    ("6.0.54-ely.5", 119658, "5be3e8a4786e9d9033d3382bb4c61c02aea7a33a615315d47e7f787549d46ac0"),
    ("6.0.55-ely.5", 119662, "34603e34955ddb0fa43bdcef421f90e26d56f8681448fb5155aa31ecc4814033"),
    ("6.0.57-ely.5", 119852, "f425035c708193dd646a17f6a989119fcd0499477428f5ecd859c75ec8c47087"),
    ("6.0.58-ely.2", 120229, "aeef65f0d77bb5a42f4fcb57c7b5ba7c85dc7ec47c99c76f7459eac0f34be8ca"),
    ("6.0.59-ely.1", 120513, "74870908a01e35a71d433a687d07710ea09f1e2dbb904be463f59de0d28d6f5d"),
    ("7.0.60-ely.1", 120733, "78aa790cfe68c8afc4a3606434aef49f565863ca598e3ac63ed1d759d8df5728"),
    ("7.0.61-ely.1", 120707, "5e6640c232d1f53acb21ca3dd747cef76bef0212aeee3aa1125ce4d0ffaf1b3c"),
    ("7.0.62-ely.1", 120330, "1afd5996d581201151fddfe0b38cf2f4b996963b95a80de82a45f6e77dbf1d07"),
    ("7.0.63-ely.1", 120317, "3085140dda5e02f7c2b546cc6c393dd6dc7d4da893e46c367dd55c3d7681a81d"),
    ("7.0.72-ely.2", 152356, "9f8bd6ff7174df4b204faec5d7592f7b0126e650a2701ad526268cb6107032ae"),
    ("8.0.73-ely.2", 149961, "318e2fa7cbf089b0f5a2c0af821711bfb766cc020c4e5ab12ee3ef43c76ab146"),
    ("9.0.75-ely.3", 150355, "0dc8ccb56b24d0ab27a951a2c9286b994d599d77017932b4cbaf95bd293c61fa"),
    ("10.0.76-ely.2", 157526, "77338718eb404088e80373cb269cebc7045d0caa264c7eb189691aaade69dc13"),
    ("10.0.77-ely.2", 157444, "846830e96ec5d1dd797ba8c7ae4bc8862e240af3a360c33d6a2ffbe72462eb74"),
    ("11.0.80-ely.1", 162318, "2f7f53a0b9286fae74a828182a3c9c98a1fb5f0c1b1178276d95e567403c7c1f"),
    ("12.0.81-ely.1", 162609, "f2f700cc893c39b4c16f3facb6cf387a499947f654eb1e86237ac129618b3a33"),
    ("12.0.82-ely.1", 171616, "d0200df0599539c516996759b4cdd41ab9221fa2a399963106d975a4b5499afa"),
    ("13.0.85-ely.1", 191335, "7bed409f7cf2f706c7f25c42a242a6ff08865647967c065fc68bdcc9942b4b0e"),
];

/// Keep the installer and warm-launch caches provider-neutral. Only the
/// classpath passed to this particular Ely.by process is changed.
pub(crate) struct ElyAuthlib {
    pub classpath: Vec<PathBuf>,
    pub revision: &'static str,
}

impl ElyAuthlib {
    pub async fn prepare(libs: &Path, classpath: &[PathBuf]) -> Result<Self, &'static str> {
        let (slot, (revision, size, hash)) =
            select(libs, classpath).ok_or("нет подходящей версии authlib")?;
        let rel = format!("by/ely/authlib/{revision}/authlib-{revision}.jar");
        let jar = libs.join(&rel);
        if !cached(&jar, size, hash) {
            let client = ely_http().map_err(|_| "не удалось открыть соединение")?;
            let mut verified = None;
            for base in MIRRORS {
                let response = client
                    .get(format!("{base}/{rel}"))
                    .timeout(Duration::from_secs(8))
                    .send()
                    .await;
                let Ok(response) = response else { continue };
                if response.status() != reqwest::StatusCode::OK {
                    continue;
                }
                if let Ok(bytes) = read_capped(response, size).await {
                    if bytes.len() == size && sha256_hex(&bytes) == hash {
                        verified = Some(bytes);
                        break;
                    }
                }
            }
            let bytes = verified.ok_or("не удалось загрузить и проверить authlib")?;
            write_bytes_atomic(&jar, &bytes).map_err(|_| "не удалось сохранить authlib")?;
        }
        let mut classpath = classpath.to_vec();
        classpath[slot] = jar;
        Ok(Self {
            classpath,
            revision,
        })
    }

    // Check the final arguments too. A loader that replaces -cp must not
    // accidentally send an Ely.by session through the vanilla library.
    pub fn configure_launch(&self, args: &mut Vec<String>, separator: &str) -> Result<(), String> {
        let expected = format!("authlib-{}.jar", self.revision);
        let mut jars = args
            .windows(2)
            .filter(|pair| matches!(pair[0].as_str(), "-cp" | "-classpath" | "--class-path"))
            .flat_map(|pair| pair[1].split(separator))
            .filter_map(|path| Path::new(path).file_name()?.to_str())
            .filter(|name| name.starts_with("authlib-") && name.ends_with(".jar"));
        if jars.next() != Some(expected.as_str()) || jars.next().is_some() {
            return Err("Ely.by: загрузчик изменил библиотеку authlib в параметрах запуска".into());
        }
        args.splice(0..0, self.jvm_options().map(String::from));
        Ok(())
    }

    fn jvm_options(&self) -> [&'static str; 4] {
        // DiscoveryService (authlib 10+) calls this environment "elyby".
        // Older YggdrasilEnvironment accepts "ELY" instead.
        let discovery = self
            .revision
            .split('.')
            .next()
            .and_then(|v| v.parse::<u32>().ok())
            .is_some_and(|v| v >= 10);
        [
            if discovery {
                "-Dminecraft.api.env=elyby"
            } else {
                "-Dminecraft.api.env=ELY"
            },
            "-Dely.authlib.userAuthEnv=ELY",
            "-Dely.authlib.fetchMissingSkinsByUsername=true",
            "-Dely.authlib.offlineProfileLookupUrl=https://skinsystem.ely.by/profile/",
        ]
    }
}

fn cached(jar: &Path, size: usize, hash: &str) -> bool {
    jar.symlink_metadata()
        .is_ok_and(|m| m.is_file() && m.len() == size as u64)
        && std::fs::read(jar).is_ok_and(|bytes| sha256_hex(&bytes) == hash)
}

type Pin = (&'static str, usize, &'static str);

fn select(libs: &Path, classpath: &[PathBuf]) -> Option<(usize, Pin)> {
    let root = libs.join("com/mojang/authlib");
    let mut found = None;
    for (slot, file) in classpath.iter().enumerate() {
        let Some(name) = file.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Some(version) = name
            .strip_prefix("authlib-")
            .and_then(|s| s.strip_suffix(".jar"))
        else {
            continue;
        };
        // Do not guess if the loader has supplied another authlib.
        if found.is_some()
            || !version.bytes().all(|b| b.is_ascii_digit() || b == b'.')
            || file.parent()? != root.join(version)
        {
            return None;
        }
        let pin = PINS
            .iter()
            .find(|(rev, _, _)| rev.split_once("-ely.").is_some_and(|(v, _)| v == version))?;
        found = Some((slot, *pin));
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_single_exact_mojang_coordinate_can_be_replaced() {
        let libs = Path::new("libraries");
        let jar = libs.join("com/mojang/authlib/4.0.43/authlib-4.0.43.jar");
        let files = [
            PathBuf::from("a.jar"),
            jar.clone(),
            PathBuf::from("client.jar"),
        ];
        let (index, pin) = select(libs, &files).unwrap();
        assert_eq!((index, pin.0), (1, "4.0.43-ely.6"));
        assert!(select(libs, &[jar.clone(), jar]).is_none());
        assert!(select(libs, &[libs.join("other/authlib-4.0.43.jar")]).is_none());
        assert!(select(
            libs,
            &[libs.join("com/mojang/authlib/4.0.44/authlib-4.0.44.jar")]
        )
        .is_none());
    }

    #[test]
    fn pins_are_unique_and_restrict_the_profile_lookup_to_https() {
        let mut seen = std::collections::HashSet::new();
        for &(revision, size, hash) in PINS {
            let (version, build) = revision.split_once("-ely.").unwrap();
            assert!(seen.insert(version) && build.parse::<u32>().is_ok());
            assert!(size < 512 * 1024 && size > 0);
            assert!(hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()));
            let ely = ElyAuthlib {
                classpath: vec![],
                revision,
            };
            let opts = ely.jvm_options();
            assert!(opts.contains(&"-Dely.authlib.fetchMissingSkinsByUsername=true"));
            assert!(opts.contains(
                &"-Dely.authlib.offlineProfileLookupUrl=https://skinsystem.ely.by/profile/"
            ));
            match version {
                "13.0.85" | "10.0.77" => assert_eq!(opts[0], "-Dminecraft.api.env=elyby"),
                "4.0.43" | "3.16.29" => assert_eq!(opts[0], "-Dminecraft.api.env=ELY"),
                _ => {}
            }
        }
    }

    #[test]
    fn ely_launch_rejects_a_loader_that_restores_the_original_jar() {
        let patch = ElyAuthlib {
            classpath: vec![],
            revision: "4.0.43-ely.6",
        };
        let patched = "lib/authlib-4.0.43-ely.6.jar";
        let original = "lib/authlib-4.0.43.jar";
        for cp in [
            original.to_string(),
            format!("{patched}:{original}"),
            "game.jar".into(),
        ] {
            let mut args = vec!["-cp".into(), cp, "Main".into()];
            assert!(patch.configure_launch(&mut args, ":").is_err());
        }
        for separator in [":", ";"] {
            let mut args = vec![
                "-cp".into(),
                format!("other.jar{separator}{patched}{separator}client.jar"),
                "Main".into(),
            ];
            patch.configure_launch(&mut args, separator).unwrap();
            assert!(args.iter().any(|a| a == "-Dminecraft.api.env=ELY"));
            assert!(!args.iter().any(|a| a.starts_with("-javaagent:")));
        }
    }

    #[tokio::test]
    #[ignore = "downloads pinned public Ely.by libraries to a temporary directory"]
    async fn live_ely_libraries_keep_vanilla_intact() {
        let dir = std::env::temp_dir().join(format!("nyx-ely-authlib-{}", std::process::id()));
        for version in [
            "1.5.21", "3.16.29", "4.0.43", "6.0.57", "10.0.77", "13.0.85",
        ] {
            let original = dir.join(format!(
                "com/mojang/authlib/{version}/authlib-{version}.jar"
            ));
            write_bytes_atomic(&original, b"original").unwrap();
            let cp = vec![original.clone(), dir.join("client.jar")];
            let patch = ElyAuthlib::prepare(&dir, &cp).await.unwrap();
            let (_, (_, size, hash)) = select(&dir, &cp).unwrap();
            assert!(cached(&patch.classpath[0], size, hash));
            assert_eq!(patch.classpath[1], cp[1]);
            assert_eq!(std::fs::read(&original).unwrap(), b"original");
            assert_eq!(cp[0], original);
            assert!(!patch.classpath.contains(&original));
            let mut corrupt = std::fs::read(&patch.classpath[0]).unwrap();
            corrupt[0] ^= 1;
            std::fs::write(&patch.classpath[0], corrupt).unwrap();
            assert!(!cached(&patch.classpath[0], size, hash));
            let repaired = ElyAuthlib::prepare(&dir, &cp).await.unwrap();
            assert!(cached(&repaired.classpath[0], size, hash));
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
