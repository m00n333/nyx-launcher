// Light background: when nobody looks at the launcher (tray, running game) the main window
// and its WebView2 are destroyed, and the tray click builds them again. While there is no
// window only this core works: the in-game presence beat, the live-online beat, one process-memory sample every
// 30 minutes (only when usage statistics are on), an update check every 6 hours and, when a
// release is found and no game runs, its download to the updates folder (checked by signature,
// installed when the player quits from the tray). The network calls go through the same API
// client as the window's.
//! Лёгкий фон лаунчера (решение владельца 26.10.2026).
//!
//! По крестику (если включено «в трей») и при запуске игры окно `main` не прячется, а
//! уничтожается: вместе с ним завершается всё дерево `msedgewebview2.exe`, в диспетчере
//! остаётся один `nyx-launcher.exe`. Клик по значку в трее собирает окно заново из той
//! же конфигурации (`tauri.conf.json`), и страница открывается на том экране, где её
//! оставили: экран хранится здесь, в ядре, а не в странице, которой больше нет.
//!
//! Окно не уничтожается, пока ядро что-то ставит (задачи `jobs`) или страница держит то,
//! что живёт только в ней (звонок, установка, которую ведёт интерфейс): тогда оно
//! прячется, WebView2 усыпляется (`TrySuspend`), в трее пишется «Скачивается…», и
//! выгрузка случается сама, когда работа кончится.
//!
//! Что без окна делает ядро:
//! - события, нужные странице, складываются в очередь и отдаются новой странице после
//!   `frontend_ready`: `game-exit` / `game-crash` (телеметрия выхода, экран «Починить»),
//!   `game-perf` (кадры для «Почему лагало», с отметкой времени), `game-server` (куда зашёл
//!   игрок), `session-kicked`, `pack-access-lost`. У каждого своё ограничение размера
//!   (`RULES`), лишнее отбрасывается. Вылет игры и потеря доступа к платной сборке сами
//!   открывают окно, «сервер не принял вход» — системное уведомление;
//! - пока идёт игра — тот же удар присутствия, что слала страница (раз в 50 с, сервер
//!   держит игрока в сети 60 с): друзья видят «в игре», игровые часы засчитываются.
//!   В трее без игры ударов нет;
//! - замер памяти: собственный процесс и процессы WebView2 — при выгрузке, через 20 с
//!   после неё, раз в 30 минут и после открытия окна. Только при включённой статистике;
//! - проверка обновления раз в 6 часов, системное уведомление о новой версии и, пока игра не
//!   идёт, загрузка её на диск (подпись проверяется): скачанное не пропадает с окном, а «Выход»
//!   из трея ставит его.
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

pub const MAIN: &str = "main";

/// Local only: how often a parked window looks whether the core's installs are done.
const JOBS_POLL: Duration = Duration::from_secs(5);
/// The page gets its listeners up a moment after it reports ready.
const REPLAY_DELAY: Duration = Duration::from_millis(2500);
/// Replayed events go out in small portions: a fresh page should not choke on an hour of frame reports.
const REPLAY_CHUNK: usize = 30;
const REPLAY_PAUSE: Duration = Duration::from_millis(20);
const MAX_SCREEN: usize = 64;

static UNLOADED: AtomicBool = AtomicBool::new(false);
static PARKED: AtomicBool = AtomicBool::new(false);
/// Parked with the page put to sleep (`TrySuspend`): it cannot answer anything, not even a tray «Выход».
static ASLEEP: AtomicBool = AtomicBool::new(false);
static REOPENING: AtomicBool = AtomicBool::new(false);
/// The window was asked for before the start window was in Tauri's list (`reopen_step`).
static SHOW_WHEN_READY: AtomicBool = AtomicBool::new(false);
/// 1 for the window the app started with, +1 for each rebuilt one.
static GENERATION: AtomicU32 = AtomicU32::new(1);
/// A newer unload or a reopened window ends the previous background loop.
static EPOCH: AtomicU64 = AtomicU64::new(0);
static STARTED: Mutex<Option<Instant>> = Mutex::new(None);

