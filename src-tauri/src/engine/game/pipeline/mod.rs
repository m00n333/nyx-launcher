// The Play button as a pipeline: Plan → Prepare → Start → Watch.
//
// Plan reads the build, its settings and the version descriptions and decides what the launch
// needs (plan.rs, no disk writes, no network). Prepare is a graph of tasks (graph.rs): the
// account's session, Java, the client, the libraries, the natives, the assets, the loader and the
// network checks of the launch run side by side, a Forge/NeoForge installer waits for Java, the
// client and the libraries, and the mods of the build (our mod, the skin mod, missing
// dependencies) are put in place next to all that. Start builds the command line from the plan
// and starts Java (launch.rs, `start_game`); Watch follows the game until it exits (`watch_game`).
// Before, all of it was one function and every step waited for the one before it.
pub(crate) mod graph;
pub(crate) mod plan;
pub(crate) mod progress;
pub(crate) mod warm;

use self::graph::{work_begins, Graph, Node};
use self::plan::*;
use super::launch::{offline_keeping_uuid, server_join_target, start_game, QuickTarget, StartSpec};
use super::launch_perf::{GraphFacts, LaunchPerf};
use super::launch_pre::{prepare_skin_server, Preflight, SkinJob, Ygg};
use crate::engine::*;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;
use tauri::AppHandle;

pub(crate) use self::progress::lane_emit;

/// Where the account of a launch comes from.
pub(crate) enum AuthSource {
    /// Credentials already made (the autotest, a caller inside the core).
    Ready(Auth),
    /// The account the window named. Its session is issued next to the install, not before it.
    Account(Option<AuthArgs>),
}

impl AuthSource {
    /// The skin server this account will have if its session comes: the description is asked for
    /// at once and thrown away if it does not.
    fn expected_yggdrasil(&self) -> String {
        match self {
            AuthSource::Ready(a) => a.yggdrasil.clone(),
            AuthSource::Account(Some(a)) if a.kind.as_deref() == Some("ely") => ELY_SERVER.into(),
            AuthSource::Account(_) => String::new(),
        }
    }

    fn pending(&self) -> bool {
        matches!(self, AuthSource::Account(Some(a)) if a.kind.as_deref() == Some("ely"))
    }
}

/// Who plays: the session and the nick the game starts with.
struct Who {
    auth: Auth,
    nick: String,
}

async fn sign_in(app: AppHandle, source: AuthSource, nick: String) -> Result<Arc<Who>, String> {
    let (auth, nick) = match source {
        AuthSource::Ready(auth) => (auth, nick),
        AuthSource::Account(args) => {
            let r = match args {
                Some(a) if a.kind.as_deref() == Some("ely") => {
                    resolve_ely(a.account_id.as_deref().unwrap_or_default()).await?
                }
                other => resolve_launch_auth(&app, other).await,
            };
            (r.auth, r.nick.unwrap_or(nick))
        }
    };
    // the nick lands on the command line and in an argfile
    Ok(Arc::new(Who {
        auth,
        nick: launch_nick(&nick),
    }))
}

/// What the skin server came to: the session the game starts with (offline if the server did not
/// answer) and the authlib-injector agent with the description handed to it.
struct Skin {
    auth: Auth,
    ely: Option<ElyAuthlib>,
    agent: Option<String>,
    prefetched: Option<String>,
    held: Option<Arc<GameAgent>>,
}

