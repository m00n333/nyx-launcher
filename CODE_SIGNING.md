# Code signing policy

Russian version: [CODE_SIGNING.ru.md](CODE_SIGNING.ru.md)

Nyx Launcher is an independent fork of Millida Launcher.

## What we have now

- **No official signed releases are produced yet.** The upstream Millida signing keys, certificates, release workflows and download infrastructure do not apply to Nyx Launcher.
- **Continuous integration** runs tests and security checks defined in [.github/workflows](.github/workflows) (CI and dependency audit). These workflows do not publish release artifacts.
- **Build locally.** Use the instructions in [BUILDING.md](BUILDING.md). If you download a Nyx Launcher build from someone else, verify where it came from and check its checksum yourself.

## Release verification

The tag must match the application version. For example, use `v0.1.0` for 0.1.0.
The [release workflow](.github/workflows/release.yml) checks code and dependencies, builds packages and produces `SHA256SUMS.txt`.
Manual workflow runs only upload artifacts. Windows packages have no Authenticode signature.
An ad-hoc signature on macOS does not establish a publisher identity.
Use the checksums to check the integrity of downloaded files.

## What is not signed

Third-party libraries and downloaded game content (Minecraft, loaders, mods, modpacks, shaders) are not signed by this project.

## Data

What the launcher downloads: [SAFETY.md](SAFETY.md). Telemetry: [TELEMETRY.md](TELEMETRY.md). To report a vulnerability: [SECURITY.md](SECURITY.md).
