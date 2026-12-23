# Where the launcher comes from and how to verify it

Russian version: [SAFETY.ru.md](SAFETY.ru.md)

> **Fork note:** Nyx Launcher is an independent fork of Millida Launcher (GPL-3.0-only). Millida-specific accounts, store, catalog, social features, telemetry, auto-updates and remote media have been removed. Nyx Launcher has no built-in auto-updater; use GitHub Releases in this repository or build from source.

## In short

1. This repository contains the complete source of the launcher. Launcher-specific online services are not part of it.
2. You can build the launcher yourself with the commands in [BUILDING.md](BUILDING.md).
3. There is no built-in self-updater. A build does not replace itself or fetch launcher binaries from a remote server.

## What the launcher downloads and from where

Everything is visible in the code. Intercept the traffic and compare it with this table.

| What | From where | How it is checked |
| --- | --- | --- |
| Minecraft, Java, Fabric/Forge/NeoForge/Quilt | the official sites of Mojang, Adoptium/Azul and the loader projects | hashes from their own lists |
| Mods and modpacks | [Modrinth](https://modrinth.com) and CurseForge through the public `https://api.curse.tools` mirror | hashes from their metadata and files |
| The authlib-injector skin agent | the project's site and its GitHub releases | sha256 |
| The table of pinned performance mods | shipped inside the launcher (`src-tauri/src/engine/game/perf-profiles.json`) | bundled with the build; files themselves come from Modrinth with hashes |
| Shaders and simple textures of the graphics levels | Modrinth, from fixed lists in [shaders.rs](src-tauri/src/engine/game/shaders.rs) and [presets.rs](src-tauri/src/engine/game/presets.rs) | hash of every file |
| The IP address of a host, when the system DNS cannot find it | the host name is asked over HTTPS from public DNS: Cloudflare `1.1.1.1`, Google `8.8.8.8`, Yandex `77.88.8.8`. Only after the system resolver failed or stayed silent. Nothing but the host name is sent | the connection still checks the site's certificate ([doh.rs](src-tauri/src/engine/core/doh.rs)) |

Where a site is reachable, the launcher connects directly. There is no Millida proxy or CDN involved.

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
