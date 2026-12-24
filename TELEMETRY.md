# Telemetry

Russian version: [TELEMETRY.ru.md](TELEMETRY.ru.md)

**Nyx Launcher does not send telemetry.**

The launcher does not collect usage statistics or upload crash reports, hardware details, click histories or installation identifiers.

Launcher logs and crash reports stay on your computer in the game instance folder (`logs/`, `crash-reports/`). Log redaction helpers are kept for local crash analysis and for any log text you choose to share yourself.

Third-party services that the launcher contacts for normal operation (Mojang, Modrinth, CurseForge via the public `api.curse.tools` mirror, authlib-injector and public DNS fallback) are listed in [SAFETY.md](SAFETY.md). None of them receives launcher usage statistics.
