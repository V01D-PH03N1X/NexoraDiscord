# Roadmap & TODO

Stand: 15.12.2026

## Phase 1–2: Fundament, Kernlogik ✅
- [x] Monorepo (pnpm Workspaces), TypeScript strict, ESLint, Prettier, Vitest
- [x] Prisma-Schema für alle Module, initiale Migration
- [x] Zod-Schemas aller Modulkonfigurationen (geteilt von API, Bot, Dashboard)
- [x] Entitlements (Free/Premium/Premium Plus) mit Limits und Admin-Overrides
- [x] Automod-Engine (14 Regeltypen, Bedingungen, Aktionen, Eskalation) – getestet
- [x] TagScript-Engine (Variablen, Argumente, Bedingungen, Zufall, Mathe, Aktionen) – getestet

## Phase 3: Dashboard ✅
- [x] Login über Discord OAuth2, Serverauswahl, Übersicht mit Statistiken
- [x] Konfigurationsseiten für alle Module, Embed-Builder mit Vorschau und JSON-Import/-Export
- [x] Fallverwaltung, Mitgliederprofile, Leaderboard-Verwaltung, Vorschlagsentscheidungen
- [x] Live-Updates per WebSocket
- [x] Konto: Abrechnung, Server-Zuweisung, Datenexport, Kontolöschung, Abmeldung überall
- [x] Admin-Bereich

## Phase 4–6: Bot, Worker, Premium ✅
- [x] Moderation, Automod, Reaction Roles, Autoroles, Logging, Welcome/Farewell
- [x] Custom Commands, Trigger, Levels, Suggestions, Starboard, Sticky Messages, Temp Channels, Fun
- [x] Feeds (Twitch, YouTube, RSS, Gratis-Spiele), geplante Nachrichten, Erinnerungen
- [x] Stripe Checkout, Kundenportal, Webhooks, Rechnungen; manuelle Vergabe

## Phase 7–8: Betrieb ✅
- [x] Dockerfile (Multi-Stage), Compose mit Migration, Caddy, Healthchecks
- [x] Doku: Architektur, Deployment, Backup, Monitoring

## Offen / nächste Schritte
- [ ] **End-to-End-Test mit echtem Discord-Bot und echter Datenbank** in einer Staging-Umgebung (lokal nur mit Mocks/Stubs getestet)
- [ ] Integrationstests der Bot-Module gegen eine Test-Guild
- [ ] Mehrsprachigkeit (Bot und Dashboard sind derzeit nur Deutsch)
- [ ] Cluster-Sharding über mehrere Hosts (derzeit ein `ShardingManager` pro Bot-Container)
- [ ] Prometheus-Metriken-Endpunkt (`/metrics`) für API, Bot und Worker
- [ ] Live-WebSocket in der lokalen Entwicklung ohne Reverse Proxy (Next-Rewrites leiten keine WebSockets weiter)
- [ ] Eigenes Bot-Branding (Premium Plus) setzt Avatar/Banner/Nickname über das Server-Profil des Bots – Live-Test mit Discord und Rate-Limits steht aus
- [ ] Feature-Flags werden bereitgestellt (`flags` in der Guild-Meta), aber noch von keiner Funktion abgefragt
- [ ] Barrierefreiheits-Audit des Dashboards (Tastatur-Navigation der Dialoge ist umgesetzt, kein vollständiger Audit)
