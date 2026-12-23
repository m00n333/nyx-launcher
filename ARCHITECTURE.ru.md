# Устройство Nyx Launcher

[English version: ARCHITECTURE.md](ARCHITECTURE.md)

Документ для тех, кто собирается править код. Он описывает фактическое
состояние репозитория: слои, границы между ними, правила безопасности, путь
запуска игры и порядок добавления новой IPC-команды.

## Три слоя

```
src/**                     React 19 + TypeScript, вебвью. Только отображение и ввод.
   |  invoke(cmd, args)  ^  события окна
   v                     |
src-tauri/src/lib.rs       регистрация IPC-команд, плагины, старт приложения
src-tauri/src/commands/**  тонкие обёртки: разбор аргументов, вызов движка
   |
   v
src-tauri/src/engine/**    движок: сеть, файлы, установка, запуск, аккаунты
src-tauri/src/secrets.rs   хранилище токенов (в вебвью не выходит)
```

Правило границы: вебвью не знает секретов и не работает с путями файловой
системы напрямую. Всё, что требует диска, процессов или токенов, — команда ядра.
Фронтенд оперирует именами профилей, идентификаторами аккаунтов и ключами задач.

Файлы верхнего уровня ядра:

- [src-tauri/src/main.rs](src-tauri/src/main.rs) — точка входа, вызывает `run()`.
- [src-tauri/src/lib.rs](src-tauri/src/lib.rs) — сборка приложения Tauri:
  регистрирует команды через `generate_handler!`, настраивает окно и обработку ошибок.
- [src-tauri/src/tray.rs](src-tauri/src/tray.rs) — иконка в трее и показ окна.
- [src-tauri/src/secrets.rs](src-tauri/src/secrets.rs) — локальное хранилище
  секретов.

## Карта движка

### core — [src-tauri/src/engine/core](src-tauri/src/engine/core)

| Модуль | Назначение |
| --- | --- |
| [http.rs](src-tauri/src/engine/core/http.rs) | единственный `reqwest::Client` (собирается один раз, с системными корнями TLS и запасным вариантом на webpki), повторы, скачивание с проверкой sha1/sha256/sha512 и размера, докачка |
| [jobs.rs](src-tauri/src/engine/core/jobs.rs) | реестр идущих установок по ключу: отмена, прогресс, защита от двух установок одного и того же |
| [paths.rs](src-tauri/src/engine/core/paths.rs) | `data_dir()` и `game_root()`, перенос папки игры, атомарная запись json, размер и очистка кеша, определение Flatpak |
| [archive.rs](src-tauri/src/engine/core/archive.rs) | распаковка zip через проверенные пути |
| [safepath.rs](src-tauri/src/engine/core/safepath.rs) | `safe_join`, `safe_child`, `safe_file_name` — единственная точка валидации недоверенных путей |
| [crash.rs](src-tauri/src/engine/core/crash.rs) | панический хук и журнал падений самого лаунчера |
| [dedup.rs](src-tauri/src/engine/core/dedup.rs) | общее хранилище файлов между сборками: `objects/<xx>/<sha1>`, жёсткие ссылки вместо копий, установка без скачивания уже известного файла, сборка мусора |
| [proc.rs](src-tauri/src/engine/core/proc.rs) | запуск дочерних процессов без всплывающей консоли на Windows |

### game — [src-tauri/src/engine/game](src-tauri/src/engine/game)

`mcmeta.rs` — манифест версий Mojang и разбор version json.
`install.rs` — скачивание клиента, библиотек и ассетов (параллельно, с
проверкой хешей), установка Fabric, Quilt, Forge и NeoForge, сборка classpath.
`java.rs` — подбор мажорной версии Java, скачивание Eclipse Temurin через API
Adoptium, проверка целостности JRE (`jvm.cfg`), свой путь к Java, JDK из
SDK-расширения внутри Flatpak.
`launch.rs` — сборка аргументов, запуск JVM, чтение логов, учёт запущенных игр,
остановка, распознавание падений.
`worlds.rs`, `serversdat.rs` — миры и список серверов игры, Quick Play.
`nbt.rs` — NBT с полным round-trip; на нём читается и переписывается `level.dat`.
`worldmgr.rs` — менеджер миров: карточка мира из `level.dat` (режим, сложность,
версия, сид, иконка, размер), переименование, копия, экспорт и импорт zip,
восстановление бэкапа отдельным миром.
`tuning.rs` — авто-подбор памяти и профиля GC под машину и число модов
(`GC_FLAGS` — общий источник для авто-режима и «Буста FPS»).
`crashfix.rs` — разбор падения в действия: отключить названный загрузчиком мод,
поднять память, поставить нужную Java; `apply_crash_fix` выполняет ровно одно.
`ping.rs` — пинг сервера по протоколу Minecraft.
`playtime.rs` — статистика наигранного времени.

