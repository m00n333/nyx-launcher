"""Validate the release version and collect only the expected Nyx packages (Python 3.11+)."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tomllib


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def check_sources(packages):
    # Tauri #3759 moves the single-instance plugin to the patched zbus 6.
    revision = "f88a7fdae2e6467803a5ac7fd5cc58f066b4eb58"
    plugin = f"git+https://github.com/tauri-apps/plugins-workspace?rev={revision}#{revision}"
    for package in packages:
        source = package.get("source")
        if source == "registry+https://github.com/rust-lang/crates.io-index":
            continue
        name = package["name"]
        require((name == "nyx-launcher" and source is None)
                or (name == "tauri-plugin-single-instance" and source == plugin),
                f"Unexpected Rust dependency source for {name}")


def release_version():
    config = json.loads(Path("src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
    version = config["version"]
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Expected a stable version")
    package = json.loads(Path("package.json").read_text(encoding="utf-8"))
    cargo = tomllib.loads(Path("src-tauri/Cargo.toml").read_text(encoding="utf-8"))["package"]
    lock = tomllib.loads(Path("src-tauri/Cargo.lock").read_text(encoding="utf-8"))
    check_sources(lock["package"])
    for source in (package, cargo):
        require(source["name"] == "nyx-launcher" and source["version"] == version,
                f"Expected nyx-launcher {version} in package.json and Cargo.toml")
    require(any(p["name"] == cargo["name"] and p["version"] == version
                for p in lock["package"]), "Cargo.lock does not match Cargo.toml")
    arch = Path("packaging/arch/PKGBUILD").read_text(encoding="utf-8")
    fields = dict(re.findall(r"^(pkgver|pkgrel|pkgname)=(\S+)$", arch, re.M))
    require(fields["pkgname"] == cargo["name"] and fields["pkgver"] == version,
            "PKGBUILD does not match Cargo.toml")
    require(fields["pkgrel"].isdigit(), "Invalid Arch package revision")
    require(config["productName"] == "Nyx Launcher" and config["identifier"] == "ru.adequate.launcher",
            "Check productName and the compatibility identifier")
    return version, fields["pkgrel"]


def sign_updates(output, version, revision, key):
    require(revision == "1", "Publish a new semantic version for each Arch update")
    targets = {
        "linux-x86_64-arch": f"nyx-launcher-{version}-1-x86_64.pkg.tar.zst",
        "linux-x86_64-deb": f"Nyx-Launcher_{version}_amd64.deb",
        "linux-x86_64-rpm": f"Nyx-Launcher-{version}-1.x86_64.rpm",
        "linux-x86_64-appimage": f"Nyx-Launcher_{version}_amd64.AppImage",
        "windows-x86_64": f"Nyx-Launcher_{version}_x64-setup.exe",
        "darwin-x86_64": f"Nyx-Launcher_{version}_x64.app.tar.gz",
        "darwin-aarch64": f"Nyx-Launcher_{version}_aarch64.app.tar.gz",
    }
    platforms = {}
    for target, name in targets.items():
        path = output / name
        subprocess.run(["npm", "exec", "--offline", "--yes", "--package=@tauri-apps/cli@2.13.1",
                        "--", "tauri", "signer", "sign", "--app-version", version,
                        "--private-key-path", str(key.resolve()), str(path)],
                       check=True, stdout=subprocess.DEVNULL)
        sidecar = path.with_name(name + ".sig")
        platforms[target] = {
            "signature": sidecar.read_text(encoding="ascii").strip(),
            "url": f"https://github.com/m00n333/nyx-launcher/releases/download/v{version}/{name}",
        }
        sidecar.unlink()
    manifest = output / "latest.json"
    manifest.write_text(json.dumps({"version": version, "platforms": platforms}, indent=2) + "\n", encoding="utf-8")
    with (output / "SHA256SUMS.txt").open("a", encoding="utf-8", newline="\n") as checksums:
        print(f"{hashlib.sha256(manifest.read_bytes()).hexdigest()}  latest.json", file=checksums)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag")
    parser.add_argument("--input", type=Path, default=Path("installers"))
    parser.add_argument("--output", type=Path)
    parser.add_argument("--arch", action="store_true", help="Include the x86_64 Arch package from --input")
    parser.add_argument("--sign-key", type=Path, help="Create signed latest.json for all official packages")
    args = parser.parse_args()
    if args.sign_key:
        require(args.sign_key.is_file() and args.arch and args.output, "Signing needs a key file, --arch and --output")
    version, revision = release_version()
    if args.tag is not None:
        require(args.tag == f"v{version}", f"Expected tag v{version}")
    print(f"Nyx Launcher {version}, Arch revision {revision}")
    if not args.output:
        return

    prefix = f"Nyx Launcher_{version}"
    files = [args.input / f"{prefix}_{suffix}" for suffix in (
        "amd64.deb", "amd64.AppImage", "x64-setup.exe", "x64.dmg", "aarch64.dmg"
    )]
    files.append(args.input / f"Nyx Launcher-{version}-1.x86_64.rpm")
    if args.arch:
        files.append(args.input / f"nyx-launcher-{version}-{revision}-x86_64.pkg.tar.zst")
    if args.sign_key:
        files.extend(args.input / f"{prefix}_{arch}.app.tar.gz" for arch in ("x64", "aarch64"))
    for path in files:
        require(path.is_file() and not path.is_symlink() and path.stat().st_size > 0,
                f"Missing or invalid package: {path}")
    args.output.mkdir(exist_ok=False)
    with (args.output / "SHA256SUMS.txt").open("x", encoding="utf-8", newline="\n") as checksums:
        for path in sorted(files):
            target = args.output / path.name.replace(" ", "-")
            shutil.copyfile(path, target)
            with target.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            print(f"{digest}  {target.name}", file=checksums)
            print(target)
    if args.sign_key:
        sign_updates(args.output, version, revision, args.sign_key)


if __name__ == "__main__":
    main()
