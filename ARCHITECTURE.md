# How Nyx Launcher is built

Russian version: [ARCHITECTURE.ru.md](ARCHITECTURE.ru.md)

This document is for people who are going to change the code. It describes the actual
state of the repository: the layers, the borders between them, the security rules, the way
the game starts, and the steps to add a new IPC command.

## Three layers

```
src/**                     React 19 + TypeScript, the webview. Display and input only.
   |  invoke(cmd, args)  ^  window events
   v                     |
src-tauri/src/lib.rs       registration of IPC commands, plugins, app start
src-tauri/src/commands/**  thin wrappers: parse arguments, call the engine
   |
   v
src-tauri/src/engine/**    the engine: network, files, install, launch, accounts
src-tauri/src/secrets.rs   token storage (never leaves for the webview)
```

The rule of the border: the webview does not know secrets and does not work with
file system paths directly. Anything that needs the disk, processes or tokens is a core command.
The frontend works with profile names, account IDs and job keys.

Top-level files of the core:

- [src-tauri/src/main.rs](src-tauri/src/main.rs): the entry point, calls `run()`.
- [src-tauri/src/lib.rs](src-tauri/src/lib.rs): builds the Tauri app:
  registers commands with `generate_handler!`, sets up the window and handles errors.
- [src-tauri/src/tray.rs](src-tauri/src/tray.rs): the tray icon and showing the window.
- [src-tauri/src/secrets.rs](src-tauri/src/secrets.rs): local secret
  storage.

## Engine map

### core: [src-tauri/src/engine/core](src-tauri/src/engine/core)

| Module | Purpose |
| --- | --- |
| [http.rs](src-tauri/src/engine/core/http.rs) | the only `reqwest::Client` (built once, with system TLS roots and a webpki fallback), retries, downloads with sha1/sha256/sha512 and size checks, resuming |
| [jobs.rs](src-tauri/src/engine/core/jobs.rs) | registry of running installs by key: cancel, progress, protection against two installs of the same thing |
| [paths.rs](src-tauri/src/engine/core/paths.rs) | `data_dir()` and `game_root()`, moving the game folder, atomic json writes, cache size and cleanup, Flatpak detection |
| [archive.rs](src-tauri/src/engine/core/archive.rs) | unpacking zip through checked paths |
| [safepath.rs](src-tauri/src/engine/core/safepath.rs) | `safe_join`, `safe_child`, `safe_file_name`: the only place that validates untrusted paths |
| [crash.rs](src-tauri/src/engine/core/crash.rs) | the panic hook and the log of crashes of the launcher itself |
| [dedup.rs](src-tauri/src/engine/core/dedup.rs) | shared file storage between instances: `objects/<xx>/<sha1>`, hard links instead of copies, installing without downloading a file we already have, garbage collection |
| [proc.rs](src-tauri/src/engine/core/proc.rs) | starting child processes without a console window popping up on Windows |

### game: [src-tauri/src/engine/game](src-tauri/src/engine/game)

`mcmeta.rs`: the Mojang version manifest and parsing the version json.
`install.rs`: downloading the client, libraries and assets (in parallel, with
hash checks), installing Fabric, Quilt, Forge and NeoForge, building the classpath.
`java.rs`: choosing the major Java version, downloading Eclipse Temurin through the Adoptium
API, checking JRE integrity (`jvm.cfg`), a custom Java path, the JDK from the
SDK extension inside Flatpak.
`launch.rs`: building arguments, starting the JVM, reading logs, tracking running games,
stopping them, recognizing crashes.
`worlds.rs`, `serversdat.rs`: the game's worlds and server list, Quick Play.
`nbt.rs`: NBT with a full round trip. `level.dat` is read and rewritten with it.
`worldmgr.rs`: the world manager: a world card from `level.dat` (mode, difficulty,
version, seed, icon, size), rename, copy, zip export and import,
restoring a backup as a separate world.
`tuning.rs`: automatic choice of memory and GC profile for the machine and the number of mods
(`GC_FLAGS` is the common source for the auto mode and for "FPS Boost").
`crashfix.rs`: turns a crash into actions: disable the mod the loader names,
raise memory, install the needed Java. `apply_crash_fix` does exactly one.
`ping.rs`: server ping over the Minecraft protocol.
`playtime.rs`: play time statistics.