struct Resume {
    screen: Option<String>,
}

static RESUME: Mutex<Resume> = Mutex::new(Resume { screen: None });
static QUEUE: Mutex<Queue> = Mutex::new(Queue::new());
/// The page of a rebuilt window listens only after it reported ready and got what was queued.
/// The window the app started with is always considered listening, as before.
static PAGE_UP: AtomicBool = AtomicBool::new(true);

/// A result nobody can act on is still written to the log with its reason, never dropped silently.
/// True when it was a failure.
fn log_failure<T, E: std::fmt::Display>(what: &str, result: Result<T, E>) -> bool {
    match result {
        Ok(_) => false,
        Err(e) => {
            eprintln!("[background] {what}: {e}");
            true
        }
    }
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// The main window was destroyed on purpose and the app keeps running in the tray.
pub fn unloaded() -> bool {
    UNLOADED.load(Ordering::SeqCst)
}

/// Hidden, waiting for work that lives in it to finish before it is unloaded.
pub fn parked() -> bool {
    PARKED.load(Ordering::SeqCst)
}

/// Hidden and put to sleep while the core finishes its installs: there is a window, but nobody in it to answer.
pub fn page_asleep() -> bool {
    PARKED.load(Ordering::SeqCst) && ASLEEP.load(Ordering::SeqCst)
}

/// This page is a rebuilt window, not the one the app started with.
pub fn reopened() -> bool {
    GENERATION.load(Ordering::SeqCst) > 1
}

pub fn mark_started() {
    let mut s = lock(&STARTED);
    if s.is_none() {
        *s = Some(Instant::now());
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    Game,
    Tray,
    Autostart,
}

/// What holds the window: work that lives only in the page.
#[allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Hold {
    Install,
    Call,
    /// «Играть» is pressed and the page has not handed the launch to the core yet (sign-in, pack
    /// refresh, graphics preset). Closing the window now would cancel the launch.
    Launch,
}

#[allow(dead_code)]
impl Hold {
    pub fn parse(s: Option<&str>) -> Option<Hold> {
        match s? {
            "install" => Some(Hold::Install),
            "call" => Some(Hold::Call),
            "launch" => Some(Hold::Launch),
            _ => None,
        }
    }
}

/// Who keeps the window alive. The difference decides how the window waits:
/// - `Page`: work that lives only in the page (an install it drives, a call). The page must keep
///   running, so WebView2 is not put to sleep, and the core does not look at its own jobs: the page
///   calls unload again when its work is over. Cutting in on the page's own steps (a next mod
///   after the core finished the previous one) tore down half-installed builds.
/// - `Core`: installs the core runs itself. They finish without the page, so it may sleep, and the
///   core unloads the window when the last job is done.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Keeper {
    Page(Hold),
    Core,
}

impl Keeper {
    fn sleeps_page(self) -> bool {
        self == Keeper::Core
    }

    fn polls_core_jobs(self) -> bool {
        self == Keeper::Core
    }

    fn status(self) -> Option<&'static str> {
        match self {
            Keeper::Core | Keeper::Page(Hold::Install) => Some("Скачивается… окно закроется само"),
            Keeper::Page(Hold::Call) => Some("Идёт звонок"),
            Keeper::Page(Hold::Launch) => None,
        }
    }
}

/// None: unload now. Some: park the window instead. The page's own work wins over the core's jobs.
fn keeper_for(page: Option<Hold>, core_jobs: usize) -> Option<Keeper> {
    page.map(Keeper::Page)
        .or((core_jobs > 0).then_some(Keeper::Core))
}

/// One look of a parked window at the core's jobs.
#[derive(Debug, PartialEq, Eq)]
enum Poll {
    /// A newer unload or reopened window took over, or the app is leaving.
    Stop,
    /// The player opened the window again: nothing to unload.
    Back,
    Wait,
    Unload,
}

