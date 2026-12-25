# How to build Nyx Launcher yourself

Russian version: [BUILDING.ru.md](BUILDING.ru.md)

The first build takes 10–20 minutes, depending on your computer. Later builds are faster: Rust rebuilds only what changed.

If you have Podman or Docker, you can build release installers for every platform without installing Rust, Bun or system libraries on the host — see [Building in containers](#building-in-containers). The native steps below remain available for development and local builds.

## 1. Install the tools

<details open>
<summary><b>Windows 10/11</b></summary>

In PowerShell:

```powershell
winget install --id Git.Git -e
winget install --id Oven-sh.Bun -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

After the install, close PowerShell and open it again. Otherwise it will not see `bun` and `cargo`.

Windows 11 and most supported Windows 10 versions include WebView2. For a
development machine without it, [install the Runtime from Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).
When the Runtime is missing, the Windows installer built from this source downloads
Microsoft's bootstrapper and installs it (`src-tauri/installer-hooks.nsh`). A failure there
does not stop the launcher install.
</details>

<details>
<summary><b>macOS</b></summary>

```bash
xcode-select --install
curl -fsSL https://bun.sh/install | bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```
</details>

<details>
<summary><b>Linux (Debian, Ubuntu, Mint)</b></summary>

```bash
sudo apt-get install -y git curl libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libssl-dev build-essential file wget
curl -fsSL https://bun.sh/install | bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

For other distributions, see the package names in the [Tauri docs](https://tauri.app/start/prerequisites/#linux).
</details>

## 2. Build

From the root of this repository:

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

## 3. Get the result

| System | Where it is |
| --- | --- |
| Windows | `src-tauri\target\release\bundle\nsis\Nyx Launcher_<version>_x64-setup.exe` |
| macOS | `src-tauri/target/release/bundle/dmg/` and `bundle/macos/Nyx Launcher.app` |
| Linux | `src-tauri/target/release/bundle/`: `deb/`, `rpm/`, `appimage/` |

To run it straight from the source without installing: `bun run tauri dev`.

## Versions and updates

Since 0.1.3 official packages verify update signatures. Prepare all installers and both .app.tar.gz archives, then run these commands from the repository root. Keep the private key outside the published tree and back it up securely.

```bash
npm exec --yes --package=@tauri-apps/cli@2.13.1 -- tauri signer sign --help
python3 scripts/check-release.py --tag v0.1.3 --arch --output installers/v0.1.3 --sign-key .git/nyx-updater.key
NYX_RELEASE_DIR="$PWD/installers/v0.1.3" cargo test --manifest-path src-tauri/Cargo.toml --locked --lib signed_release_assets -- --ignored
```

To use your own Azure application
registration for Microsoft sign-in, set `NYX_MS_CLIENT_ID` at build time or in the environment
(the legacy `ADEQUATE_MS_CLIENT_ID` name is still accepted as a fallback); otherwise Nyx uses the public client ID of Prism Launcher.

For your own registration, select Mobile and desktop applications and add `http://localhost`
without a port. Nyx chooses a free loopback port and uses PKCE. No client secret is needed.
Check [Minecraft Java API approval](https://aka.ms/mce-reviewappid) before switching clients.

## Building in containers

Release builds for all three systems can run on a Linux host with Podman or Docker. All compiler, bundler and target dependencies are installed in the images described by [`.github/docker/*.Dockerfile`](.github/docker/); nothing except the container engine is needed on the host.

```bash
./docker-build.sh linux      # .deb, .rpm and .AppImage
./docker-build.sh windows    # NSIS .exe (cargo-xwin + makensis)
./docker-build.sh macos      # aarch64 and x86_64 .dmg (osxcross)
./docker-build.sh all        # all three platforms
```

The script builds the needed image (Ubuntu 22.04 for Linux, Ubuntu 24.04 + cargo-xwin for Windows, Debian + osxcross for macOS), runs [`scripts/container-build.sh`](scripts/container-build.sh) inside as your user, and copies the finished bundles into `installers/` (ignored by Git): `*.deb`, `*.rpm`, `*.AppImage`, `*.exe` and `*.dmg`. The same containers are used by [`.github/workflows/release.yml`](.github/workflows/release.yml).

The first run downloads the base images and toolchains and can take a while; later builds reuse the images and caches in `~/.cache/nyx-launcher-build` (override with `NYX_BUILD_CACHE`). Set `CONTAINER_ENGINE=docker` or `CONTAINER_ENGINE=podman` to choose the engine explicitly; by default `podman` is preferred, then `docker`. The macOS image contains the osxcross SDK built from Xcode, so building with it is subject to Apple's Xcode SDK license. Bundles built this way are unsigned or ad-hoc signed; see [CODE_SIGNING.md](CODE_SIGNING.md).

To reuse existing images, run `NYX_REUSE_IMAGES=1 ./docker-build.sh all`.
Rebuild normally after changing a Dockerfile. For Arch Linux, run `./build-pacman.sh` as a regular user.
The `./update-launcher.sh` script also installs the package with pacman.

## Checking release assets

From the repository root, run `python3 scripts/check-release.py --tag v0.1.1 --input installers --output installers/v0.1.1`.
Use the current version and a new output directory. Verify the copies with
`(cd installers/v0.1.1 && sha256sum --check SHA256SUMS.txt)`.

Add `--arch` only when the input directory contains an isolated x86_64 Arch build.
Before publishing, check the paths embedded in the binary and inspect `.BUILDINFO`. A local build may expose the username and installed software.

## If the build fails

| Error | What to do |
| --- | --- |
| `linker 'link.exe' not found` | The C++ Build Tools are missing. Use the Windows command from step 1 |
| `bun` or `cargo` "is not recognized as a command" | Restart the terminal after the install |
| `webkit2gtk-4.1 not found` | The Linux packages from step 1 are not installed |
| AppImage fails on `linuxdeploy` | Build without it: `bun run tauri build --bundles deb` |
| Something else | Check the existing issues or open a new one with the command output |

Want to send a fix? See [CONTRIBUTING.md](CONTRIBUTING.md). Want to use the code under another name? See [TRADEMARK.md](TRADEMARK.md).
