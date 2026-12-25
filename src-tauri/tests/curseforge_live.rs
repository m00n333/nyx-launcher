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
