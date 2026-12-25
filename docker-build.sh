#!/usr/bin/env bash
# Builds Nyx Launcher release bundles inside reproducible containers.
# Usage: ./docker-build.sh [linux|windows|macos|all ...]
# Requires Podman or Docker. Images and caches stay local; no artifacts are
# published and no host Rust/Bun installation is needed.
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ENGINE="${CONTAINER_ENGINE:-}"
if [[ -z "$ENGINE" ]]; then
  if command -v podman >/dev/null 2>&1; then
    ENGINE=podman
  elif command -v docker >/dev/null 2>&1; then
    ENGINE=docker
  else
    echo "docker-build.sh: нужен podman или docker (или задай CONTAINER_ENGINE)." >&2
    exit 1
  fi
fi
if ! command -v "$ENGINE" >/dev/null 2>&1; then
  echo "docker-build.sh: контейнерный движок «$ENGINE» не найден." >&2
  exit 1
fi

platforms=("$@")
if [[ ${#platforms[@]} -eq 0 ]]; then
  platforms=(all)
fi
expanded=()
for platform in "${platforms[@]}"; do
  case "$platform" in
    all) expanded+=(linux windows macos) ;;
    linux|windows|macos) expanded+=("$platform") ;;
    *)
      echo "Использование: $0 [linux|windows|macos|all ...]" >&2
      exit 2
      ;;
  esac
done
platforms=("${expanded[@]}")

CACHE_ROOT="${NYX_BUILD_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/nyx-launcher-build}"
IMAGE_PREFIX="${NYX_BUILD_IMAGE_PREFIX:-nyx-launcher}"
mkdir -p "$CACHE_ROOT"/{cargo,bun,home}

engine_run() {
  "$ENGINE" "$@"
}

build_image() {
  local platform="$1" dockerfile="$2" tag="$3"
  echo "=== [$platform] сборка образа $tag ==="
  engine_run build --tag "$tag" --file "$ROOT/$dockerfile" "$ROOT"
}

run_container() {
  local platform="$1" tag="$2"
  local uid gid
  uid="$(id -u)"
  gid="$(id -g)"
  local -a args=(
    run --rm
    --volume "$ROOT:/workspace"
    # Keep local Git metadata and the offline updater key out of build containers.
    --tmpfs /workspace/.git:ro
    --volume "$CACHE_ROOT/cargo:/cache/cargo"
    --volume "$CACHE_ROOT/bun:/cache/bun"
    --volume "$CACHE_ROOT/home:/cache/home"
    --env HOME=/cache/home
    --env CARGO_HOME=/cache/cargo
    --env RUSTUP_HOME=/usr/local/rustup
    --env BUN_INSTALL_CACHE_DIR=/cache/bun
    --env RUSTUP_TOOLCHAIN=stable
    --env CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-4}"
    --workdir /workspace
  )
  if [[ "$uid" -ne 0 ]]; then
    if [[ "$(basename -- "$ENGINE")" == "podman" ]]; then
      args+=(--userns=keep-id)
    fi
    args+=(--user "$uid:$gid")
  fi

  echo "=== [$platform] сборка в контейнере $tag ==="
  engine_run "${args[@]}" "$tag" bash scripts/container-build.sh "$platform"
}

declare -A dockerfiles=(
  [linux]=".github/docker/linux-build.Dockerfile"
  [windows]=".github/docker/xwin-build.Dockerfile"
  [macos]=".github/docker/macos-cross.Dockerfile"
)

for platform in "${platforms[@]}"; do
  tag="${IMAGE_PREFIX}-${platform}-build:latest"
  if [[ "${NYX_REUSE_IMAGES:-0}" == 1 ]]; then
    engine_run image inspect "$tag" >/dev/null
  else
    build_image "$platform" "${dockerfiles[$platform]}" "$tag"
  fi
  run_container "$platform" "$tag"
done

echo
echo "Готово. Артефакты лежат в $ROOT/installers/"