fn poll_step(
    current_epoch: bool,
    parked: bool,
    exiting: bool,
    visible: bool,
    jobs_left: usize,
) -> Poll {
    if !current_epoch || !parked || exiting {
        Poll::Stop
    } else if visible {
        Poll::Back
    } else if jobs_left == 0 {
        Poll::Unload
    } else {
        Poll::Wait
    }
}

fn clean_screen(screen: Option<String>) -> Option<String> {
    let s = screen?.trim().to_string();
    let ok = !s.is_empty()
        && s.len() <= MAX_SCREEN
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'/');
    ok.then_some(s)
}

/// Destroys the main window (or parks it while something still lives in it).
/// Returns "unloaded", "held" or "skipped" (for logs and tests of the callers).
pub fn unload(
    app: &AppHandle,
    _reason: Reason,
    page_hold: Option<Hold>,
    screen: Option<String>,
) -> &'static str {
    if crate::exiting() {
        return "skipped";
    }
    let Some(window) = app.get_webview_window(MAIN) else {
        return "skipped";
    };
    if let Some(s) = clean_screen(screen) {
        lock(&RESUME).screen = Some(s);
    }
    if let Some(keeper) = keeper_for(page_hold, crate::engine::active_jobs().len()) {
        park(app, &window, keeper);
        return "held";
    }
    PARKED.store(false, Ordering::SeqCst);
    ASLEEP.store(false, Ordering::SeqCst);
    UNLOADED.store(true, Ordering::SeqCst);
    crate::tray::set_status(None);
    let _ = app.emit("window-visibility", false);
    if window.destroy().is_err() {
        UNLOADED.store(false, Ordering::SeqCst);
        crate::tray::hide_main(app);
        return "skipped";
    }
    "unloaded"
}

fn park(app: &AppHandle, window: &tauri::WebviewWindow, keeper: Keeper) {
    PARKED.store(true, Ordering::SeqCst);
    ASLEEP.store(keeper.sleeps_page(), Ordering::SeqCst);
    crate::tray::hide_main(app);
    if keeper.sleeps_page() {
        crate::webview_health::set_suspended(window, true);
    }
    crate::tray::set_status(keeper.status());
    if !keeper.polls_core_jobs() {
        return;
    }
    // Installs the core runs finish without the page; the page's own ones call
    // unload again when they are done.
    let epoch = EPOCH.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(JOBS_POLL).await;
            let step = poll_step(
                EPOCH.load(Ordering::SeqCst) == epoch,
                parked(),
                crate::exiting(),
                crate::tray::main_visible(&app),
                crate::engine::active_jobs().len(),
            );
            match step {
                Poll::Stop => return,
                Poll::Back => {
                    PARKED.store(false, Ordering::SeqCst);
                    ASLEEP.store(false, Ordering::SeqCst);
                    crate::tray::set_status(None);
                    return;
                }
                Poll::Wait => {}
                Poll::Unload => {
                    let h = app.clone();
                    let queued = app.run_on_main_thread(move || {
                        if parked() && !crate::tray::main_visible(&h) {
                            unload(&h, Reason::Tray, None, None);
                        }
                    });
                    log_failure("the parked window was not unloaded", queued);
                    return;
                }
            }
        }
    });
}