### content — [src-tauri/src/engine/content](src-tauri/src/engine/content)

`modrinth.rs` — поиск и установка проектов; тип контента определяет папку
(`mods`, `resourcepacks`, `shaderpacks`, `datapacks`, `saves`).
`curseforge.rs` — то же для CurseForge; поиск, проекты и запросы по отпечаткам
идут через публичное зеркало без ключа `https://api.curse.tools`, файлы
скачиваются с `*.forgecdn.net` и сверяются по sha1.
`localmeta.rs`, `scan.rs` — распознавание уже лежащих в папке файлов: сначала
sha1 на Modrinth, затем всё неопознанное — по отпечатку CurseForge
(`fingerprint.rs`, MurmurHash2 без пробельных байтов: по хешу CurseForge файлы
не ищет вовсе). Плюс разбор метаданных; из jar читаются и связи мода (`mod_id`, `provides`, `requires`,
`breaks`), поэтому зависимости видны и у файлов, которых нет в каталогах.
`deps.rs` — единый резолвер зависимостей для обоих каталогов: `dep_plan` строит
предпросмотр установки (что подтянется, что необязательно, с чем конфликт),
`install_required` ставит жёсткие зависимости транзитивно, `audit_deps`
проверяет уже собранную сборку. Установка и предпросмотр идут через один и тот
же код, поэтому разойтись не могут.
`updates.rs` — проверка и применение обновлений контента.

### profiles — [src-tauri/src/engine/profiles](src-tauri/src/engine/profiles)

`store.rs` — `profiles.json`, создание, переименование, дублирование, удаление.
`mods.rs`, `groups.rs` — содержимое сборки, группы.
`imports.rs` — поиск установок других лаунчеров (Prism, MultiMC, ATLauncher,
GDLauncher, CurseForge, Modrinth App, общие `.minecraft`) и импорт сборки.
`packfile.rs` — импорт файла сборки (`.mrpack`, архивы CurseForge).
`export.rs` — выгрузка сборки в `.mrpack`.
`backups.rs` — бэкап мира в zip.
`logs.rs` — чтение логов лаунчера и игры; помощники очистки логов — в `core/redact.rs`.

### accounts — [src-tauri/src/engine/accounts](src-tauri/src/engine/accounts)

Вход Microsoft проходит через системный браузер с возвратом на локальный адрес.
[Обработчик входа](src-tauri/src/engine/accounts/microsoft.rs) получает профиль через Xbox Live, XSTS и Minecraft Services.
Для собственной регистрации задай `NYX_MS_CLIENT_ID`. Старое имя `ADEQUATE_MS_CLIENT_ID` поддерживается.
[Сессии](src-tauri/src/engine/accounts/session.rs) обновляются в Rust.

### skins — [src-tauri/src/engine/skins](src-tauri/src/engine/skins)

`mojang.rs` — профиль, загрузка скина и смена плаща через Minecraft Services.
`library.rs` — локальная библиотека скинов и плащей.
`authlib.rs` — установка authlib-injector для входа в свой Yggdrasil.
`csl.rs` — помощники CustomSkinLoader для модовых сборок и локальное состояние мода скинов.
`heads.rs` — рендер и кеш голов-аватарок (скин Microsoft, локальная библиотека, публичный поиск Mojang).

### Буст FPS — [src-tauri/src/engine/game/fpsboost.rs](src-tauri/src/engine/game/fpsboost.rs)

Режим на сборку: ставит моды-ускорители под её загрузчик (Sodium/Embeddium и
компанию), включает профиль GC для JVM и снижает тяжёлые настройки графики в
`options.txt`. Всё, что он изменил, записано в файл настроек сборки (историческое имя
`millida-settings.json`; `fpsBoostMods`, `fpsBoostVideo`), поэтому выключение снимает
ровно свои моды и возвращает ровно прежние значения настроек.

## Интерфейс и безопасность

[App.tsx](src/App.tsx) хранит состояние интерфейса и выбирает [экран](src/screens).
При первом запуске [WelcomeModal](src/screens/WelcomeModal.tsx) предлагает выбрать язык и дизайн.
[Словари](src/i18n/index.ts) используют русский текст как ключ. Английский загружается сразу, остальные переводы по запросу.
[Оформление](src/appearance.ts) и [стили](src/styles.css) разделяют выбор темы и расположение элементов.

