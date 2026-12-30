# Как собрать Nyx Launcher самому

[English version: BUILDING.md](BUILDING.md)

Первая сборка — 10–20 минут, смотря какой компьютер. Дальше — быстрее: Rust пересобирает только изменённое.

Если есть Podman или Docker, релизные установщики для всех платформ можно собрать без установки Rust, Bun и системных библиотек на хост — см. [Сборка в контейнерах](#сборка-в-контейнерах). Нативные шаги ниже остаются для разработки и локальных сборок.

## 1. Поставь инструменты

<details open>
<summary><b>Windows 10/11</b></summary>

В PowerShell:

```powershell
winget install --id Git.Git -e
winget install --id Oven-sh.Bun -e
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

После установки закрой и открой PowerShell заново — иначе он не увидит `bun` и `cargo`.

В Windows 11 и большинстве поддерживаемых версий Windows 10 WebView2 уже есть.
Если на машине для разработки его нет, [установи Runtime от Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).
Если Runtime нет, установщик для Windows, собранный из этого исходника, скачивает
загрузчик Microsoft и ставит его (`src-tauri/installer-hooks.nsh`). Ошибка там не
прерывает установку лаунчера.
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

Для других дистрибутивов ищи названия пакетов в [документации Tauri](https://tauri.app/start/prerequisites/#linux).
</details>

## 2. Сборка

Из корня этого репозитория:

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

## 3. Забери результат

| Система | Где лежит |
| --- | --- |
| Windows | `src-tauri\target\release\bundle\nsis\Nyx Launcher_<версия>_x64-setup.exe` |
| macOS | `src-tauri/target/release/bundle/dmg/` и `bundle/macos/Nyx Launcher.app` |
| Linux | `src-tauri/target/release/bundle/` — `deb/`, `rpm/`, `appimage/` |

Запустить без установки, прямо из исходников: `bun run tauri dev`.

## Версии и обновления

С версии 0.1.3 официальные пакеты проверяют подписи обновлений. Для выпуска подготовь все пакеты и оба архива .app.tar.gz, затем выполни команды ниже из корня. Закрытый ключ храни вне публикуемого дерева и сделай защищённую резервную копию.

```bash
npm exec --yes --package=@tauri-apps/cli@2.13.1 -- tauri signer sign --help
python3 scripts/check-release.py --tag v0.1.3 --arch --output installers/v0.1.3 --sign-key .git/nyx-updater.key
NYX_RELEASE_DIR="$PWD/installers/v0.1.3" cargo test --manifest-path src-tauri/Cargo.toml --locked --lib signed_release_assets -- --ignored
```

Чтобы использовать своё приложение Microsoft Entra ID (Azure)
для входа, задай `NYX_MS_CLIENT_ID` при сборке или в окружении (старое имя `ADEQUATE_MS_CLIENT_ID` всё ещё принимается как запасной вариант). По умолчанию используется публичный client ID Nyx Launcher.

Для собственной регистрации выбери платформу «Мобильные и классические приложения» и укажи
`http://localhost` без порта. Nyx выбирает свободный локальный порт при входе и использует PKCE.
Секрет клиента не нужен. До переключения проверь [допуск приложения к Minecraft Java API](https://aka.ms/mce-reviewappid).

## Сборка в контейнерах

Релизные сборки для всех трёх систем можно запускать на Linux-хосте с Podman или Docker. Все компиляторы, упаковщики и зависимости целевых платформ стоят в образах из [`.github/docker/*.Dockerfile`](.github/docker/); на хосте кроме контейнерного движка ничего не нужно.

```bash
./docker-build.sh linux      # .deb, .rpm и .AppImage
./docker-build.sh windows    # NSIS .exe (cargo-xwin + makensis)
./docker-build.sh macos      # .dmg для aarch64 и x86_64 (osxcross)
./docker-build.sh all        # все три платформы
```

Скрипт собирает нужный образ (Ubuntu 22.04 для Linux, Ubuntu 24.04 + cargo-xwin для Windows, Debian + osxcross для macOS), запускает внутри от твоего имени [`scripts/container-build.sh`](scripts/container-build.sh) и складывает готовые бандлы в `installers/` (каталог игнорируется Git): `*.deb`, `*.rpm`, `*.AppImage`, `*.exe` и `*.dmg`. Эти же контейнеры использует [`.github/workflows/release.yml`](.github/workflows/release.yml).

Первый запуск скачивает базовые образы и тулчейны и может занять время; следующие используют образы и кэш в `~/.cache/nyx-launcher-build` (переопределяется через `NYX_BUILD_CACHE`). Движок можно выбрать явно: `CONTAINER_ENGINE=docker` или `CONTAINER_ENGINE=podman`; по умолчанию берётся `podman`, затем `docker`. В macOS-образе лежит SDK osxcross, собранный из Xcode, поэтому сборка с ним подчиняется лицензии Apple Xcode SDK. Собранные так бандлы не подписаны или подписаны ad-hoc; см. [CODE_SIGNING.ru.md](CODE_SIGNING.ru.md).

Для повторной сборки с уже подготовленными образами используй `NYX_REUSE_IMAGES=1 ./docker-build.sh all`.
После изменения Dockerfile сначала запусти обычную сборку. Для Arch Linux запусти `./build-pacman.sh` от обычного пользователя.
Скрипт `./update-launcher.sh` дополнительно устанавливает пакет через pacman.

## Проверка файлов релиза

Из корня проекта запусти `python3 scripts/check-release.py --tag v0.1.1 --input installers --output installers/v0.1.1`.
Укажи текущую версию и новый выходной каталог. Проверь копии командой
`(cd installers/v0.1.1 && sha256sum --check SHA256SUMS.txt)`.

Для Arch добавь `--arch`, только если в каталоге `--input` лежит пакет x86_64 из изолированной сборки.
Перед публикацией проверь пути в бинарнике и содержимое `.BUILDINFO`. Локальная сборка может раскрыть имя пользователя и список установленных программ.

## Если не собирается

| Ошибка | Что сделать |
| --- | --- |
| `linker 'link.exe' not found` | Не стоит Build Tools с C++ — команда из шага 1 для Windows |
| `bun` или `cargo` «не является командой» | Перезапусти терминал после установки |
| `webkit2gtk-4.1 not found` | Не поставлены пакеты из шага 1 для Linux |
| AppImage падает на `linuxdeploy` | Собери без него: `bun run tauri build --bundles deb` |
| Что-то другое | Проверь существующие issue или заведи новое и приложи вывод команды |

Хочешь прислать правку — [CONTRIBUTING.ru.md](CONTRIBUTING.ru.md). Форк под своим именем — [TRADEMARK.ru.md](TRADEMARK.ru.md).