### content: [src-tauri/src/engine/content](src-tauri/src/engine/content)

`modrinth.rs`: search and install of projects. The content type decides the folder
(`mods`, `resourcepacks`, `shaderpacks`, `datapacks`, `saves`).
`curseforge.rs`: the same for CurseForge. Search, project and fingerprint
requests go through the public keyless `https://api.curse.tools` mirror; files
are downloaded from `*.forgecdn.net` and checked against their sha1.
`localmeta.rs`, `scan.rs`: recognizing files that are already in the folder: first
sha1 on Modrinth, then everything unrecognized by the CurseForge fingerprint
(`fingerprint.rs`, MurmurHash2 without whitespace bytes: CurseForge does not
search files by hash at all). Also metadata parsing. The links of a mod (`mod_id`, `provides`, `requires`,
`breaks`) are read from the jar too, so dependencies are visible even for files that are not in the catalogs.
`deps.rs`: one dependency resolver for both catalogs. `dep_plan` builds
the install preview (what gets pulled in, what is optional, what conflicts),
`install_required` installs hard dependencies transitively, `audit_deps`
checks an instance that is already built. Install and preview use the same
code, so they cannot differ.
`updates.rs`: checking and applying content updates.

### profiles: [src-tauri/src/engine/profiles](src-tauri/src/engine/profiles)

`store.rs`: `profiles.json`, create, rename, duplicate, delete.
`mods.rs`, `groups.rs`: instance contents, groups.
`imports.rs`: finding installs of other launchers (Prism, MultiMC, ATLauncher,
GDLauncher, CurseForge, Modrinth App, common `.minecraft`) and importing an instance.
`packfile.rs`: importing a pack file (`.mrpack`, CurseForge archives).
`export.rs`: exporting an instance to `.mrpack`.
`backups.rs`: a world backup to zip.
`logs.rs`: reading launcher and game logs; log redaction helpers live in
`core/redact.rs`.

### accounts: [src-tauri/src/engine/accounts](src-tauri/src/engine/accounts)

Microsoft sign-in opens the system browser and returns through a loopback address.
The [sign-in handler](src-tauri/src/engine/accounts/microsoft.rs) obtains a profile through Xbox Live, XSTS and Minecraft Services.
Use `NYX_MS_CLIENT_ID` for your own registration. The legacy `ADEQUATE_MS_CLIENT_ID` is supported.
Rust handles [session refresh](src-tauri/src/engine/accounts/session.rs).

### skins: [src-tauri/src/engine/skins](src-tauri/src/engine/skins)

`mojang.rs`: the profile, uploading a skin and changing a cape through Minecraft Services.
`library.rs`: the local library of skins and capes.
`authlib.rs`: installing authlib-injector to sign in to your own Yggdrasil.
`csl.rs`: CustomSkinLoader helpers for modded instances and local skin mod state.
`heads.rs`: rendering and caching avatar heads (Microsoft skin, local library, public Mojang lookup).

### FPS Boost: [src-tauri/src/engine/game/fpsboost.rs](src-tauri/src/engine/game/fpsboost.rs)

A per-instance mode. It installs speed-up mods for its loader (Sodium/Embeddium and
the like), turns on a GC profile for the JVM and lowers heavy graphics settings in
`options.txt`. Everything it changed is written to the profile settings file (kept under
the legacy name `millida-settings.json`; `fpsBoostMods`, `fpsBoostVideo`), so turning it
off removes exactly its own mods and restores exactly the previous setting values.

## Interface and security

[App.tsx](src/App.tsx) manages UI state and selects a [screen](src/screens).
On first launch, [WelcomeModal](src/screens/WelcomeModal.tsx) offers language and appearance choices.
[Translations](src/i18n/index.ts) use Russian text as keys. English ships in the initial bundle and other translations load on demand.
[Appearance](src/appearance.ts) and [styles](src/styles.css) keep theme and layout independent.

