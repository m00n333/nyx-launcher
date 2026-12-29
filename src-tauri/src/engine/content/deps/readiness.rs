// The Builds screen reads enabled manifests without consulting the launch miss cache.
// Only opening the repair dialog can install files. Always report a fresh scan afterwards.
use super::*;

#[derive(Default, serde::Serialize)]
pub struct BuildCheck {
    checked: usize,
    issues: Vec<ModProblem>,
    installed: Vec<String>,
    locked: bool,
    blocking: bool,
}

fn blocks_launch(kind: &str, pack: bool) -> bool {
    matches!(kind, "game" | "disabled") || (!pack && kind == "missing")
}

#[test]
fn pack_hints_do_not_block_launch() {
    for kind in ["missing", "conflict", "loader", "version"] {
        assert!(!blocks_launch(kind, true));
    }
    assert!(blocks_launch("missing", false));
    assert!(blocks_launch("disabled", true));
    assert!(blocks_launch("game", true));
}

fn inspect(
    mods: &[LocalMeta],
    runs: &[String],
    game: &str,
    loader_version: Option<&str>,
) -> BuildCheck {
    let mut report = BuildCheck {
        checked: mods.len(),
        ..Default::default()
    };
    let mut add = |kind, title, need, file| {
        report.issues.push(ModProblem {
            kind,
            title,
            need,
            file,
        })
    };
    for (id, by) in launch_missing(mods, runs, &runs[0], loader_version) {
        add("missing", by, id, String::new());
    }
    for g in wrong_game_mods(mods, runs, game) {
        add("game", g.title, g.range, g.file);
    }
    for d in unmet_launch_demands(mods, runs) {
        add(
            "version",
            d.by_title,
            format!("{} {}", d.on_title, d.range),
            d.by_file,
        );
    }
    for m in mods {
        let Some((_, breaks)) = relations_on(m, runs) else {
            let loader = if m.loaders.is_empty() {
                m.loader.clone()
            } else {
                m.loaders.join(", ")
            };
            add("loader", shown_title(m), loader, m.file_name.clone());
            continue;
        };
        for rule in breaks {
            if let Some(other) = mods.iter().find(|o| {
                o.file_name != m.file_name
                    && answers_for(o, &rule.id)
                    // An embedded library or alias has no known version of its own.
                    && (rule.range == "*" || (o.mod_id == rule.id
                        && o.version.starts_with(|c: char| c.is_ascii_digit())
                        && (exact_range(&rule.range) || rule.range.starts_with(['[', '(']))
                        && version_satisfies(&o.version, &rule.range)))
            }) {
                add(
                    "conflict",
                    shown_title(m),
                    shown_title(other),
                    m.file_name.clone(),
                );
            }
        }
    }
    report
}

