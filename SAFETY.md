# Where the launcher comes from and how to verify it

Russian version: [SAFETY.ru.md](SAFETY.ru.md)

> Nyx Launcher is an independent Minecraft launcher. To update, download a new version from Releases or build it from source.

## In short

1. This repository contains the complete source of the launcher. Launcher-specific online services are not part of it.
2. You can build the launcher yourself with the commands in [BUILDING.md](BUILDING.md).
3. Since 0.1.3 Nyx verifies the update package signature before installation. Automatic updates from GitHub Releases are opt-in. System package managers may request administrator privileges.

## What the launcher downloads and from where

Everything is visible in the code. Intercept the traffic and compare it with this table.

| What | From where | How it is checked |
| --- | --- | --- |
| Minecraft, Java, Fabric/Forge/NeoForge/Quilt | the official sites of Mojang, Adoptium/Azul and the loader projects | hashes from their own lists |
| Mods and modpacks | [Modrinth](https://modrinth.com) and CurseForge through the public `https://api.curse.tools` mirror | hashes from their metadata and files |
| Ely.by authlib | dl.freesmlauncher.org or files.pineconemc.ru | size and SHA-256 pinned in Nyx |
| The fallback authlib-injector agent | the project's site and its GitHub releases | sha256 |
| The table of pinned performance mods | shipped inside the launcher (`src-tauri/src/engine/game/perf-profiles.json`) | bundled with the build; files themselves come from Modrinth with hashes |
| Shaders and simple textures of the graphics levels | Modrinth, from fixed lists in [shaders.rs](src-tauri/src/engine/game/shaders.rs) and [presets.rs](src-tauri/src/engine/game/presets.rs) | hash of every file |
| The IP address of a host, when the system DNS cannot find it | the host name is asked over HTTPS from public DNS: Cloudflare `1.1.1.1`, Google `8.8.8.8`, Yandex `77.88.8.8`. Only after the system resolver failed or stayed silent. Nothing but the host name is sent | the connection still checks the site's certificate ([doh.rs](src-tauri/src/engine/core/doh.rs)) |

The launcher connects directly to the listed services where available.

## Ely.by

Starting with **0.2.2**, select **Accounts → Ely.by**. Nyx shows a one-time code and opens your system browser. If it does not open, visit [account.ely.by/code](https://account.ely.by/code). Check the address, the name **Nyx Launcher** and the code. Approve only requests you started yourself. Never share a code. Enter your password and second factor only on Ely.by.

Version 0.2.1 used an in-app password form. If you still see it, close it and check the version. You can remove an existing 0.2.1 session under Accounts, then sign in again using your browser.

### What Nyx receives

- The [core](src-tauri/src/engine/accounts/ely.rs) contacts the [Ely.by OAuth service](https://account.ely.by/.well-known/openid-configuration) directly over HTTPS. The public client ID is `nyx-launcher`. Independent builds can set their own public `NYX_ELY_CLIENT_ID` at build time.
- Nyx requests only profile access (`account_info`) and a game session (`minecraft_server_session`). It does not request email or a refresh token. The [sign-in window](src/screens/AccountsScreen.tsx) gets the confirmation code and then the record ID, account type, username and UUID.
- The [encrypted vault](src-tauri/src/secrets.rs) holds the game token. Minecraft receives it at launch. The [launch code](src-tauri/src/engine/game/launch.rs) keeps the token out of temporary argument files. The game, mods and programs that can inspect process arguments may still have access to it. Only run trusted builds.
- Removing an account deletes the local session and requests server-side revocation. If the server does not confirm revocation, Nyx warns you. Check permissions in your [Ely.by account](https://account.ely.by/). Revoking a token and removing app consent are separate actions.

### Ely.by skins

Since 0.2.3, the [account avatar](src-tauri/src/engine/skins/heads.rs) uses the public Ely.by profile by UUID and a PNG from ely.by over HTTPS. This lookup sends no token.

For Ely.by sessions, Nyx selects a [pinned authlib build](src-tauri/src/engine/skins/ely_authlib.rs) matching the installed version, keeping the original library intact. Missing skins may be requested by player name from `https://skinsystem.ely.by/profile/`. These requests disclose player names to Ely.by. Server plugins and mods may affect which texture wins. Other players need server or client support to see your skin.

The instance’s `logs/launcher-latest.log` shows the JAR on the `[Nyx] Ely.by classpath` line. If a compatible build is unavailable, Nyx warns you and uses authlib-injector without name lookup. Look for `[Nyx] Ely.by fallback` in the log.

### How to check

Open the source tag matching your version. From the project root, run these checks for the login form, OAuth responses, compatibility with existing sessions and the temporary argument file. They do not require a live account.

```sh
bun run test ely-security
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib engine::accounts::ely::
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib long_launch_keeps_credentials
```

On Linux you can also test sign-in and revocation with a test account. The command below opens the real Ely.by site. After approval, the test fetches the profile, removes the local session, revokes the test token and checks that Ely.by refuses it on reuse. If interrupted, review access in your Ely.by settings. This test uses a separate vault.

```sh
XDG_DATA_HOME="$(mktemp -d /tmp/nyx-ely-qa.XXXXXXXX)" cargo test --locked --manifest-path src-tauri/Cargo.toml --lib ely_live_sign_in_and_revoke -- --ignored
```

## How the launcher handles account data

| The fear | How it really works | Where to check |
| --- | --- | --- |
| The launcher will see your password | You enter the password on the Microsoft site; the launcher never receives it | [microsoft.rs](src-tauri/src/engine/accounts/microsoft.rs), `ms_client_id` |
| The token will go to a third party | The Microsoft token goes only to Microsoft and Mojang servers and is handed to the game itself at launch | [microsoft.rs](src-tauri/src/engine/accounts/microsoft.rs), [accounts.rs](src-tauri/src/commands/accounts.rs) |
| A site inside the launcher will grab the token | The interface never sees the token: the core strips it from the response | [session.rs](src-tauri/src/engine/accounts/session.rs), `keep_tokens` |
| The launcher will rummage through files or run anything | The interface has no access to the disk or the command line, only to the core's commands | [capabilities/default.json](src-tauri/capabilities/default.json) |

Tokens are stored only on your computer, in an encrypted file ([secrets.rs](src-tauri/src/secrets.rs)).
The encryption prevents carrying the file to another PC. No launcher can protect you from a virus that already sits on your computer.

Nyx Launcher does not send telemetry: see [TELEMETRY.md](TELEMETRY.md).

Found a security hole? See [SECURITY.md](SECURITY.md).