The [API layer](src/api.ts) calls commands with `invoke` and subscribes to events with `onEvent`.
Validate arguments and paths in Rust before writing files. Use the [path checks](src-tauri/src/engine/core/safepath.rs)
when unpacking archives and the [vault](src-tauri/src/secrets.rs) for tokens.
Keep credentials out of logs. The [WebView configuration](src-tauri/tauri.conf.json) restricts content sources.
Preserve `ru.adequate.launcher`, the `adequate.*` keys, the `nodra-theme` file format and internal `nodra*` names.

## How the game starts

The `launch_profile` and `quick_play` commands use the [game launcher](src-tauri/src/engine/game/launch.rs).
The [pipeline](src-tauri/src/engine/game/pipeline/mod.rs) plans the files and dependencies needed before Java starts.

1. **Profile.** The game version, the loader and its version come from `profiles.json`.
   The JVM arguments, window size and the
   chosen Java come from the profile settings file (legacy name `millida-settings.json`) in the instance folder. Settings are read before the install, so that a custom Java path
   cancels the JRE download, instead of cancelling it after the fact.
2. **Version and loader.** `prepare_version` (`install.rs`) downloads the manifest,
   the version json, the client, libraries and assets (in parallel, with hash checks),
   then installs the loader: Fabric and Quilt from their meta APIs, Forge and NeoForge
   through the official installer from maven. The result is the final version json,
   the main class and the classpath in the order from the version json.
3. **Java.** `ensure_java` takes the major version from the version json, looks for an already downloaded JRE,
   checks its integrity and downloads Temurin if needed.
4. **Arguments.** `plan::jvm_args` over `build_args_on` fills in the Mojang substitutions (paths, assets,
   natives, session). On top of that it adds `-Xmx`, a Log4Shell mitigation
   (`-Dlog4j2.formatMsgNoLookups=true`, and for 1.7–1.11.2 a replacement logger
   config), user JVM arguments, the GC profile of the "FPS Boost" mode
   (`fpsboost.rs`, placed before the user ones, so the player's own flag wins), window
   size, Quick Play.
5. **Session.** For a Microsoft account, the token, uuid and xuid are filled in. For
   Yggdrasil accounts, the `-javaagent` of authlib-injector is added. If the agent could not be installed,
   the launch honestly goes offline with a warning, and does not pretend to be
   online.
6. **Process.** The JVM starts with the instance folder as the working directory, without a console window on
   Windows. stdout and stderr are read into `logs/launcher-latest.log` and streamed to
   the interface. An instant exit counts as a failed launch, not as a session.
   Running games are kept in `RUNNING` (profile → pid). A stop on request
   marks the pid, so a non-zero exit code is not taken for a crash.

During all this, progress goes out as the `launch-progress` event and warnings as
`launch-warning`.

## Adding and testing a command

1. Implement the operation in the [engine](src-tauri/src/engine) and add a thin `#[tauri::command]` wrapper under [commands](src-tauri/src/commands).
2. Register it in [lib.rs](src-tauri/src/lib.rs). The [build script](src-tauri/build.rs) reads that list.
3. Type the arguments and response in [api.ts](src/api.ts) and call the wrapper from the relevant screen.
4. Check success and failure cases. Run the [project checks](CONTRIBUTING.md) and exercise the command with `bun run tauri dev`.

## Data on disk

- Launcher data is kept under the legacy folder name `data_dir()/net.millida.launcher` for compatibility: `profiles.json`,
  `secrets.bin`, `device.key`, `game-root.txt`, downloaded JREs in `java/`.
  On Windows this is `%APPDATA%`, on macOS `~/Library/Application Support`,
  on Linux `~/.local/share`.
- Game files are in `game_root()`, by default `<data>/minecraft`: `versions`,
  `libraries`, `assets`, `natives`, `runtime` and `profiles/<instance name>`.
  You can move the folder (`set_game_dir`), and the path is remembered in `game-root.txt`.
  If the disk is not available, the core reports an error, and does not pretend there are no instances.