// authlib-injector redirects Yggdrasil to a custom auth server. Without the
// agent the game would authenticate against Mojang with a non-Mojang token
// and fail session checks, so a failure here falls back to offline mode.
// Метаданные сервера входа лаунчер берёт сам и отдаёт агенту готовыми:
// иначе authlib-injector качает их из игры при старте, и сбой DNS у игрока
// или 502 на выкатке роняет игру до окна (2.0.122, 25.09.2026: 13 игроков
// за 6 часов). Сети нет даже у лаунчера — игра идёт офлайн, а не падает.
async fn skin_server(
    app: AppHandle,
    who: Node<Arc<Who>>,
    ready: Node<Arc<Ready>>,
    started: Option<SkinJob>,
) -> Result<Arc<Skin>, String> {
    let w = who.get().await?;
    let mut auth = w.auth.clone();
    let without_agent = |auth: Auth, ely| {
        Arc::new(Skin {
            auth,
            ely,
            agent: None,
            prefetched: None,
            held: None,
        })
    };
    if auth.yggdrasil.is_empty() {
        return Ok(without_agent(auth, None));
    }
    if auth.yggdrasil == ELY_SERVER {
        let game = ready.get().await?;
        work_begins();
        match ElyAuthlib::prepare(&game.libraries_dir, &game.classpath).await {
            Ok(patch) => return Ok(without_agent(auth, Some(patch))),
            Err(reason) => warn(&app, &format!("Ely.by: {reason}. Запускаем с authlib-injector. На серверах без текстур скины могут не отображаться.")),
        }
    }
    work_begins();
    let ygg = match started {
        Some((url, job)) if url == auth.yggdrasil => match job.answer().await {
            Some(done) => done,
            None => prepare_skin_server(url).await,
        },
        _ => prepare_skin_server(auth.yggdrasil.clone()).await,
    };
    match ygg {
        Ygg::Ready(jar, meta) => {
            use base64::Engine as _;
            let prefetched = format!(
                "-Dauthlibinjector.yggdrasil.prefetched={}",
                base64::engine::general_purpose::STANDARD.encode(meta.to_string())
            );
            let agent = format!(
                "-javaagent:{}={}",
                jar.path.to_string_lossy(),
                auth.yggdrasil
            );
            Ok(Arc::new(Skin {
                auth,
                ely: None,
                agent: Some(agent),
                prefetched: Some(prefetched),
                held: Some(Arc::new(jar)),
            }))
        }
        Ygg::NoReply(e) | Ygg::NoAgent(e) if auth.yggdrasil == ELY_SERVER => {
            Err(format!("Ely.by: {e}"))
        }
        Ygg::NoReply(e) => {
            warn(
                &app,
                &format!(
                    "Сервер скинов не ответил ({}) — запускаем в офлайн-режиме",
                    e
                ),
            );
            auth = offline_keeping_uuid(&auth);
            Ok(without_agent(auth, None))
        }
        Ygg::NoAgent(e) => {
            warn(
                &app,
                &format!(
                    "Сервер скинов недоступен ({}) — запускаем в офлайн-режиме",
                    e
                ),
            );
            auth = offline_keeping_uuid(&auth);
            Ok(without_agent(auth, None))
        }
    }
}

/// Milliseconds of each step of the mods step, in the order they ran.
struct ModLaps {
    from: std::time::Instant,
    list: Vec<(&'static str, u64)>,
}

impl ModLaps {
    fn start() -> Self {
        ModLaps {
            from: std::time::Instant::now(),
            list: vec![],
        }
    }

