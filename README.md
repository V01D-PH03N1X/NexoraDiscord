# Yukora

Modulare Discord-Bot-Plattform mit Web-Dashboard: Moderation, Automod, Reaction Roles, Logging, Welcome, Custom Commands mit TagScript, Trigger, Levels, Suggestions, Tickets, Gewinnspiele, Zählkanal, Quiz, Statistik-Kanäle, Server-Statistiken, Rang- und Willkommenskarten als Bild, Mitspielersuche, Frage des Tages, Server-Backup, Starboard, Sticky Messages, Temp Voice (Join-to-Create mit Steuerungs-Interface), CamOnly-Kanäle, Geburtstage, AutoPurge (Premium), Feeds, geplante Nachrichten, Erinnerungen, Embed-Builder und Premium-Pakete. Oberfläche und Bot auf Deutsch und Englisch.

- Architektur: [ARCHITECTURE.md](ARCHITECTURE.md)
- Roadmap / offene Punkte: [TODO.md](TODO.md)
- Produktivbetrieb: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), Backup & Monitoring: [docs/OPERATIONS.md](docs/OPERATIONS.md)

> Yukora hieß früher Nexora. Interne Kennungen heißen absichtlich weiter `nexora`: Docker-Projekt, Datenbank, Redis-Schlüssel, Metriken, Cookie `nexora_lang` und die Pakete `@nexora/*`. Den Docker-Projektnamen nicht ändern, sonst startet der Stack mit leeren Volumes.

## Voraussetzungen

- Node.js ≥ 22 (getestet mit 24/26), pnpm 11 (`corepack enable`)
- Docker (für PostgreSQL 17 und Redis 8 lokal oder den kompletten Stack)
- Eine Discord-Anwendung mit Bot (https://discord.com/developers/applications)
  - Bot → Privileged Gateway Intents: **Server Members** und **Message Content** aktivieren
  - OAuth2 → Redirects: `http://localhost:4000/auth/callback` (lokal) bzw. `https://<domain>/api/auth/callback`

## Lokale Entwicklung

```bash
pnpm install
cp .env.example .env            # Werte eintragen, für lokal:
#   DATABASE_URL=postgresql://nexora:nexora@localhost:5432/nexora
#   REDIS_URL=redis://localhost:6379
#   PUBLIC_DASHBOARD_URL=http://localhost:3000
#   PUBLIC_API_URL=http://localhost:4000
#   COOKIE_SECURE=false  NODE_ENV=development
pnpm infra:up                   # PostgreSQL + Redis in Docker
pnpm db:generate
pnpm db:deploy                  # Migrationen anwenden
pnpm commands:deploy            # Slash-Commands registrieren (mit DEV_GUILD_ID sofort)

# je ein Terminal:
pnpm dev:api
pnpm dev:bot
pnpm dev:worker
pnpm dev:dashboard              # http://localhost:3000
```

Das Dashboard ruft die API same-origin unter `/api/*` auf; Next.js leitet lokal an `http://localhost:4000` weiter (`API_INTERNAL_URL`). Die Live-Verbindung (WebSocket) wird von Next-Rewrites nicht weitergereicht – lokal funktioniert alles, Live-Updates erscheinen dann nach dem nächsten Neuladen. Mit dem Docker-Stack (Caddy) funktioniert auch der WebSocket.

Die Umgebungsvariablen werden beim Start jedes Dienstes validiert; fehlende Werte werden mit Klartext-Meldung gemeldet.

### Bekannte Stolpersteine unter Windows

- Bricht `pnpm install` mit `readStream must be readable` im Prisma-Preinstall ab: `pnpm install --ignore-scripts`, danach `pnpm db:generate`.
- Liegt das Projekt in einem sehr tief verschachtelten Ordner, kann Node `esbuild.exe` bzw. die Prisma-Schema-Engine nicht starten (`spawn … ENOENT`, Windows-Pfadlänge). Abhilfe: Projekt in einen kurzen Pfad (z. B. `C:\dev\nexora`) legen oder `ESBUILD_BINARY_PATH` / `PRISMA_SCHEMA_ENGINE_BINARY` auf eine Kopie der Binärdatei setzen.

## Sprachen (Deutsch / Englisch)

- **Schlüssel ist der deutsche Text:** `t('Gespeichert')`, Platzhalter als `{name}`. Die englischen Übersetzungen liegen in `packages/shared/src/i18n/en/` (`common`, `bot` – auch für den Worker –, `api`, `dashboard`). Fehlt eine Übersetzung, erscheint der deutsche Text.
- **Dashboard:** Sprache aus dem Cookie `nexora_lang` (Umschalter oben rechts), sonst aus `Accept-Language`.
- **API:** Fehlermeldungen in derselben Sprache (Cookie vor `Accept-Language`).
- **Bot und Worker:** Sprache pro Server unter _Einstellungen → Bot-Sprache_ (`general.language`). Standardtexte (z. B. Level-Up, Begrüßung) werden übersetzt, selbst geschriebene Texte bleiben unverändert. Slash Commands bekommen englische Namen und Beschreibungen für englische Discord-Clients – nach einem Update die Befehle einmal neu registrieren: im Docker-Betrieb `docker compose run --rm bot node apps/bot/dist/deploy-commands.js` (siehe [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)), lokal `pnpm commands:deploy` (braucht `DISCORD_CLIENT_ID` und `DISCORD_BOT_TOKEN` in der lokalen `.env`).
- **Neue Texte:** `pnpm test` prüft, dass jeder `t('…')`-Text eine englische Übersetzung hat (oder in `en/same.ts` als unverändert eingetragen ist) und die Platzhalter übereinstimmen.

## Umzug von Carl-bot

Dashboard → Server → „Umzug von Carl-bot“. Carl-bot hat keinen Gesamtexport; der Assistent nutzt nur dokumentierte Ausgaben und Daten des eigenen Servers, nie Carl-bot-Zugangsdaten.

- **Reaction Roles:** vorhandene Nachrichten werden übernommen und bleiben unverändert (`POST /reaction-roles/adopt`); ein Link zur Ausgabe von `/reactionrole show` findet alle auf einmal
- **Tags und Begrüßungstexte:** Übersetzung nach Yukora-TagScript (`packages/shared/src/import/carl.ts`); nicht Übertragbares wird gemeldet und ausgeschaltet gespeichert
- **Level:** Link zur Ausgabe von `/level leaderboard` oder Liste aus ID/Name und XP/Level; Levelkurve Basis 100, Zuwachs 5 entspricht Carl-bot
- **Logging:** Zahlencode aus `/log export`

## Tests

```bash
pnpm typecheck      # alle Pakete
pnpm test           # Vitest: Unit- und API-Integrationstests
pnpm test:e2e       # Playwright gegen das gebaute Dashboard (vorher: pnpm --filter @nexora/dashboard build)
                    # ohne gebündeltes Chromium: PW_CHANNEL=msedge pnpm test:e2e
```

## Produktion

```bash
cp .env.example .env    # ausfüllen
docker compose up -d --build
```

Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
