// Everything about starting and maintaining the game: Java, install, launch, crashes, worlds, server ping. This file only wires up the modules.
mod account_switch;
mod ansi_path;
mod cds;
mod common_share;
mod crashcause;
mod crashfix;
mod display;
mod early_window;
mod earlyexit;
mod fpsboost;
mod gameserver;
mod gamewin;
mod goodrun;
mod gpu;
mod install;
mod java;
mod launch;
mod launch_guard;
mod launch_hooks;
mod launch_perf;
mod launch_pre;
mod legacy_dups;
mod linux_tools;
#[cfg_attr(not(any(windows, target_os = "linux")), allow(dead_code))]
mod livelog;
mod loader_sums;
mod loaders;
mod mcmeta;
mod mic_sign;
mod mod_changes;
pub(crate) mod nbt;
mod pack_keep;
mod perfpins;
mod ping;
mod pipeline;
mod playtime;
mod presets;
mod repair;
mod serversdat;
mod session_kick;
mod shaders;
mod tuning;
mod world_packs;
mod worldmgr;
mod worlds;

pub use account_switch::{last_launch, LastLaunch};
pub(crate) use ansi_path::{
    ansi_readable_as_is, ansi_safe_args, ansi_safe_path, args_need_file, drop_argfile_later,
    write_argfile, ARGFILE_NAME,
};
pub use common_share::*;
pub(crate) use crashcause::maven_range;
pub use crashfix::*;
pub(crate) use display::apply_display_backend;
pub(crate) use early_window::{settle_early_window, EarlyWindow, EarlyWindowNotice};
pub(crate) use earlyexit::*;
pub use fpsboost::*;
pub(crate) use gameserver::*;
pub use gpu::*;
pub use install::*;
pub use java::*;
pub use launch::*;
pub use launch_guard::*;
pub use launch_hooks::{launch_hooks, set_launch_hooks, LaunchHooks};
pub use launch_perf::note_launch_prep;
pub use legacy_dups::*;
pub use linux_tools::{linux_tools_state, set_linux_tools, LinuxTools};
pub use livelog::{live_log_snapshot, LiveLogSnapshot};
pub(crate) use loader_sums::*;
pub use loaders::*;
pub(crate) use mcmeta::*;
pub(crate) use mic_sign::grant_java_microphone;
pub use pack_keep::*;
pub use perfpins::pins_exist;
pub use ping::*;
pub(crate) use pipeline::lane_emit;
pub use pipeline::warm::{warm_in_background, warm_launch, WarmOutcome};
pub use playtime::*;
pub use presets::{
    apply_gfx_preset, choose_gfx_preset, gfx_preset_state, gfx_unchosen_builds, revert_gfx_preset,
    FpsRecord, GfxPresetState,
};
pub use repair::*;
pub use serversdat::*;
pub use shaders::*;
pub use tuning::*;
pub use world_packs::*;
pub use worldmgr::*;
pub use worlds::*;
