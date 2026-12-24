"""Validate the release version and collect only the expected Nyx packages (Python 3.11+)."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tomllib


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def release_version():
    config = json.loads(Path("src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
    version = config["version"]
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Expected a stable version")
    package = json.loads(Path("package.json").read_text(encoding="utf-8"))
    cargo = tomllib.loads(Path("src-tauri/Cargo.toml").read_text(encoding="utf-8"))["package"]
    lock = tomllib.loads(Path("src-tauri/Cargo.lock").read_text(encoding="utf-8"))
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag")
    parser.add_argument("--input", type=Path, default=Path("installers"))
    parser.add_argument("--output", type=Path)
    parser.add_argument("--arch", action="store_true", help="Include the x86_64 Arch package from --input")
    args = parser.parse_args()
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


if __name__ == "__main__":
    main()
