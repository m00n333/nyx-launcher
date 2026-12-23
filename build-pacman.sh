#!/usr/bin/env bash
# Собирает локальный Arch-пакет (PKGBUILD в packaging/arch) и кладёт готовый
# *.pkg.tar.zst в корень проекта. Установка: sudo pacman -U <файл>.pkg.tar.zst
set -euo pipefail

if [[ ${EUID} -eq 0 ]]; then
  echo "build-pacman.sh: запусти скрипт от обычного пользователя — makepkg не работает от root." >&2
  exit 1
fi

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ARCH_DIR="$ROOT/packaging/arch"

if ! command -v makepkg >/dev/null 2>&1; then
  echo "build-pacman.sh: не найден makepkg. Установи pacman/base-devel (Arch Linux)." >&2
  exit 1
fi

# bun и rustup обычно лежат в домашнем каталоге, а не в /usr/bin.
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"

cd "$ARCH_DIR"
makepkg -sf

latest=""
for pkg in "$ARCH_DIR"/*.pkg.tar.zst; do
  [[ -e "$pkg" ]] || continue
  if [[ -z "$latest" || "$pkg" -nt "$latest" ]]; then
    latest="$pkg"
  fi
done

if [[ -z "$latest" ]]; then
  echo "build-pacman.sh: makepkg завершился, но файл *.pkg.tar.zst не найден." >&2
  exit 1
fi

target="$ROOT/$(basename -- "$latest")"
cp -f -- "$latest" "$target"

printf '\nПакет готов: %s\nУстановка: sudo pacman -U %q\n' "$target" "$target"