/// The parked window came back on screen.
pub fn unpark(app: &AppHandle) {
    if PARKED.swap(false, Ordering::SeqCst) {
        ASLEEP.store(false, Ordering::SeqCst);
        crate::tray::set_status(None);
        if let Some(w) = app.get_webview_window(MAIN) {
            crate::webview_health::set_suspended(&w, false);
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Reopen {
    /// A window is there (or the app is leaving): nothing to build.
    Nothing,
    /// No window, but none was unloaded either: the one the app starts with is still being built.
    WaitForFirst,
    Build,
}

/// Only a window this module destroyed is built again. Tauri lists the start window only after its
/// WebView2 is up, and that wait pumps messages: a second start (shortcut clicked again, a link) is
/// handled inside it and found no window. Building one then gave two windows under the label `main`;
/// Tauri keeps one entry per label, so when either was unloaded the other lost its entry and every
/// call from its page failed with "failed to acquire webview reference" (Play first: 438 players in
/// 3 days on Windows, 30.11.2026).
fn reopen_step(exiting: bool, has_window: bool, unloaded: bool) -> Reopen {
    if exiting || has_window {
        Reopen::Nothing
    } else if !unloaded {
        Reopen::WaitForFirst
    } else {
        Reopen::Build
    }
}

/// Builds the main window again from its configuration. Runs off the main
/// thread: building a window synchronously from an event handler deadlocks on
/// Windows (tauri#4121).
pub fn reopen(app: &AppHandle) {
    match reopen_step(
        crate::exiting(),
        app.get_webview_window(MAIN).is_some(),
        unloaded(),
    ) {
        Reopen::Nothing => return,
        Reopen::WaitForFirst => {
            SHOW_WHEN_READY.store(true, Ordering::SeqCst);
            return;
        }
        Reopen::Build => {}
    }
    if REOPENING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let built = build_main(&app);
        REOPENING.store(false, Ordering::SeqCst);
        if built {
            crate::tray::show_main(&app);
        }
    });
}

/// Called from `setup`, once the start window is in Tauri's list: a show asked for while it was being built is done
/// now, even for a start at login that hid it, since the player started the launcher again. Counted (`window_early_show`)
/// to see how often a second window used to be built there.
pub fn first_window_ready(app: &AppHandle) {
    if !SHOW_WHEN_READY.swap(false, Ordering::SeqCst) {
        return;
    }
    crate::tray::show_main(app);
}

fn build_main(app: &AppHandle) -> bool {
    if crate::exiting() {
        return false;
    }
    let Some(config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == MAIN)
        .cloned()
    else {
        return false;
    };
    let window =
        match tauri::WebviewWindowBuilder::from_config(app, &config).and_then(|b| b.build()) {
            Ok(w) => w,
            Err(e) => {
                eprintln!("[background] main window was not rebuilt: {e}");
                return false;
            }
        };
    GENERATION.fetch_add(1, Ordering::SeqCst);
    EPOCH.fetch_add(1, Ordering::SeqCst);
    // Set before the window counts as alive: events wait for the page's frontend_ready.
    PAGE_UP.store(false, Ordering::SeqCst);
    crate::cli::page_reset();
    UNLOADED.store(false, Ordering::SeqCst);
    crate::attach_main(app, &window);
    true
}

/// How the core keeps one kind of event for a page that is not there. Every kind has its own
/// room, so a long session's frame reports cannot push out the game's exit.
struct Rule {
    event: &'static str,
    /// How many are kept at most.
    cap: usize,
    /// When full: drop the oldest (true: the newest facts matter) or refuse the new one.
    keep_newest: bool,
    /// What a repeat of the same payload means for the queue.
    repeat: Repeat,
    /// Add `at` (ms since epoch) to an object payload: the page judges old reports by their own time.
    stamp: bool,
    /// Older entries are not worth showing; 0 keeps them.
    max_age_ms: u64,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Repeat {
    /// Every one counts.
    Keep,
    /// Same as the last queued one: skipped (the player only walked into the same server again).
    SkipLast,
    /// Same as any queued one: skipped (one question per refused server).
    SkipAny,
}

const HOUR_MS: u64 = 60 * 60 * 1000;

const RULES: &[Rule] = &[
    Rule {
        event: "game-exit",
        cap: 16,
        keep_newest: false,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: 0,
    },
    Rule {
        event: "game-crash",
        cap: 16,
        keep_newest: false,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: 0,
    },
    Rule {
        event: "overlay-open",
        cap: 16,
        keep_newest: false,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: 0,
    },
    Rule {
        event: "pack-access-lost",
        cap: 8,
        keep_newest: false,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: 0,
    },
    // The game showed no window for minutes while the launcher was unloaded for it: the rebuilt page asks.
    Rule {
        event: "game-stuck",
        cap: 8,
        keep_newest: false,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: HOUR_MS,
    },
    Rule {
        event: "session-kicked",
        cap: 8,
        keep_newest: true,
        repeat: Repeat::SkipAny,
        stamp: false,
        max_age_ms: 0,
    },
    Rule {
        event: "game-server",
        cap: 16,
        keep_newest: true,
        repeat: Repeat::SkipLast,
        stamp: false,
        max_age_ms: 12 * HOUR_MS,
    },
    // The mod reports every 5 s: an hour of play is 720 reports.
    // The game's account menu (accounts/bridge.rs) works while the launcher window is unloaded: what it asked for waits for the page.
    Rule {
        event: "accounts:add",
        cap: 1,
        keep_newest: true,
        repeat: Repeat::SkipLast,
        stamp: false,
        max_age_ms: 5 * 60 * 1000,
    },
    Rule {
        event: "accounts:switched",
        cap: 4,
        keep_newest: true,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: HOUR_MS,
    },
    Rule {
        event: "accounts:switch-failed",
        cap: 4,
        keep_newest: true,
        repeat: Repeat::Keep,
        stamp: false,
        max_age_ms: HOUR_MS,
    },
    Rule {
        event: "game-perf",
        cap: 720,
        keep_newest: true,
        repeat: Repeat::Keep,
        stamp: true,
        max_age_ms: 6 * HOUR_MS,
    },
];

fn rule_for(event: &str) -> Option<&'static Rule> {
    RULES.iter().find(|r| r.event == event)
}

#[derive(Clone, Debug, PartialEq)]
struct Queued {
    event: String,
    payload: serde_json::Value,
    at: u64,
}

#[derive(Debug, Default)]
struct Queue {
    items: Vec<Queued>,
}

impl Queue {
    const fn new() -> Queue {
        Queue { items: Vec::new() }
    }

    /// True when the event was kept; false when the rules have no room or no use for it.
    fn push(&mut self, event: &str, mut payload: serde_json::Value, at: u64) -> bool {
        let Some(rule) = rule_for(event) else {
            return false;
        };
        let same = |q: &Queued| q.event == event && q.payload == payload;
        match rule.repeat {
            Repeat::Keep => {}
            Repeat::SkipLast => {
                if self
                    .items
                    .iter()
                    .rev()
                    .find(|q| q.event == event)
                    .is_some_and(same)
                {
                    return false;
                }
            }
            Repeat::SkipAny => {
                if self.items.iter().any(same) {
                    return false;
                }
            }
        }
        if self.items.iter().filter(|q| q.event == event).count() >= rule.cap {
            if !rule.keep_newest {
                return false;
            }
            if let Some(oldest) = self.items.iter().position(|q| q.event == event) {
                self.items.remove(oldest);
            }
        }
        if rule.stamp {
            if let Some(obj) = payload.as_object_mut() {
                obj.insert("at".into(), serde_json::json!(at));
            }
        }
        self.items.push(Queued {
            event: event.to_string(),
            payload,
            at,
        });
        true
    }

    /// Everything still worth showing, in the order it happened.
    fn take(&mut self, now: u64) -> Vec<Queued> {
        let mut items = std::mem::take(&mut self.items);
        items.retain(|q| match rule_for(&q.event) {
            Some(r) => r.max_age_ms == 0 || now.saturating_sub(q.at) <= r.max_age_ms,
            None => false,
        });
        items
    }
}

/// The page can hear an event right now. The window is there, and a rebuilt one got its queue.
fn page_listens(app: &AppHandle) -> bool {
    !unloaded() && PAGE_UP.load(Ordering::SeqCst) && app.get_webview_window(MAIN).is_some()
}

/// Emits to the main window, or keeps the events the next page must hear (`RULES`) and does
/// what cannot wait for a page: a crash or a lost paid pack opens the window, a refused
/// session shows a system notification.
pub fn emit_main<S: Serialize + Clone>(app: &AppHandle, event: &str, payload: S) {
    {
        let mut q = lock(&QUEUE);
        if !page_listens(app) {
            let Some(rule) = rule_for(event) else { return };
            let kept = match serde_json::to_value(payload) {
                Ok(value) => {
                    let notice = (event == "session-kicked")
                        .then(|| value.as_str().unwrap_or_default().to_string());
                    let kept = q.push(rule.event, value, now_ms());
                    drop(q);
                    if kept {
                        if let Some(addr) = notice {
                            notify_refused(&addr);
                        }
                    }
                    kept
                }
                Err(e) => {
                    eprintln!("[background] event {event} was not queued: {e}");
                    false
                }
            };
            // A crash wants the «Починить» screen (a card click has shown it already);
            // a lost paid pack was deleted under the player, who has to be told.
            if kept
                && (event == "game-crash" || event == "pack-access-lost" || event == "game-stuck")
            {
                crate::tray::show_main(app);
            }
            return;
        }
    }
    // overlay-open is the overlay's own event name too: only the launcher may hear it here.
    let sent = if event == "overlay-open" {
        app.emit_to(MAIN, event, payload)
    } else {
        app.emit(event, payload)
    };
    log_failure(&format!("event {event} was not delivered"), sent);
}

/// The server refused the session of a game that runs without the launcher window.
fn notify_refused(addr: &str) {
    crate::notify::show(
        &crate::engine::ui("Сессия устарела"),
        &format!(
            "{} {}",
            crate::engine::ui("Сервер не принял вход. Откройте лаунчер, чтобы обновить его:"),
            addr
        ),
    );
}

/// The page is up: hand it what happened while there was none, then let events go straight to it.
pub fn replay(app: &AppHandle) {
    if !reopened() && lock(&QUEUE).items.is_empty() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(REPLAY_DELAY).await;
        loop {
            let batch = {
                let mut q = lock(&QUEUE);
                let batch = q.take(now_ms());
                if batch.is_empty() {
                    // Under the same lock as the pushes: nothing can slip in between.
                    PAGE_UP.store(true, Ordering::SeqCst);
                }
                batch
            };
            if batch.is_empty() {
                return;
            }
            for (i, q) in batch.into_iter().enumerate() {
                if i > 0 && i % REPLAY_CHUNK == 0 {
                    tokio::time::sleep(REPLAY_PAUSE).await;
                }
                if let Err(e) = app.emit_to(MAIN, &q.event, q.payload) {
                    eprintln!("[background] queued {} was not delivered: {e}", q.event);
                }
            }
        }
    });
}

