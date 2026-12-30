# Nyx Launcher

[Русский](README.ru.md) · [Build guide](BUILDING.md) · [Security](SECURITY.md)

Nyx Launcher is an independent, open-source Minecraft launcher for Windows, macOS and Linux.
Create instances, install mods and manage game versions. Nyx has no built-in store or telemetry.

## Features

- Vanilla Minecraft versions from Mojang, plus Fabric, Quilt, Forge and NeoForge loaders.
- Microsoft and [Ely.by](SAFETY.md#elyby) sign-in in your browser, plus offline profiles.
- Mods, modpacks, resource packs, shaders and data packs from [Modrinth](https://modrinth.com) and [CurseForge](https://www.curseforge.com/minecraft). The catalog remembers the selected source. CurseForge queries use the public `api.curse.tools` mirror.
- Java runtime detection, download and management.
- Skins and capes for Microsoft accounts.
- Worlds, servers and per-profile settings (memory, Java, JVM arguments).
- 32 interface languages, six color themes and four interface styles. Choose Material You in Settings → Styles for accent-tinted panels and ripple effects.
- In **0.1.5 “4 N”**, Nyx can fetch Modrinth and CurseForge files in parallel ranges. After an interruption it tries to resume the download and checks the file against the catalog digest when available.
- Open **Settings → Appearance → Buttons** to customize navigation colors, icons and the Play button's height, corners and fill. Theme exports include these settings.

In **Modpacks → CurseForge**, change the sort order or select **Backup catalog**. Online searches are limited to 10,000 results per query. The backup stores a snapshot of project metadata, not the archives. Installation requires a network connection. Available projects and versions may differ from the website.

![Nyx Launcher builds screen with sample data in the Midnight theme](.github/launcher.webp)

## Revival · 0.2.6

- **Builds → Nyx Boost** immediately installs stable performance mods from Modrinth. Selection uses Minecraft version, loader and a local check for existing mods. Boost collects no hardware specifications. Download services see the IP address and requested files. Availability depends on the mod authors.
- **Builds → Widgets** lets you reorder or hide sections, add play time, active mod and server counts, and shortcuts. The layout stays on your device.
- After a crash, Nyx displays the available diagnosis and suggests fixes.

## Widgets · 0.3.0

In **Widgets**, select the lock beside a block and save. Locked blocks resist accidental dragging and resizing on the home screen. Guides align edges and centers as you drag unlocked blocks. Hold **Shift** to skip snapping.

Open **Builds → Widgets**. Use the switches to show or hide blocks. Select **+ Clock** or **+ Photo** to add another instance with its own settings. Select **Save** to apply your edits.

Drag clocks, photos and the calendar directly on the home screen. Select **Layout** (the arrows beside Widgets) to reveal the top handles for other sections. Select the check mark to hide them. Locked clocks have no frame or pencil. Edit them in **Widgets**. Drag the circular handles to resize. Position and size save immediately. If unlocked widgets overlap, choose **Widgets → Reset positions → Save** to restore automatic placement while keeping your photos, colors and time zones.

- **Clock** offers five background-free styles including Nyx, Material You, Stretch, Glass and Mono. Glass adds adjustable transparency. Customize color, date and digit weight separately.
- **Time zone** defaults to UTC. Search for a city or a fixed UTC offset and choose a zone for each widget.
- **Photo** stores a smaller copy locally. Adjust cropping and corner radius from square to circle. The number of images depends on available app storage.
- **Calendar** highlights today in the selected time zone.

Theme sharing is temporarily disabled. Built-in themes and local JSON import and export remain available.

## Installation

Choose a package from this repository's Releases and verify it against `SHA256SUMS.txt`.
Use x64 on Windows, Intel or Apple Silicon on macOS, and DEB, RPM or AppImage on x86_64 Linux.

### Arch Linux x86_64

Install or update Nyx Launcher from the latest stable release:

```bash
curl -fsSL https://raw.githubusercontent.com/m00n333/nyx-launcher/main/install.sh | bash
```

The [installer](install.sh) verifies the SHA-256 checksum, package name and version. Only the `pacman` installation requires `sudo`.
The package has no PGP signature. To build from source, run `./build-pacman.sh`.

## Build

Requirements: [Bun](https://bun.sh) and a Rust toolchain.

```bash
bun install
bun run typecheck
bun run test
bun run build:web
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
# development
bun run tauri dev
# release bundle
bun run tauri build
```

To build release bundles for Windows, macOS and Linux in containers without host toolchains, run `./docker-build.sh all` (requires Podman or Docker); see [BUILDING.md](BUILDING.md#building-in-containers) for details.

## Microsoft sign-in

Microsoft sign-in now uses the Nyx Launcher registration. After updating from an older version, you may need to sign in again. Enter your password only on the Microsoft website. Ely.by and offline profiles remain available.

## Updates

Upgrade to 0.1.3 manually from earlier releases. Then check for updates in Settings or opt into automatic updates. Nyx checks GitHub on startup and every six hours, downloads the new package and verifies its signature. You can postpone installation during the 30-second countdown.

## License

Nyx Launcher is distributed under [GPL-3.0-only](LICENSE). See the [copyright notices](NOTICE),
[third-party components](THIRD-PARTY.md) and [trademark policy](TRADEMARK.md).
Nyx is not an official Minecraft product and is not affiliated with Mojang or Microsoft.
Minecraft is a trademark of Mojang Synergies AB.

The identifier `ru.adequate.launcher`, legacy data paths and settings keys are preserved
for compatibility. See [architecture](ARCHITECTURE.md).

Linux, Windows and macOS installers built without configured signing credentials are unsigned
(or ad-hoc signed on macOS), so the operating system may show SmartScreen or Gatekeeper warnings.
See `CODE_SIGNING.md`.

Русская версия: [README.ru.md](README.ru.md)

The font license referenced in the copyright notice is in [Cantarell-COPYING.txt](src/assets/fonts/Cantarell-COPYING.txt).