    fn lap(&mut self, step: &'static str) {
        let now = std::time::Instant::now();
        let ms = now.saturating_duration_since(self.from).as_millis() as u64;
        self.from = now;
        match self.list.iter_mut().find(|(name, _)| *name == step) {
            Some((_, total)) => *total += ms,
            None => self.list.push((step, ms)),
        }
    }
}

/// What the mods step left the build with, for the launch's statistics.
#[derive(Default)]
struct ModsOut {
    no_mod: &'static str,
    /// What each step of this node took, for the launch's statistics.
    laps: Vec<(&'static str, u64)>,
}

struct ModsAsk {
    profile: String,
    loader: String,
    game_version: String,
    game_dir: PathBuf,
}

/// Housekeeping of the build before the game reads it: a broken Forge mod that is
/// in the build twice.
async fn mods_step(app: AppHandle, ask: ModsAsk, access: Node<()>) -> Result<Arc<ModsOut>, String> {
    let ModsAsk {
        profile,
        loader,
        game_version,
        game_dir,
    } = ask;
    access.get().await?;
    std::fs::create_dir_all(game_dir.join("mods")).ok();
    if loader == "fabric" && !running_games().iter().any(|p| p == &profile) {
        let dir = game_dir.clone();
        let _ = spawn_blocking_held(move |_| drop_broken_remap_cache(&dir)).await;
    }
    work_begins();
    let mut laps = ModLaps::start();
    let modded = matches!(loader.as_str(), "fabric" | "quilt" | "forge" | "neoforge");
    let mut out = ModsOut {
        no_mod: "vanilla",
        ..ModsOut::default()
    };
    laps.lap("skinMod");
    if modded {
        let gone = take_back_broken_boost_mods(&profile);
        if !gone.is_empty() {
            warn(
                &app,
                &format!(
                    "Буст FPS убрал из сборки мод, с которым игра не запускается: {}",
                    gone.join("; ")
                ),
            );
        }
    }
    // A mod with its own loading screen asks, in a window macOS never shows, to be named in
    // fml.toml and exits the game when told yes: the build hangs before its window. One such mod
    // is named here; with several only the player knows which to keep.
    if modded && matches!(loader.as_str(), "forge" | "neoforge") {
        let dir = game_dir.clone();
        if let Ok(EarlyWindow::Manual { jars }) =
            spawn_blocking_held(move |_| settle_early_window(&dir)).await
        {
            warn_early_window(
                &app,
                &EarlyWindowNotice {
                    profile: profile.clone(),
                    mods: jars,
                },
            );
        }
    }
    if loader == "forge" {
        let off = resolve_legacy_duplicates(&profile, &game_version).await;
        if !off.is_empty() {
            warn(
                &app,
                &format!(
                    "Выключили лишнюю копию мода: {}. Этот мод уже есть в сборке внутри другого файла, а с двумя копиями Forge не запускается",
                    off.join(", ")
                ),
            );
        }
    }
    laps.lap("rest");
    out.laps = laps.list;
    Ok(Arc::new(out))
}

/// Longest the launch looks for the mods the build is missing before it starts without them.
const DEPS_BUDGET: std::time::Duration = std::time::Duration::from_secs(30);

/// Missing dependencies of the build's mods, put in before the game: a mod that requires another
/// one the build does not have stops the loader before the window (17.5 % of all crashes).
async fn deps_step(
    app: AppHandle,
    profile: String,
    mods: Node<Arc<ModsOut>>,
) -> Result<u32, String> {
    mods.get().await?;
    work_begins();
    match tokio::time::timeout(DEPS_BUDGET, settle_launch_deps(&app, &profile)).await {
        Ok(found) if !found.removed_required.is_empty() => {
            let details = found
                .removed_required
                .iter()
                .map(|(id, by)| format!("«{}» нужен моду «{}»", id, by))
                .collect::<Vec<_>>()
                .join("; ");
            Err(format!("Нельзя запустить сборку после удаления мода: {}. Отключи зависящий мод или установи удалённый снова.", details))
        }
        Ok(found) => {
            report_dep_steps(&app, &found.steps);
            if !found.installed.is_empty() {
                warn(
                    &app,
                    &format!("Доставили зависимость: {}", found.installed.join(", ")),
                );
            }
            // A build the loader will refuse is not started into the crash: the window offers to find
            // the mod, update the one built for another game, or switch it off. Asked once; Play
            // again starts it as it is.
            if !found.refitted.is_empty() {
                warn(
                    &app,
                    &format!("Подобрали версию: {}", found.refitted.join(", ")),
                );
            }
            let problems = found.problems();
            if !problems.is_empty() && problems_first_time(&profile, &problems) {
                let game_version = load_profiles()
                    .into_iter()
                    .find(|p| p.name == profile)
                    .map(|p| p.version)
                    .unwrap_or_default();
                let first = &problems[0];
                let reason = if first.kind == "wrong_game" {
                    format!(
                        "«{}» требует Minecraft {} (в сборке {})",
                        first.title, first.need, game_version
                    )
                } else {
                    format!("для «{}» нужна зависимость «{}»", first.title, first.need)
                };
                warn_mod_problems(
                    &app,
                    &ModProblemsNotice {
                        profile: profile.clone(),
                        game_version,
                        problems,
                    },
                );
                return Err(format!("Запуск отменён: {reason}"));
            }
            Ok(found.installed.len() as u32)
        }
        Err(_) => {
            // Out of time: what was written ahead of the network is good for two minutes, so the next
            // Play looks again instead of waiting a day.
            retry_soon(&profile);
            report_dep_steps(
                &app,
                &[DepStep {
                    id: String::new(),
                    result: "timeout",
                    source: "none",
                    ms: DEPS_BUDGET.as_millis() as u64,
                }],
            );
            Ok(0)
        }
    }
}

/// What Start needs from Prepare.
struct Ready {
    v: Value,
    main_class: String,
    classpath: Vec<PathBuf>,
    java: PathBuf,
    assets_root: PathBuf,
    natives_dir: PathBuf,
    libraries_dir: PathBuf,
}

impl Ready {
    fn of_version(i: &InstalledVersion) -> Ready {
        Ready {
            v: i.merged.v.clone(),
            main_class: i.merged.main_class.clone(),
            classpath: i.merged.classpath.clone(),
            java: i.java.clone(),
            assets_root: game_root().join("assets"),
            natives_dir: i.natives_dir.clone(),
            libraries_dir: i.root.join("libraries"),
        }
    }
}

/// Resolves with the launch's cancel: the graph is waited for next to it, so a cancel ends the wait
/// even while a step that never checks the flag (a session request) is still out.
async fn until_cancelled() -> String {
    loop {
        if cancelled() {
            return LAUNCH_CANCELLED.to_string();
        }
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    }
}

/// One launch, from the click to the game watched until it exits.
pub(crate) struct LaunchAsk {
    pub version_id: String,
    pub nick: String,
    pub with_fabric: bool,
    pub ram_mb: u32,
    pub profile: String,
    pub auth: AuthSource,
    pub quick: QuickTarget,
}

pub(crate) async fn launch(
    app: AppHandle,
    ask: LaunchAsk,
    perf: LaunchPerf,
) -> Result<String, String> {
    let LaunchAsk {
        version_id,
        nick,
        with_fabric,
        ram_mb,
        profile,
        auth: auth_source,
        quick,
    } = ask;
    check_cancel()?;
    let _slot = match claim_profile_start(&profile, || {
        emit(
            &app,
            "files",
            2.0,
            "Останавливаем прошлый запуск этой сборки…",
        )
    })
    .await
    {
        Ok(slot) => slot,
        // The first start of this build is still under way: there is no window to raise yet.
        Err(e) if e == ALREADY_STARTING => return Ok(OUTCOME_STARTING.into()),
        Err(e) => return Err(e),
    };
    if let Some(outcome) = super::launch::bring_forward_or_adopt(&app, &profile) {
        return Ok(outcome);
    }
    // What the in-game mod manager queued goes in before anything reads mods/.
    let queued_for = profile.clone();
    if let Err(e) = tokio::task::spawn_blocking(move || {
        super::mod_changes::apply_queued_mod_changes(&queued_for)
    })
    .await
    {
        eprintln!("[mod-changes] apply before launch: {}", e);
    }

    // ── Plan ────────────────────────────────────────────────────────────────────────────────
    let planned_at = Instant::now();
    let prof = load_profiles().into_iter().find(|p| p.name == profile);
    // The window may still hold the loader id the build was imported with
    // ("neoforge-21.1.233"); the stored build already has the game version.
    let version_id = match &prof {
        Some(p) if split_loader_version_id(&version_id).is_some() => p.version.clone(),
        _ => version_id,
    };
    let loader_id = prof.as_ref().map(|p| p.loader_id()).unwrap_or_else(|| {
        if with_fabric {
            "fabric".into()
        } else {
            "vanilla".into()
        }
    });
    let loader_ver = prof.as_ref().and_then(|p| p.loader_version.clone());
    let game_version = prof
        .as_ref()
        .map(|p| p.version.clone())
        .unwrap_or_else(|| version_id.clone());
    // Settings are read before install so a user-provided Java path can skip the
    // bundled JRE download instead of replacing it afterwards.
    let settings: Value = std::fs::read(profile_dir(&profile).join("millida-settings.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or(Value::Null);
    share_common_before_launch(&profile);
    fit_lang_to_version(&profile, &game_version);
    let game_dir = profile_dir(&profile);
    // the descriptor is a file in the profile folder: it is honoured only for
    // a build the core itself installed from the catalogue
    // The network checks of this launch start now and run next to the install; each is awaited
    // where its answer is needed. A refusal from the access check still stops the launch.
    let mut pre = Preflight::start(&auth_source.expected_yggdrasil());
    let modded = matches!(
        loader_id.as_str(),
        "fabric" | "quilt" | "forge" | "neoforge"
    );
    // The lobby may have prepared this very build a moment ago (warm.rs): then nothing is fetched
    // or checked again and Play is the start.
    let prepared = warm::take(&profile, &version_id, &loader_id, loader_ver.as_deref());
    let route = if prepared.is_some() {
        Route::Prepared
    } else {
        Route::Version
    };
    let shape = prepare_graph(&PlanInput {
        route,
        loader: &loader_id,
        needs_installer: false,
        checks: &pre.planned,
        auth_pending: auth_source.pending(),
        deps: modded,
        log4j: needs_log4j_config(&game_version),
        natives: true,
    });
    let plan_ms = planned_at.elapsed().as_millis() as u64;

    // ── Prepare ─────────────────────────────────────────────────────────────────────────────
    perf.pause();
    let mut g = Graph::new(Some(launch_board(&app)), Some(perf.clone()));
    let pending = auth_source.pending();
    let who: Node<Arc<Who>> = if pending {
        g.spawn(
            "auth",
            "auth",
            None,
            sign_in(app.clone(), auth_source, nick),
        )
    } else {
        Node::from_future(sign_in(app.clone(), auth_source, nick))
    };
    let java_pick = |g: &mut Graph| -> Node<Option<PathBuf>> {
        let (app, profile) = (app.clone(), profile.clone());
        g.spawn("java-pick", "java", Some((0.0, 60.0)), async move {
            resolve_profile_java(&app, &profile).await
        })
    };
    let warm = prepared.is_some();
    let ready: Node<Arc<Ready>> = match prepared {
        Some(version) => Node::ready(Arc::new(Ready::of_version(&version))),
        None => {
            let pick = java_pick(&mut g);
            let ask = VersionAsk {
                version_id: version_id.clone(),
                loader: loader_id.clone(),
                loader_version: loader_ver.clone(),
                mode: Mode::Fetch,
            };
            let installed = prepare_version(&mut g, &app, ask, pick);
            Node::from_future(
                async move { Ok(Arc::new(Ready::of_version(&*installed.get().await?))) },
            )
        }
    };
    let skin: Node<Arc<Skin>> = g.spawn(
        "skin-server",
        "net",
        None,
        skin_server(app.clone(), who.clone(), ready.clone(), pre.take_skin()),
    );
    let mods: Node<Arc<ModsOut>> = {
        let ask = ModsAsk {
            profile: profile.clone(),
            loader: loader_id.clone(),
            game_version: game_version.clone(),
            game_dir: game_dir.clone(),
        };
        g.spawn(
            "mods",
            "mods",
            None,
            mods_step(app.clone(), ask, Node::ready(())),
        )
    };
    let deps: Node<u32> = if shape.iter().any(|n| n.name == "deps") {
        g.spawn(
            "deps",
            "mods",
            None,
            deps_step(app.clone(), profile.clone(), mods.clone()),
        )
    } else {
        Node::ready(0)
    };
    // Everything the start needs; the first failure ends the launch and stops the rest, and so does
    // a cancel.
    let all =
        async { futures::try_join!(ready.get(), mods.get(), deps.get(), skin.get(), who.get()) };
    let (ready, mods, deps, skin, who) = tokio::select! {
        done = all => done?,
        stop = until_cancelled() => return Err(stop),
    };
    let done = g.done();
    let own_ms = |name: &str| {
        done.iter()
            .find(|d| d.name == name)
            .map(|d| d.ended_ms.saturating_sub(d.began_ms))
    };
    perf.graph(GraphFacts {
        plan_ms,
        prep_ms: g.elapsed().as_millis() as u64,
        crit: done.last().map(|d| d.name).unwrap_or(""),
        nodes: done.len() as u32,
        warm,
        deps,
        auth_ms: own_ms("auth"),
        no_mod: mods.no_mod,
        mod_token: "",
        mods_ms: own_ms("mods"),
        deps_ms: own_ms("deps"),
        mods_laps: mods.laps.clone(),
    });
    drop(g);

    // ── Start ───────────────────────────────────────────────────────────────────────────────
    super::launch_perf::enter("spawn");
    check_cancel()?;
    emit(&app, "launch", 92.0, "Запускаем игру…");
    let heap = HeapAsk::of(&profile, ram_mb);
    let machine = Machine::now();
    let ram = launch_heap(&heap, &machine, None);
    let chosen = heap_for(&heap, &machine);
    if ram < chosen {
        eprintln!(
            "[launch] heap {chosen}M cut to {ram}M: the system keeps its share of the memory"
        );
    }
    if let Some(bad) = settings["jvmArgs"].as_str().and_then(rejected_jvm_arg) {
        // Second line of defence: the setting may have been written by a build
        // that stored the value unchecked.
        warn(
            &app,
            &format!(
                "Аргумент JVM «{}» пропущен — такие лаунчер не передаёт",
                bad
            ),
        );
    }
    let platform = Platform::host();
    let quick_server = quick.server.clone();
    let runtime = if skin.agent.is_some() {
        let bin = ready.java.clone();
        tokio::task::spawn_blocking(move || runtime_for_agent(&bin))
            .await
            .map_err(|e| e.to_string())
            .and_then(|made| made)
    } else {
        Ok(ready.java.clone())
    };
    let (java, auth, agent, prefetched) = match runtime {
        Ok(java) => (
            java,
            skin.auth.clone(),
            skin.agent.as_deref(),
            skin.prefetched.as_deref(),
        ),
        Err(e) if skin.auth.yggdrasil == ELY_SERVER => return Err(format!("Ely.by: {e}")),
        Err(e) => {
            warn(
                &app,
                &format!(
                    "Сервер скинов недоступен ({}) — запускаем в офлайн-режиме",
                    e
                ),
            );
            (
                ready.java.clone(),
                offline_keeping_uuid(&skin.auth),
                None,
                None,
            )
        }
    };
    let join_target = match quick.server.as_deref() {
        Some(sv) => Some(server_join_target(&game_version, sv).await),
        None => None,
    };
    let java_major = java_major_of_bin(&ready.java);
    let mut args = jvm_args(&ArgsInput {
        v: &ready.v,
        main_class: &ready.main_class,
        classpath: skin
            .ely
            .as_ref()
            .map_or(&ready.classpath, |ely| &ely.classpath),
        nick: &who.nick,
        game_dir: &game_dir,
        assets_root: &ready.assets_root,
        natives_dir: &ready.natives_dir,
        libraries_dir: &ready.libraries_dir,
        auth: &auth,
        agent,
        prefetched,
        ram_mb: ram,
        settings: &settings,
        boost_on: settings["fpsBoost"].as_bool().unwrap_or(false),
        auto_tune: heap.auto_tune,
        world: quick.world.as_deref(),
        server: join_target.as_deref().map(|sv| (game_version.as_str(), sv)),
        java_major,
        platform: &platform,
    });
    if let Some(ely) = &skin.ely {
        ely.configure_launch(&mut args, platform.path_sep())?;
    }
    // The class archive of the JVM (Java 19+): the game reads it on every start after the first.
    // A catalogue pack keeps its own arguments and is left alone.
    if skin.ely.is_none()
        && !super::cds::blocked_by_agent(&args)
        && super::cds::wanted(
            &settings,
            java_major,
            settings["jvmArgs"].as_str().unwrap_or(""),
        )
    {
        if let (Some(major), Some(dir)) = (java_major, super::cds::folder()) {
            super::cds::add_to(
                &mut args,
                &super::cds::archive_path(&dir, &profile, &game_version, &loader_id, major),
            );
        }
    }
    check_cancel()?;
    let env = game_env();
    // ── Start, then Watch (launch.rs) ───────────────────────────────────────────────────────
    start_game(
        app,
        StartSpec {
            profile,
            nick: who.nick.clone(),
            game_dir,
            argfile_end: super::launch::argfile_end(&args, &auth.token),
            args,
            env,
            java,
            settings,
            quick_server,
            agent: skin.held.clone(),
            ely_log: (auth.yggdrasil == ELY_SERVER).then(|| match &skin.ely {
                Some(ely) => format!("[Nyx] Ely.by classpath: authlib-{}.jar; missing skins: https://skinsystem.ely.by/profile/", ely.revision),
                None => "[Nyx] Ely.by fallback: authlib-injector 1.2.8; no username lookup".into(),
            }),
        },
        &perf,
    )
    .await
}
