#!/usr/bin/env bash
# Пересобирает Nyx Launcher из этого репозитория и обновляет установленный
# Arch-пакет. Запуск из любой папки: ./update-launcher.sh
set -euo pipefail

if [[ ${EUID} -eq 0 ]]; then
  echo "update-launcher.sh: запусти скрипт от обычного пользователя — sudo понадобится только для установки." >&2
  exit 1
fi

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"

"$ROOT/build-pacman.sh"

pkg=""
for candidate in "$ROOT"/nyx-launcher-*.pkg.tar.zst; do
  [[ -e "$candidate" ]] || continue
  if [[ -z "$pkg" || "$candidate" -nt "$pkg" ]]; then
    pkg="$candidate"
  fi
done

if [[ -z "$pkg" ]]; then
  echo "update-launcher.sh: готовый пакет *.pkg.tar.zst не найден." >&2
  exit 1
fi

if ! command -v sudo >/dev/null 2>&1; then
  echo "Установи пакет вручную: sudo pacman -U \"$pkg\"" >&2
  exit 1
fi

# Nyx предоставляет nodra-launcher через provides, поэтому сверяем реальное имя пакета.
if [[ "$(pacman -Qq nodra-launcher 2>/dev/null)" == "nodra-launcher" ]]; then
  sudo pacman -R --noconfirm nodra-launcher
fi

sudo pacman -U --noconfirm "$pkg"

echo "Nyx Launcher обновлён: $pkg"
