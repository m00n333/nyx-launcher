# Nyx Launcher

[Русский](README.ru.md) · [Build guide](BUILDING.md) · [Security](SECURITY.md)

Nyx Launcher is an independent, open-source Minecraft launcher for Windows, macOS and Linux.
Create instances, install mods and manage game versions. Nyx has no built-in store or telemetry.

## Features

- Vanilla Minecraft versions from Mojang, plus Fabric, Quilt, Forge and NeoForge loaders.
- Microsoft sign-in in the system browser (the password is typed only on Microsoft's site),
  plus offline and third-party Yggdrasil accounts.
- Mods and modpacks from [Modrinth](https://modrinth.com) (direct API access, no proxy).
- Java runtime detection, download and management.
- Skins and capes for Microsoft accounts.
- Worlds, servers and per-profile settings (memory, Java, JVM arguments).
- 12 interface languages, six color themes and three interface styles.

![Nyx Launcher builds screen with sample data in the Midnight theme](.github/launcher.webp)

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

Nyx 0.1.1 uses the public client ID of Prism Launcher by default.
Microsoft may therefore show Prism Launcher on the consent screen.
You do not need to install Prism. Enter your password only on the Microsoft website in your browser.
Set `NYX_MS_CLIENT_ID` at build time or runtime to use your own registration.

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
