use nyx_launcher_lib::engine;

#[tokio::test]
#[ignore = "uses the live CurseForge catalog"]
async fn launcher_search_and_files() -> Result<(), String> {
    for (kind, query, game, loader, order) in [
        ("modpack", "", "", "", 6),
        ("mod", "sodium", "1.21.4", "fabric", 1),
        ("shader", "", "", "", 2),
        ("resourcepack", "", "", "", 2),
        ("datapack", "", "", "", 2),
    ] {
        let (hits, total) = engine::cf_search(
            query.into(),
            kind.into(),
            game.into(),
            loader.into(),
            0,
            20,
            order,
        )
        .await?;
        let first = hits
            .first()
            .ok_or_else(|| format!("{kind}: empty search"))?;
        println!("{kind}: {total} hits, first {}", first.name);
        assert!(hits.len() <= 20 && hits.len() as u64 <= total);
        let files = engine::cf_files(first.id, game.into()).await?;
        assert!(
            files.iter().any(|f| !f.server_pack && f.id > 0),
            "{kind}: no client files"
        );
    }
    Ok(())
}

#[tokio::test]
#[ignore = "uses the live CurseForge catalog"]
async fn modpack_pages_and_client_versions() -> Result<(), String> {
    let mut ids = std::collections::HashSet::new();
    for index in [0, 80, 9980] {
        let (hits, total) = engine::cf_search(
            String::new(),
            "modpack".into(),
            String::new(),
            String::new(),
            index,
            20,
            6,
        )
        .await?;
        assert_eq!(hits.len(), 20);
        assert!(total >= 10000);
        assert!(hits.iter().all(|h| h.id != 0 && ids.insert(h.id)));
        println!("index {index}: {total} projects, first ID {}", hits[0].id);
        let files = engine::cf_files(hits[0].id, String::new()).await?;
        assert!(files.iter().any(|f| f.id > 0 && !f.server_pack));
    }
    Ok(())
}
