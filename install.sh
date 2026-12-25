#!/usr/bin/env bash
# Nyx Launcher for Arch Linux x86_64. Run as a regular user.
set -euo pipefail

fail() {
  printf 'Nyx: %s\n' "$*" >&2
  exit 1
}

download() {
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 \
    --connect-timeout 15 --max-time 180 "$@"
}

main() {
  local releases=https://github.com/m00n333/nyx-launcher/releases
  local manifest line pattern name='' hash version revision installed actual tool
  local mode=${1:-} comparison
  [[ $# == 0 || ( $# == 1 && ( $mode == --check || $mode == --reinstall ) ) ]] || fail "Usage: bash install.sh [--check | --reinstall]"
  [[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail "Requires Arch Linux x86_64."
  for tool in pacman vercmp curl sha256sum mktemp; do
    command -v "$tool" >/dev/null || fail "Missing command: $tool"
  done

  manifest=$(download "$releases/latest/download/SHA256SUMS.txt") || fail "Cannot fetch SHA256SUMS.txt."
  pattern='^([0-9a-f]{64})  (nyx-launcher-([0-9]+\.[0-9]+\.[0-9]+)-([0-9]+)-x86_64\.pkg\.tar\.zst)$'
  while IFS= read -r line; do
    [[ $line =~ $pattern ]] || continue
    [[ -z $name ]] || fail "Multiple Arch packages in this release."
    hash=${BASH_REMATCH[1]}
    name=${BASH_REMATCH[2]}
    version=${BASH_REMATCH[3]}
    revision=${BASH_REMATCH[4]}
  done <<< "$manifest"
  [[ -n $name ]] || fail "The latest release has no Arch x86_64 package."

  if [[ $mode != --check ]] && installed=$(pacman -Q nyx-launcher 2>/dev/null); then
    comparison=$(vercmp "${installed#* }" "$version-$revision")
    if (( comparison > 0 )) || { (( comparison == 0 )) && [[ $mode != --reinstall ]]; }; then
      echo "Already installed: $installed"
      return
    fi
  fi

  echo "Downloading $name"
  pkg=$(mktemp --suffix=.pkg.tar.zst)
  trap 'rm -f -- "$pkg"' EXIT
  download "$releases/download/v$version/$name" -o "$pkg" || fail "Download failed."
  actual=$(sha256sum < "$pkg")
  [[ ${actual%% *} == "$hash" ]] || fail "SHA-256 mismatch."
  [[ $(pacman -Qp "$pkg") == "nyx-launcher $version-$revision" ]] || fail "Unexpected package name or version."
  echo "SHA-256 OK: nyx-launcher $version-$revision"
  if [[ ${1:-} == --check ]]; then
    pacman -U --print --print-format '%n %v %a' "$pkg"
    return
  fi

  command -v sudo >/dev/null || fail "Missing command: sudo"
  # When the script is piped to bash, leave pacman's confirmation on the terminal.
  if [[ $mode == --reinstall ]]; then
    sudo pacman -U "$pkg" </dev/tty
  else
    sudo pacman -U --needed "$pkg" </dev/tty
  fi
}

main "$@"
