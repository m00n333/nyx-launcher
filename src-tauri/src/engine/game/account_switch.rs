// Switching the account from inside the game: the build that runs is closed and the same build starts again
// under the other account, with the same version, loader, memory and the server or world it was opened into.
// The account list and the checks live in accounts/bridge.rs; this is only the game side of it.
use super::launch::QuickTarget;
use super::pipeline::AuthSource;
use crate::engine::AuthArgs;
use std::collections::HashMap;
use std::sync::Mutex;

/// What a launch of one build was asked for, enough to ask for it again.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LastLaunch {
    pub version_id: String,
    pub nick: String,
    pub with_fabric: bool,
    pub ram_mb: u32,
    pub world: Option<String>,
    pub server: Option<String>,
    pub account: LaunchedAs,
}

/// Who a launch ran as. Only an account the window named can be asked for again: credentials made
/// inside the core (the autotest) are not kept after the launch.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LaunchedAs {
    Window(Option<AuthArgs>),
    Core,
}

static LAST: Mutex<Option<HashMap<String, LastLaunch>>> = Mutex::new(None);

pub(super) fn remember(
    profile: &str,
    version_id: &str,
    nick: &str,
    with_fabric: bool,
    ram_mb: u32,
    auth: &AuthSource,
    quick: &QuickTarget,
) {
    let account = match auth {
        AuthSource::Account(args) => LaunchedAs::Window(args.clone()),
        AuthSource::Ready(_) => LaunchedAs::Core,
    };
    let mut guard = LAST.lock().unwrap_or_else(|e| e.into_inner());
    guard.get_or_insert_with(HashMap::new).insert(
        profile.to_string(),
        LastLaunch {
            version_id: version_id.to_string(),
            nick: nick.to_string(),
            with_fabric,
            ram_mb,
            world: quick.world.clone(),
            server: quick.server.clone(),
            account,
        },
    );
}

pub fn last_launch(profile: &str) -> Option<LastLaunch> {
    LAST.lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .and_then(|m| m.get(profile).cloned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_launch_of_a_build_is_remembered_and_replaced() {
        let quick = QuickTarget {
            world: None,
            server: Some("play.example.net".into()),
        };
        let account = AuthArgs {
            kind: Some("msa".into()),
            account_id: Some("acc-1".into()),
            ..AuthArgs::default()
        };
        remember(
            "switch-test",
            "1.20.1",
            "Steve",
            true,
            4096,
            &AuthSource::Account(Some(account.clone())),
            &quick,
        );
        let got = last_launch("switch-test").expect("remembered");
        assert_eq!(got.version_id, "1.20.1");
        assert_eq!(got.nick, "Steve");
        assert_eq!(got.server.as_deref(), Some("play.example.net"));
        assert_eq!(
            got.account,
            LaunchedAs::Window(Some(account)),
            "a relaunch must run as the account the player picked"
        );
        remember(
            "switch-test",
            "1.21",
            "Steve",
            false,
            0,
            &AuthSource::Ready(crate::engine::Auth::default()),
            &QuickTarget::default(),
        );
        let replaced = last_launch("switch-test").unwrap();
        assert_eq!(replaced.version_id, "1.21");
        assert_eq!(
            replaced.account,
            LaunchedAs::Core,
            "credentials made inside the core are never replayed"
        );
        assert!(last_launch("never-launched").is_none());
    }
}
