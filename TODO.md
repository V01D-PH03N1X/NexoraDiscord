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
- [x] Temp Voice: Interface mit Buttons (Kanal-Chat und zentraler Kanal), `/voice`, Sperren/Verstecken, Vertrauen/Blockieren, Einladen, Rauswerfen, Region, Übernehmen/Übertragen, gespeicherte Einstellungen pro Mitglied, Aufräumen nach Neustart
- [x] Geburtstage: `/birthday`, persönliche Zeitzone, Gratulation zur eingestellten Uhrzeit, Geburtstagsrolle für 24 h, Dashboard-Verwaltung, DSGVO-Export/-Löschung
- [x] Temp Voice: Warteraum mit Beitrittsanfragen (Annehmen/Ablehnen per Button, Sperrliste gilt auch dort)
- [x] Feeds (Twitch, YouTube, RSS, Gratis-Spiele), geplante Nachrichten, Erinnerungen
- [x] Stripe Checkout, Kundenportal, Webhooks, Rechnungen; manuelle Vergabe

## Phase 7–8: Betrieb ✅

- [x] Dockerfile (Multi-Stage), Compose mit Migration, Caddy, Healthchecks
- [x] Doku: Architektur, Deployment, Backup, Monitoring

## Offen / nächste Schritte

- [ ] **End-to-End-Test mit echtem Discord-Bot und echter Datenbank** in einer Staging-Umgebung (lokal nur mit Mocks/Stubs getestet)
- [ ] Integrationstests der Bot-Module gegen eine Test-Guild
- [x] Tickets: Nachricht mit Knöpfen oder Menü, mehrere Arten, Übernehmen, Mitglieder hinzufügen, Protokoll, automatisches Schließen, `/ticket`
- [x] Rang- und Willkommenskarten als Bild (eigener Hintergrund mit Premium), Server-Statistiken, Mitspielersuche (`/lfg`), Frage des Tages (`/qotd`)
- [x] Gewinnspiele (`/giveaway`), Zählkanal (`/counting`), Quiz (`/quiz`), Statistik-Kanäle
- [x] Server-Backup: Rollen, Kanäle, Rechte und Einstellungen sichern, Fehlendes wiederherstellen (nur Administratoren)
- [x] AutoPurge (Premium), CamOnly-Kanäle, 17 weitere Spaß-Befehle
- [x] Umzug von Carl-bot: Reaction Roles (vorhandene Nachrichten), Tags, Level, Logging, Begrüßungstexte
- [x] Carl-bot-Ausgaben (`/reactionrole show`, `/level leaderboard`) per Nachrichtenlink einlesen
- [x] Mehrsprachigkeit Deutsch/Englisch (Dashboard, API, Bot, Worker, Slash Commands)
- [ ] Englische Rechtstexte (Datenschutz, Nutzungsbedingungen) rechtlich prüfen lassen
- [ ] Live-Tests gegen Discord: Tickets, Gewinnspiele, Quiz, Zählkanal, Statistik-Kanäle, Karten (Zeichnen unter Alpine), Mitspielersuche, Frage des Tages, Server-Backup (Wiederherstellung zuerst auf einem Testserver), Temp Voice (inkl. Warteraum), Geburtstage, Bot-Branding (Avatar/Banner/Nickname, Rate-Limits) – Hilfe: `doctor.js` prüft Intents, Commands, Rechte
- [ ] Manueller Barrierefreiheits-Test mit Screenreader (automatisch geprüft: axe/WCAG 2.1 AA auf öffentlichen Seiten und einer Modulseite, Dialog-Tastaturbedienung)
- [x] Sharding über mehrere Hosts (`SHARD_LIST`, hostübergreifende IDENTIFY-Drosselung über Redis)
- [x] Prometheus-Metriken (`/metrics`) für API, Bot und Worker, optionales Compose-Profil `monitoring`
- [x] Live-WebSocket in der lokalen Entwicklung (direkt zur API auf Port 4000, `NEXT_PUBLIC_LIVE_URL` zum Überschreiben)
- [x] Feature-Flags: Notschalter `disable.<modul>` wirken in Bot, Worker, API und Dashboard
- [x] Diagnose-Werkzeug `doctor.js` für den Echtbetrieb