/// Performance events are not collected or sent by Nyx.
pub fn send_perf(_app: &AppHandle, _items: Vec<serde_json::Value>) {}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// (exiting, window in Tauri's list, unloaded by us) -> what a show does when the window is missing.
    #[test]
    fn only_an_unloaded_window_is_built_again() {
        let cases = [
            (
                (false, false, true),
                Reopen::Build,
                "unloaded into the tray or for the game: built again",
            ),
            (
                (false, false, false),
                Reopen::WaitForFirst,
                "start window still being built: a second one would share its label",
            ),
            (
                (false, true, true),
                Reopen::Nothing,
                "the unloaded window is not gone yet",
            ),
            (
                (false, true, false),
                Reopen::Nothing,
                "a window is there: it is only shown",
            ),
            (
                (true, false, true),
                Reopen::Nothing,
                "leaving: no window is built on the way out",
            ),
        ];
        for ((exiting, has_window, unloaded), want, why) in cases {
            assert_eq!(reopen_step(exiting, has_window, unloaded), want, "{why}");
        }
    }

    #[test]
    fn page_work_or_core_installs_hold_the_window() {
        assert_eq!(
            keeper_for(None, 0),
            None,
            "ничего не идёт — окно выгружается сразу"
        );
        assert_eq!(
            keeper_for(None, 2),
            Some(Keeper::Core),
            "ядро ставит — нельзя рвать прогресс на экране"
        );
        assert_eq!(
            keeper_for(Some(Hold::Call), 0),
            Some(Keeper::Page(Hold::Call)),
            "звонок живёт только в странице"
        );
        assert_eq!(
            keeper_for(Some(Hold::Launch), 0),
            Some(Keeper::Page(Hold::Launch)),
            "подготовка запуска живёт только в странице"
        );
    }

    #[test]
    fn a_failed_result_is_reported_not_swallowed() {
        assert!(log_failure("test", Err::<(), _>("нет окна")));
        assert!(!log_failure("test", Ok::<_, String>(1)));
    }

    #[test]
    fn the_page_is_never_put_to_sleep_under_its_own_work() {
        for hold in [Hold::Install, Hold::Call, Hold::Launch] {
            let k = Keeper::Page(hold);
            assert!(!k.sleeps_page(), "{hold:?}: TrySuspend останавливает таймеры и ожидания страницы, следующий шаг не стартует");
            assert!(
                !k.polls_core_jobs(),
                "{hold:?}: пустая очередь ядра между шагами страницы не конец её работы"
            );
        }
        assert!(
            Keeper::Core.sleeps_page() && Keeper::Core.polls_core_jobs(),
            "ядро доделывает установку без страницы"
        );
    }

    #[test]
    fn the_page_install_wins_over_the_core_jobs() {
        // Страница ведёт установку (мод за модом), а ядро в этот миг ещё качает один из модов:
        // решает страница, иначе опрос ядра выгрузил бы окно, как только скачивание кончилось.
        assert_eq!(
            keeper_for(Some(Hold::Install), 3),
            Some(Keeper::Page(Hold::Install))
        );
        assert!(!keeper_for(Some(Hold::Install), 3)
            .unwrap()
            .polls_core_jobs());
    }

    #[test]
    fn a_core_hold_unloads_only_when_the_jobs_are_over_and_nobody_looks() {
        assert_eq!(poll_step(true, true, false, false, 2), Poll::Wait);
        assert_eq!(poll_step(true, true, false, false, 0), Poll::Unload);
        assert_eq!(
            poll_step(true, true, false, true, 0),
            Poll::Back,
            "игрок открыл окно сам — выгружать нечего"
        );
        assert_eq!(
            poll_step(false, true, false, false, 0),
            Poll::Stop,
            "новая выгрузка или пересозданное окно сняли опрос"
        );
        assert_eq!(poll_step(true, false, false, false, 0), Poll::Stop);
        assert_eq!(
            poll_step(true, true, true, false, 0),
            Poll::Stop,
            "приложение закрывается"
        );
    }

    #[test]
    fn only_page_holds_the_tray_does_not_call_a_download() {
        assert_eq!(Keeper::Page(Hold::Launch).status(), None);
        assert_eq!(Keeper::Page(Hold::Call).status(), Some("Идёт звонок"));
        assert!(Keeper::Core.status().is_some());
        assert_eq!(Hold::parse(Some("launch")), Some(Hold::Launch));
        assert_eq!(Hold::parse(Some("sudo")), None);
    }

    #[test]
    fn resume_screen_is_a_plain_slug() {
        assert_eq!(clean_screen(Some("builds".into())), Some("builds".into()));
        assert_eq!(clean_screen(Some("  ".into())), None);
        assert_eq!(
            clean_screen(Some("<script>".into())),
            None,
            "экран приходит из страницы и уходит в новую"
        );
        assert_eq!(clean_screen(Some("x".repeat(65))), None);
    }

    /// Finding Н5: a hop to another server inside the game reaches the beat the core repeats without a window.
    #[test]
    fn events_the_page_needs_wait_for_it_and_the_rest_do_not() {
        for e in [
            "game-exit",
            "game-crash",
            "overlay-open",
            "game-perf",
            "game-server",
            "session-kicked",
            "pack-access-lost",
        ] {
            assert!(rule_for(e).is_some(), "{e} без окна теряется");
        }
        for e in [
            "game-log",
            "launch-progress",
            "install-progress",
            "window-visibility",
            "rewind-clip",
        ] {
            assert!(
                rule_for(e).is_none(),
                "{e} живёт, пока окно открыто, или читается с ядра при открытии"
            );
        }
    }

    fn q() -> Queue {
        Queue::new()
    }

    #[test]
    fn frame_reports_cannot_push_out_the_exit_of_the_game() {
        let mut queue = q();
        assert!(queue.push("game-exit", json!("Мир"), 1));
        for i in 0..5000u64 {
            queue.push("game-perf", json!({ "fps": 60, "i": i }), 2 + i);
        }
        let all = queue.take(10_000);
        assert_eq!(all[0].event, "game-exit", "порядок событий сохраняется");
        let perf: Vec<_> = all.iter().filter(|e| e.event == "game-perf").collect();
        assert_eq!(perf.len(), 720, "кадры ограничены часом игры");
        assert_eq!(
            perf.last().unwrap().payload["i"],
            4999,
            "при переполнении уходят старые кадры, а не свежие"
        );
        assert_eq!(perf[0].payload["i"], 5000 - 720);
    }

    #[test]
    fn frame_reports_carry_their_own_time_for_the_late_judge() {
        let mut queue = q();
        queue.push("game-perf", json!({ "fps": 20 }), 1_700_000_005_000);
        queue.push("game-exit", json!("Мир"), 1_700_000_006_000);
        let all = queue.take(1_700_000_010_000);
        assert_eq!(all[0].payload["at"], 1_700_000_005_000u64);
        assert!(
            all[1].payload.get("at").is_none(),
            "выход игры остаётся как был: имя сборки строкой"
        );
    }

    #[test]
    fn the_same_server_is_not_queued_twice_in_a_row_but_a_return_counts() {
        let mut queue = q();
        assert!(queue.push("game-server", json!("a.example"), 1));
        assert!(!queue.push("game-server", json!("a.example"), 2));
        assert!(
            queue.push("game-server", json!(""), 3),
            "выход в меню — тоже факт"
        );
        assert!(
            queue.push("game-server", json!("a.example"), 4),
            "вернулся на тот же сервер"
        );
        assert_eq!(queue.take(5).len(), 3);
    }

    #[test]
    fn a_refused_server_is_asked_about_once() {
        let mut queue = q();
        assert!(queue.push("session-kicked", json!("a.example"), 1));
        assert!(
            !queue.push("session-kicked", json!("a.example"), 2),
            "второй вопрос о том же сервере не нужен (и второго уведомления тоже)"
        );
        assert!(queue.push("session-kicked", json!("b.example"), 3));
    }

    #[test]
    fn full_critical_room_refuses_new_events_and_keeps_the_first_facts() {
        let mut queue = q();
        for i in 0..16 {
            assert!(queue.push("game-crash", json!(i), 1));
        }
        assert!(!queue.push("game-crash", json!(99), 2));
        assert_eq!(queue.take(3).len(), 16);
    }

    #[test]
    fn old_reports_of_a_forgotten_session_are_not_replayed() {
        let mut queue = q();
        queue.push("game-perf", json!({ "fps": 20 }), 1_000);
        queue.push("game-server", json!("a.example"), 1_000);
        queue.push("game-exit", json!("Мир"), 1_000);
        let day = 24 * HOUR_MS;
        let all = queue.take(1_000 + day);
        assert_eq!(
            all.len(),
            1,
            "кадры и адрес суточной давности устарели, выход игры нет"
        );
        assert_eq!(all[0].event, "game-exit");
    }

    #[test]
    fn unknown_events_are_not_kept() {
        let mut queue = q();
        assert!(!queue.push("rewind-clip", json!({}), 1));
        assert!(queue.take(2).is_empty());
    }
}