pub async fn check_build(profile: &str, repair: bool) -> Result<BuildCheck, String> {
    let _slot = if repair {
        Some(claim_profile_start(profile, || {}).await?)
    } else {
        None
    };
    let build = load_profiles()
        .into_iter()
        .find(|p| p.name == profile)
        .ok_or("Сборка не найдена")?;
    let ctx = ctx_of(profile, "mod");
    if ctx.loader_id == "vanilla" {
        return Ok(BuildCheck::default());
    }
    let runs: Vec<_> = std::iter::once(ctx.loader_id.clone())
        .chain(ctx.bridge.iter().cloned())
        .collect();
    let modpack = modpack_info(profile)["slug"]
        .as_str()
        .is_some_and(|s| !s.is_empty());
    let mut attempted = HashSet::new();
    let mut installed = Vec::new();
    loop {
        let key = repair.then(|| folder_key(profile));
        let mods = active_mods(profile, !ctx.bridge.is_empty()).await?;
        let mut report = inspect(
            &mods,
            &runs,
            &build.version,
            build.loader_version.as_deref(),
        );
        report.locked = refuse_author_locked(profile, "mod").is_err();
        let off = kept_off_mod_ids(profile);
        let removed = removed_mod_ids(profile);
        for issue in &mut report.issues {
            let id = issue.need.to_ascii_lowercase();
            if issue.kind == "missing" && (off.contains(&id) || removed.contains(&id)) {
                issue.kind = "disabled";
            }
        }
        let next = report
            .issues
            .iter()
            .find(|i| i.kind == "missing" && !attempted.contains(&i.need));
        let Some(next) =
            next.filter(|_| repair && !report.locked && attempted.len() < LAUNCH_DEPS_MAX)
        else {
            report.installed = installed;
            report.blocking = report
                .issues
                .iter()
                .any(|issue| blocks_launch(issue.kind, modpack));
            return Ok(report);
        };
        if running_games().iter().any(|name| name == profile) {
            return Err("Игра запущена".into());
        }
        let id = &next.need;
        attempted.insert(id.clone());
        let range = demanded_range(&mods, &runs, id);
        let Ok((Ok((pick, _)), _)) = tokio::time::timeout(
            std::time::Duration::from_secs(25),
            pick_launch_dep(&ctx, id, &range),
        )
        .await
        else {
            continue;
        };
        if pick.kind != "mod"
            || (range != "*" && !version_satisfies(&pick.node.version_number, &range))
            || installed_index(profile).has(&pick.node.project_id, &pick.node.title)
            || !pick.node.file_name.ends_with(".jar")
            || safe_child(
                &profile_dir(profile).join(content_dir("mod")),
                &pick.node.file_name,
            )?
            .exists()
        {
            continue;
        }
        if Some(folder_key(profile)) != key
            || !load_profiles().iter().any(|p| {
                p.name == profile
                    && p.version == build.version
                    && p.loader_id() == ctx.loader_id
                    && p.loader_version == build.loader_version
            })
        {
            return Err("Сборка изменилась во время проверки".into());
        }
        refuse_author_locked(profile, "mod")?;
        if install_pick(&ctx, &pick).await.is_ok() {
            installed.push(pick.node.title);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn jar(id: &str) -> LocalMeta {
        LocalMeta {
            file_name: format!("{id}.jar"),
            title: id.into(),
            mod_id: id.into(),
            loader: "fabric".into(),
            version: "1.0".into(),
            kind: "mod".into(),
            ..Default::default()
        }
    }
    #[test]
    fn readiness_rescans_required_and_provided_ids() {
        let runs = ["fabric".into()];
        let mut a = jar("a");
        a.requires = vec!["lib".into(), "minecraft".into()];
        let before = inspect(&[a.clone()], &runs, "1.21.4", None);
        assert_eq!(before.issues.len(), 1);
        assert_eq!(before.issues[0].need, "lib");
        let mut b = jar("b");
        b.provides.push("lib".into());
        assert!(inspect(&[a, b], &runs, "1.21.4", None).issues.is_empty());
    }
    #[test]
    fn embedded_library_does_not_inherit_the_container_version() {
        let mut a = jar("a");
        let mut b = jar("bundle");
        b.provides.push("embedded".into());
        a.breaks.push(BreakRule {
            id: "embedded".into(),
            range: "<2".into(),
        });
        let mut mods = [a, b];
        let runs = ["fabric".into()];
        assert!(inspect(&mods, &runs, "1.21", None).issues.is_empty());
        mods[0].breaks[0].range = "*".into();
        assert_eq!(
            inspect(&mods, &runs, "1.21", None).issues[0].kind,
            "conflict"
        );
    }

    #[test]
    fn readiness_reports_loader_conflicts_and_versions() {
        let mut a = jar("a");
        let b = jar("b");
        let mut c = jar("c");
        c.loader = "forge".into();
        a.relations.push(LoaderRelations {
            loader: "fabric".into(),
            game_range: ">=1.22".into(),
            breaks: vec![BreakRule {
                id: "b".into(),
                range: "*".into(),
            }],
            require_ranges: vec![BreakRule {
                id: "b".into(),
                range: ">=2".into(),
            }],
            ..Default::default()
        });
        let report = inspect(&[a, b, c], &["fabric".into()], "1.21.4", None);
        for kind in ["game", "loader", "version", "conflict"] {
            assert!(report.issues.iter().any(|i| i.kind == kind), "{kind}");
        }
    }
}
