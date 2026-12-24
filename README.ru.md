# Nyx Launcher

[English](README.md) · [Инструкция по сборке](BUILDING.ru.md) · [Безопасность](SECURITY.ru.md)

Nyx Launcher — независимый лаунчер для Minecraft с открытым исходным кодом.
Работает на Windows, macOS и Linux. Позволяет создавать сборки, устанавливать моды
и управлять версиями игры. Встроенного магазина и телеметрии нет.

## Возможности

- Версии Minecraft от Mojang, а также загрузчики Fabric, Quilt, Forge и NeoForge.
- Вход Microsoft в системном браузере (пароль вводится только на сайте Microsoft),
  оффлайн-аккаунты и сторонний Yggdrasil.
- Моды и модпаки с [Modrinth](https://modrinth.com) (прямой доступ к API, без прокси).
- Поиск, скачивание и управление Java.
- Скины и плащи для аккаунтов Microsoft.
- Миры, серверы и настройки сборок (память, Java, аргументы JVM).
- 12 языков интерфейса, шесть цветовых тем и три варианта расположения элементов.

![Экран сборок Nyx Launcher в теме «Полночная синяя» с тестовыми данными](.github/launcher.webp)

## Установка

Выбирай установщик в разделе Releases этого репозитория и сверяй SHA-256 с `SHA256SUMS.txt`.
Для Windows нужен x64, для macOS выбирай между Intel и Apple Silicon. Для Linux x86_64 предусмотрены DEB, RPM и AppImage.

### Arch Linux x86_64

Для установки или обновления до `0.1.0-4` скопируйте весь блок в Bash.
Он скачает пакет из GitHub Releases и проверит SHA-256 до запуска pacman.
Пакет без подписи PGP. После установки временный файл удалится.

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

Обновления устанавливаются вручную. Для сборки из исходников используйте `./build-pacman.sh`.

## Сборка

Нужны [Bun](https://bun.sh) и Rust.

```bash
bun install
bun run typecheck
bun run test
bun run build:web
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
# разработка
bun run tauri dev
# релизная сборка
bun run tauri build
```

Чтобы собрать релизные бандлы для Windows, macOS и Linux в контейнерах без тулчейнов на хосте, запусти `./docker-build.sh all` (нужен Podman или Docker); подробности — в [BUILDING.ru.md](BUILDING.ru.md#сборка-в-контейнерах).

Вход Microsoft открывает системный браузер и возвращается в лаунчер через локальный адрес; пароль
вводится только на сайте Microsoft. Публичный client ID уже встроен, поэтому настройка не нужна.
Чтобы использовать собственное приложение Azure, задайте `NYX_MS_CLIENT_ID` при сборке или в
окружении (старое имя `ADEQUATE_MS_CLIENT_ID` по-прежнему принимается как запасной вариант).
Токен Microsoft обновляется автоматически при запуске игры; оффлайн-аккаунт всегда
остаётся запасным вариантом.

## Бренд и лицензия

В Nyx используется исходный код [Millida Launcher](https://github.com/millida/launcher).
Проект не связан с Millida, Mojang или Microsoft и не является официальным продуктом Minecraft.
Minecraft — товарный знак Mojang Synergies AB.

Проект распространяется под лицензией GPL-3.0-only. Исходные лицензия, уведомление об авторских
правах, список сторонних компонентов и политика товарных знаков сохранены в `LICENSE`, `NOTICE`,
`THIRD-PARTY.md` и `TRADEMARK.md`. Фирменные ассеты Millida удалены из репозитория; название,
иконка и графика Nyx Launcher в `src-tauri/icons/` и `public/app-icons/` — ассеты проекта.

Для совместимости с существующими установками сохранены идентификатор `ru.adequate.launcher`,
старые пути данных `net.millida.launcher` и идентификаторы сохранённых настроек. Эти внутренние
идентификаторы можно менять отдельно, вместе с планом миграции; см. `ARCHITECTURE.md`.

Установщики Linux, Windows и macOS, собранные без настроенных сертификатов подписи, не подписаны
(на macOS — только ad-hoc подпись), поэтому система может показать предупреждения SmartScreen
или Gatekeeper. См. `CODE_SIGNING.md`.

Исходное [уведомление Millida](NOTICE) сохранено. Упомянутая там лицензия шрифта в Nyx находится в [Cantarell-COPYING.txt](src/assets/fonts/Cantarell-COPYING.txt).
