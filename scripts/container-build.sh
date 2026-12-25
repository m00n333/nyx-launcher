#!/usr/bin/env bash
# Runs inside the build containers started by docker-build.sh. The repository is
# expected to be mounted at /workspace; CARGO_HOME, HOME and the Bun cache are
# mounted under /cache by the host script.
set -euo pipefail

ROOT="${NYX_BUILD_ROOT:-/workspace}"
cd "$ROOT"

# rust-toolchain.toml asks for clippy/rustfmt; images ship the minimal stable
# toolchain only, so bypass the file and use the installed toolchain directly.
export RUSTUP_TOOLCHAIN="${RUSTUP_TOOLCHAIN:-stable}"

platform="${1:-}"
case "$platform" in
  linux|windows|macos) ;;
  *)
    echo "usage: $0 linux|windows|macos" >&2
    exit 2
    ;;
esac

mkdir -p installers

copy_artifacts() {
  local pattern file
  for pattern in "$@"; do
    if ! compgen -G "$pattern" >/dev/null; then
      echo "container-build.sh: не найден артефакт по шаблону $pattern" >&2
      exit 1
    fi
    while IFS= read -r file; do
      cp -v -- "$file" installers/
    done < <(compgen -G "$pattern")
  done
}

bun install --frozen-lockfile

case "$platform" in
  linux)
    export APPIMAGE_EXTRACT_AND_RUN=1
    export CFLAGS_x86_64_unknown_linux_gnu="-march=x86-64 -mtune=generic"
    export CXXFLAGS_x86_64_unknown_linux_gnu="-march=x86-64 -mtune=generic"
    export CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUSTFLAGS="-C target-cpu=x86-64"

    bun run tauri build \
      --target x86_64-unknown-linux-gnu \
      --config src-tauri/tauri.release.conf.json \
      --bundles deb,rpm,appimage

    bundle_dir="src-tauri/target/x86_64-unknown-linux-gnu/release/bundle"
    expected="$(bun -p 'require("./src-tauri/tauri.conf.json").version')"
    actual="$("${bundle_dir%/bundle}/nyx-launcher" --version)"
    [[ "$actual" == "$expected" ]] || { echo "Linux version mismatch: $actual != $expected" >&2; exit 1; }
    repack_tool="$(find "${HOME:-/tmp}/.cache/tauri" -name 'linuxdeploy-plugin-appimage.AppImage' -type f -print -quit 2>/dev/null || true)"
    if [[ -n "$repack_tool" ]]; then
      for image in "$bundle_dir"/appimage/*.AppImage; do
        [[ -f "$image" ]] || continue
        abs_image="$(cd "$(dirname -- "$image")" && pwd)/$(basename -- "$image")"
        unpacked="$(mktemp -d)"
        (cd "$unpacked" && env -u APPIMAGE_EXTRACT_AND_RUN "$abs_image" --appimage-extract >/dev/null)
        # libwayland is shipped by the host system; bundling it breaks some
        # older Wayland setups.
        find "$unpacked/squashfs-root/usr/lib" -maxdepth 1 -name 'libwayland-*.so*' -delete || true
        chmod -R a+rX "$unpacked/squashfs-root"
        rm -f "$abs_image"
        ARCH="${TARGET_ARCH:-x86_64}" LDAI_OUTPUT="$abs_image" OUTPUT="$abs_image" \
          "$repack_tool" --appdir "$unpacked/squashfs-root"
        rm -rf "$unpacked"
      done
    else
      echo "container-build.sh: linuxdeploy-plugin-appimage не найден, оставляю AppImage как собран" >&2
    fi

    copy_artifacts \
      "$bundle_dir/deb/*.deb" \
      "$bundle_dir/rpm/*.rpm" \
      "$bundle_dir/appimage/*.AppImage"
    ;;

  windows)
    export CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS=""

    bun run tauri build \
      --runner cargo-xwin \
      --target x86_64-pc-windows-msvc \
      --config src-tauri/tauri.release.conf.json \
      --bundles nsis

    exe="src-tauri/target/x86_64-pc-windows-msvc/release/nyx-launcher.exe"
    if [[ ! -f "$exe" ]]; then
      echo "container-build.sh: не найден $exe" >&2
      exit 1
    fi
    grep -aq 'Microsoft.Windows.Common-Controls' "$exe" || {
      echo "container-build.sh: в $exe нет манифеста Common-Controls" >&2
      exit 1
    }

    copy_artifacts \
      "src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/*.exe"
    ;;

  macos)
    bun run build:web:release
    for target in aarch64-apple-darwin x86_64-apple-darwin; do
      echo "=== macOS $target ==="
      rm -rf "src-tauri/target/$target/release/bundle"
      cargo build --locked --release --manifest-path src-tauri/Cargo.toml \
        --target "$target" --features tauri/custom-protocol
      bun scripts/macos-bundle.mjs --target="$target"
      arch="${target%%-*}"
      [[ "$arch" != x86_64 ]] || arch=x64
      version="$(bun -p 'require("./src-tauri/tauri.conf.json").version')"
      cp "src-tauri/target/$target/release/bundle/macos/Nyx Launcher.app.tar.gz" "installers/Nyx Launcher_${version}_${arch}.app.tar.gz"
    done

    copy_artifacts \
      "src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/*.dmg" \
      "src-tauri/target/x86_64-apple-darwin/release/bundle/dmg/*.dmg"
    ;;
esac

echo "container-build.sh: $platform готово, файлы в $ROOT/installers"