[API](src/api.ts) вызывает команды через `invoke` и подписывается на события через `onEvent`.
Проверяй аргументы и пути в Rust до записи файлов. Для распаковки используй
[проверку путей](src-tauri/src/engine/core/safepath.rs), для хранения токенов — [хранилище](src-tauri/src/secrets.rs).
Не выводи токены и полные параметры входа в журнал. [Ограничения WebView](src-tauri/tauri.conf.json) задают разрешённые источники.
Сохраняй `ru.adequate.launcher`, ключи `adequate.*`, формат тем `nodra-theme` и внутренние имена `nodra*`.

## Путь запуска игры

Команды `launch_profile` и `quick_play` используют [запуск игры](src-tauri/src/engine/game/launch.rs).
[Конвейер](src-tauri/src/engine/game/pipeline/mod.rs) планирует подготовку файлов и зависимостей до старта Java.

1. **Профиль.** Из `profiles.json` берутся версия игры, загрузчик и его версия;
   из файла настроек сборки (историческое имя `millida-settings.json`) — аргументы JVM, размер окна и
   выбранная Java. Настройки читаются до установки, чтобы свой путь к Java
   отменил скачивание JRE, а не отменил его задним числом.
2. **Версия и загрузчик.** `prepare_version` (`install.rs`) докачивает манифест,
   version json, клиент, библиотеки и ассеты (параллельно, с проверкой хешей),
   затем ставит загрузчик: Fabric и Quilt — из их meta-API, Forge и NeoForge —
   через официальный установщик из maven. На выходе — итоговый version json,
   главный класс и classpath в порядке из version json.
3. **Java.** `ensure_java` берёт мажор из version json, ищет уже скачанный JRE,
   проверяет его целостность и при необходимости качает Temurin.
4. **Аргументы.** `plan::jvm_args` поверх `build_args_on` подставляет подстановки Mojang (пути, ассеты,
   нативы, сессия). Сверху добавляются `-Xmx`, мера против Log4Shell
   (`-Dlog4j2.formatMsgNoLookups=true`, а для 1.7–1.11.2 — заменяющий конфиг
   логгера), пользовательские аргументы JVM, профиль GC режима «Буст FPS»
   (`fpsboost.rs`, левее пользовательских — свой флаг игрока сильнее), размер
   окна, Quick Play.
5. **Сессия.** Для аккаунта Microsoft подставляются токен, uuid и xuid; для
   Yggdrasil добавляется `-javaagent` authlib-injector. Если агент поставить не
   удалось, запуск честно уходит в офлайн-режим с предупреждением, а не
   притворяется онлайновым.
6. **Процесс.** JVM запускается с рабочей папкой сборки, без консольного окна на
   Windows; stdout и stderr читаются в `logs/launcher-latest.log` и стримятся в
   интерфейс. Мгновенный выход считается провалом запуска, а не сессией.
   Запущенные игры лежат в `RUNNING` (профиль → pid); остановка по запросу
   помечает pid, чтобы ненулевой код возврата не приняли за падение.

Прогресс всё это время уходит событием `launch-progress`, предупреждения —
`launch-warning`.

## Добавление команды и проверка

1. Добавь операцию в [движок](src-tauri/src/engine), а тонкую обёртку с `#[tauri::command]` в [команды](src-tauri/src/commands).
2. Зарегистрируй имя в [lib.rs](src-tauri/src/lib.rs). [build.rs](src-tauri/build.rs) читает этот список при сборке.
3. Опиши типы аргументов и ответа в [api.ts](src/api.ts), затем подключи вызов на нужном экране.
4. Проверь успешный вызов и ошибку. Запусти [проверки проекта](CONTRIBUTING.ru.md) и протестируй вызов через `bun run tauri dev`.

## Данные на диске

- Данные лаунчера — историческая папка `data_dir()/net.millida.launcher` (сохранена для совместимости): `profiles.json`,
  `secrets.bin`, `device.key`, `game-root.txt`, скачанные JRE в `java/`.
  На Windows это `%APPDATA%`, на macOS `~/Library/Application Support`,
  на Linux `~/.local/share`.
- Файлы игры — `game_root()`, по умолчанию `<данные>/minecraft`: `versions`,
  `libraries`, `assets`, `natives`, `runtime` и `profiles/<имя сборки>`.
  Папку можно перенести (`set_game_dir`), путь запоминается в `game-root.txt`;
  если диск недоступен, ядро сообщает об ошибке, а не делает вид, что сборок нет.
