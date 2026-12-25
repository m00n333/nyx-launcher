# Nyx Launcher

[English](README.md) · [Инструкция по сборке](BUILDING.ru.md) · [Безопасность](SECURITY.ru.md)

Nyx Launcher — независимый лаунчер для Minecraft с открытым исходным кодом.
Работает на Windows, macOS и Linux. Позволяет создавать сборки, устанавливать моды
и управлять версиями игры. Встроенного магазина и телеметрии нет.

## Возможности

- Версии Minecraft от Mojang, а также загрузчики Fabric, Quilt, Forge и NeoForge.
- Вход Microsoft в системном браузере (пароль вводится только на сайте Microsoft),
  оффлайн-аккаунты и сторонний Yggdrasil.
- Моды, модпаки, ресурспаки, шейдеры и датапаки из [Modrinth](https://modrinth.com) и [CurseForge](https://www.curseforge.com/minecraft) через переключатель в каталоге. Nyx запоминает выбранный источник. Запросы к CurseForge идут через публичное зеркало `api.curse.tools`.
- Поиск, скачивание и управление Java.
- Скины и плащи для аккаунтов Microsoft.
- Миры, серверы и настройки сборок (память, Java, аргументы JVM).
- 12 языков интерфейса, шесть цветовых тем и три варианта расположения элементов.
- В **0.1.5 «4 N»** Nyx может скачивать файлы Modrinth и CurseForge по частям. При обрыве соединения лаунчер пробует продолжить загрузку и сверяет результат с контрольной суммой каталога.
- Откройте **Настройки → Оформление → Кнопки**. Настройте фон меню, цвет активного раздела, значки, высоту, заливку и скругление кнопки «Играть». Все параметры сохраняются при экспорте темы.

![Экран сборок Nyx Launcher в теме «Полночная синяя» с тестовыми данными](.github/launcher.webp)

## Установка

Выбирай установщик в разделе Releases этого репозитория и сверяй SHA-256 с `SHA256SUMS.txt`.
Для Windows нужен x64, для macOS выбирай между Intel и Apple Silicon. Для Linux x86_64 предусмотрены DEB, RPM и AppImage.

### Arch Linux x86_64

Установка и обновление Nyx Launcher из последнего стабильного релиза:

```bash
curl -fsSL https://raw.githubusercontent.com/m00n333/nyx-launcher/main/install.sh | bash
```

[Установщик](install.sh) проверяет SHA-256, имя и версию пакета. Только установка через `pacman` требует `sudo`.
Пакет без подписи PGP. Для сборки из исходников используйте `./build-pacman.sh`.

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

## Вход Microsoft

Для проверки регистрации Nyx Launcher запустите `NYX_MS_CLIENT_ID=nyx nyx-launcher` в Linux. До одобрения Minecraft Java API вход с этим идентификатором может не завершиться. По умолчанию Microsoft показывает приложение Prism Launcher. Пароль вводится только на сайте Microsoft. Офлайн-профили сохранены.

## Обновления

Установите 0.1.3 вручную, если у вас более ранняя версия. Дальше проверяйте обновления в настройках или включите автообновление. Nyx проверит GitHub при старте и каждые шесть часов, скачает новый пакет и проверит подпись. Установку можно отложить во время 30-секундного отсчёта.

## Лицензия

Nyx Launcher распространяется под [GPL-3.0-only](LICENSE). Сохранены [авторские уведомления](NOTICE),
[список сторонних компонентов](THIRD-PARTY.ru.md) и [правила использования товарных знаков](TRADEMARK.ru.md).
Nyx не является официальным продуктом Minecraft и не связан с Mojang или Microsoft.
Minecraft — товарный знак Mojang Synergies AB.

Для совместимости сохранены `ru.adequate.launcher`, старые пути данных и ключи настроек.
Подробнее см. [архитектуру](ARCHITECTURE.ru.md).

Установщики Linux, Windows и macOS, собранные без настроенных сертификатов подписи, не подписаны
(на macOS — только ad-hoc подпись), поэтому система может показать предупреждения SmartScreen
или Gatekeeper. См. `CODE_SIGNING.md`.

Лицензия шрифта из уведомления об авторских правах — [Cantarell-COPYING.txt](src/assets/fonts/Cantarell-COPYING.txt).
