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

To install or update to `0.1.0-4`, paste the entire block into Bash.
It downloads the package from GitHub Releases and verifies SHA-256 before running pacman.
The package has no PGP signature. The temporary file is removed after installation.

```bash
(
  set -e
  pkg=$(mktemp --suffix=.pkg.tar.zst)
  trap 'rm -f -- "$pkg"' EXIT
  curl -fL https://github.com/m00n333/nyx-launcher/releases/download/v0.1.0/nyx-launcher-0.1.0-4-x86_64.pkg.tar.zst -o "$pkg"
  echo "8f430d4ce08e22e22dbf35f69d8db5b8bf094d8574ca46fd13a9d932ee95842b  $pkg" | sha256sum -c -
  sudo pacman -U "$pkg"
)
```

Updates are manual. To build the package from source, run `./build-pacman.sh`.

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

Microsoft sign-in opens the system browser and returns to the launcher through a loopback address;
the password is entered only on Microsoft's site. A public client ID is built in, so no setup is
needed. To use your own Azure application registration, set `NYX_MS_CLIENT_ID` at build time or
in the environment (the legacy `ADEQUATE_MS_CLIENT_ID` variable is still accepted as a fallback).
Tokens are refreshed automatically at launch; offline accounts remain available as a fallback.

## Branding and license

Nyx uses source code from [Millida Launcher](https://github.com/millida/launcher).
It is not affiliated with Millida, Mojang or Microsoft and is not an official Minecraft product.
Minecraft is a trademark of Mojang Synergies AB.

The project is licensed under GPL-3.0-only. The original license, copyright notice, third-party
component list and trademark policy are kept in `LICENSE`, `NOTICE`, `THIRD-PARTY.md` and
`TRADEMARK.md`. Upstream Millida branding assets have been removed from the repository; the Nyx
Launcher name, icon and artwork under `src-tauri/icons/` and `public/app-icons/` are project
assets.

For compatibility with existing installations, the bundle identifier `ru.adequate.launcher`,
legacy `net.millida.launcher` data paths and saved-configuration identifiers are kept. These
internal identifiers can be changed separately with a migration plan; see `ARCHITECTURE.md`.

Linux, Windows and macOS installers built without configured signing credentials are unsigned
(or ad-hoc signed on macOS), so the operating system may show SmartScreen or Gatekeeper warnings.
See `CODE_SIGNING.md`.

Русская версия: [README.ru.md](README.ru.md)

The original [Millida notice](NOTICE) is preserved. The font license it references is now in [Cantarell-COPYING.txt](src/assets/fonts/Cantarell-COPYING.txt).
