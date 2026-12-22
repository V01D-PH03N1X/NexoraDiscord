# Yukora – Architektur

Yukora ist eine modulare Discord-Bot-Plattform: ein Bot-Prozess (geshardet), ein Worker für zeitgesteuerte Arbeit, eine REST/WebSocket-API und ein Next.js-Dashboard. Alle Dienste teilen sich PostgreSQL (Prisma) und Redis.

```
                ┌──────────────┐  HTTPS   ┌────────────┐
 Browser ──────▶│    Caddy     │─────────▶│ Dashboard  │ Next.js (App Router)
                │ Reverse Proxy│  /api/*  ├────────────┤
                │              │─────────▶│    API     │ Fastify 5, REST + WebSocket
                └──────────────┘          └─────┬──────┘
                                                │ Prisma / ioredis
          Discord Gateway                ┌──────┴──────┐
 Discord ◀──────────────▶ Bot (Shards) ──┤ PostgreSQL  │
          Discord REST   ◀── Worker ─────┤ Redis       │ Pub/Sub, Caches, BullMQ
                                         └─────────────┘
```

## Monorepo

| Pfad                | Inhalt                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`          | Fastify-API: OAuth2-Login, Sitzungen, Guild-Konfiguration, Billing (Stripe), Admin, WebSocket `/live/:guildId`                                      |
| `apps/bot`          | discord.js-Bot mit `ShardingManager` (`src/index.ts`) und Shard-Prozess (`src/shard.ts`), Module in `src/modules`, Slash-Commands in `src/commands` |
| `apps/worker`       | BullMQ-Worker: Feeds (Twitch, YouTube, RSS, Gratis-Spiele), geplante Nachrichten, Erinnerungen, ablaufende Strafen, Datenaufbewahrung               |
| `apps/dashboard`    | Next.js 16 / React 19 / Tailwind 4 / TanStack Query / React Hook Form + Zod / Recharts                                                              |
| `packages/shared`   | Framework-freie Kernlogik: Zod-Schemas aller Module, Entitlements, Automod-Engine, TagScript-Engine, Cron, Dauer-Parser, Event-Typen                |
| `packages/database` | Prisma-Schema, Migrationen, Client-Factory (`@prisma/adapter-pg`)                                                                                   |
| `packages/discord`  | REST-Client für Discord (genutzt von API und Worker), Berechtigungs-Bitfelder                                                                       |
| `packages/ui`       | UI-Komponentenbibliothek (shadcn-Stil, eigene Gestaltung)                                                                                           |
| `packages/config`   | Validierte Umgebungsvariablen (Zod), strukturierter Logger (pino)                                                                                   |

## Zentrale Designentscheidungen

**Eine Quelle der Wahrheit für Konfiguration.** Jede Modulkonfiguration ist ein Zod-Schema in `packages/shared/src/schemas/modules.ts`. Die API validiert damit jeden Schreibzugriff, das Dashboard validiert Formulare mit _demselben_ Schema (`zodResolver`), der Bot liest typisierte Konfiguration. Gespeichert wird je Modul eine Zeile `GuildModule(guildId, module, enabled, config JSONB)`. Entitäten mit eigener Identität (Automod-Regeln, Reaction Roles, Custom Commands, Feeds …) haben eigene Tabellen.

**Konfigurationsänderungen in Echtzeit.** Nach jedem Schreibzugriff publiziert die API `nexora:config:invalidate` über Redis. Alle Bot-Shards und der Worker verwerfen daraufhin ihren Cache für diese Guild. Das Dashboard erhält `config.updated` über den WebSocket.

**Premium wird serverseitig erzwungen.** `packages/shared/src/entitlements.ts` definiert alle Features mit Mindeststufe und Limits pro Stufe (Free/Premium/Premium Plus). Die API prüft bei jedem Create/Update (`assertFeature`, `assertLimit` → HTTP 402), der Bot prüft vor der Ausführung (z. B. Regex-Regeln, XP-Multiplikatoren), der Worker vor dem Polling. Admin-Overrides (`EntitlementOverride`) können einzelne Limits pro Server erhöhen. Das Dashboard zeigt Limits nur an.

**Berechtigungen.** Jede Route unter `/guilds/:guildId` durchläuft `assertGuildAccess`: Der Benutzer muss laut Discord-OAuth (`guilds`-Scope, 60 s gecacht) _Server verwalten_ oder _Administrator_ besitzen, Owner sein oder eine im Modul „Allgemein“ hinterlegte Manager-Rolle haben (über die Bot-API verifiziert). Slash-Commands nutzen `default_member_permissions`; Server-Admins können die Sichtbarkeit zusätzlich in Discords Integrations-Einstellungen anpassen. Moderationsaktionen prüfen Rollenhierarchie von Moderator _und_ Bot – Yukora umgeht keine Discord-Berechtigung.

**Bot ↔ API.** Aktionen, die einen Gateway-Kontext benötigen (z. B. Reaction-Role-Nachricht veröffentlichen, Embed senden), schickt die API als Befehl über Redis (`nexora:bot:commands`) an den Shard, der die Guild hält; Antworten kommen über einen Reply-Kanal mit Timeout. Einfache Lese-/Schreibzugriffe (Kanäle, Rollen, Mitglieder) laufen direkt über die Discord-REST-API mit Bot-Token im Backend.

**Sharding.** `ShardingManager` mit `SHARD_COUNT=auto`. Jeder Shard meldet Status/Ping/Guild-Anzahl alle 30 s in den Redis-Hash `nexora:shards`; der Health-Endpoint des Bots ist nur gesund, wenn alle Shards frisch `ready` melden. Für horizontale Skalierung über Maschinen hinweg kann `SHARD_COUNT` + Cluster-Aufteilung ergänzt werden (siehe TODO).

**Sitzungen & Sicherheit.**

- OAuth2 Authorization Code Flow mit `state` (Cookie, einmalig), Tokens AES-256-GCM-verschlüsselt in der DB.
- Sitzung: zufällige ID in signiertem `httpOnly`, `SameSite=Lax` Cookie; Daten in Redis (Laufzeit 7 Tage).
- CSRF: Double-Submit-Token pro Sitzung (`x-csrf-token`) + Origin-Prüfung bei allen schreibenden Requests.
- XSS: React escaped alles; der Discord-Markdown-Renderer erzeugt React-Elemente, nie HTML. Strikte CSP, `X-Frame-Options: DENY`.
- SQL-Injection: ausschließlich Prisma mit parametrisierten Queries.
- Rate-Limits: global pro Sitzung/IP (`@fastify/rate-limit`, Redis-Store), strengere Limits für Login, Datenexport, Kontolöschung, Embed-Versand.
- Audit-Log jeder Konfigurationsänderung mit Akteur, Ziel und Metadaten.
- DSGVO: `/me/export` (JSON aller personenbezogenen Daten), `DELETE /me` (Löschung/Pseudonymisierung), Aufbewahrungsfristen pro Server, automatische Löschung 30 Tage nach Entfernen des Bots.

**Jobs.** Wiederkehrende Arbeit läuft im Worker als BullMQ-Repeatable-Jobs (idempotent, mit Retries und Backoff). Ablaufende Strafen (Tempban, Temp-Rollen) werden als verzögerte Jobs geplant und zusätzlich minütlich nachgeholt, damit nach Ausfällen nichts verloren geht.

**Graceful Shutdown.** Alle Prozesse reagieren auf `SIGTERM`/`SIGINT`: API schließt HTTP- und WebSocket-Verbindungen, Worker lässt laufende Jobs zu Ende laufen, Bot zerstört Clients sauber; danach werden Prisma und Redis getrennt.

## Datenfluss-Beispiel: Automod

1. Nachricht trifft auf dem Shard ein → `modules/automod.ts` lädt (gecacht) Regeln + Entitlements.
2. `evaluateMessage` aus `packages/shared/src/automod/engine.ts` (rein funktional, getestet) liefert Treffer und Aktionen.
3. Aktionen werden ausgeführt (löschen, warnen, Timeout …), ein Fall wird angelegt, Eskalationsstufen geprüft.
4. `case.created` wird über Redis an die API publiziert → WebSocket → Dashboard aktualisiert Fallliste live.

## Tests

- `packages/shared`: Unit-Tests für Automod-Engine, TagScript, Dauer-Parser, Entitlements.
- `apps/api`: Integrationstests mit `fastify.inject`, In-Memory-Redis und Prisma-Stub (Auth-Gates, CSRF, Berechtigungen, Premium-Limits, Validierung).
- `apps/worker`: Feed-Parser-Tests.
- `apps/dashboard`: Playwright-E2E-Tests (Startseite, Login-Weiterleitung, Schutz der App-Routen).
