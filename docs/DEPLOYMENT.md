# Deployment

## Überblick

`docker-compose.yml` startet: `postgres`, `redis`, `migrate` (einmalig `prisma migrate deploy`), `api`, `bot`, `worker`, `dashboard` und `caddy` (TLS via Let's Encrypt, Reverse Proxy). Alle Node-Dienste werden aus einem gemeinsamen Multi-Stage-`Dockerfile` gebaut (`--target api|bot|worker|dashboard|migrate`), laufen als unprivilegierter Benutzer und haben Docker-Healthchecks.

## Schritte

1. Server mit Docker ≥ 24 und Compose v2, DNS-A/AAAA-Eintrag der Domain auf den Server, Ports 80/443 offen.
2. `cp .env.example .env` und ausfüllen:
   - `SITE_ADDRESS`, `PUBLIC_DASHBOARD_URL=https://<domain>`, `PUBLIC_API_URL=https://<domain>/api`
   - `SESSION_SECRET` (`openssl rand -base64 48`), `TOKEN_ENCRYPTION_KEY` (`openssl rand -hex 32`)
   - Discord-Werte, `PLATFORM_ADMIN_IDS` (deine Discord-User-ID)
   - `POSTGRES_PASSWORD` und passend dazu `DATABASE_URL`
   - `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_ADDRESS` (Zeilen durch Kommas getrennt) und `LEGAL_CONTACT_EMAIL` für Impressum, Datenschutz und AGB
3. In der Discord-Anwendung Redirect `https://<domain>/api/auth/callback` eintragen.
4. `docker compose up -d --build`
5. Slash-Commands einmalig registrieren: `docker compose run --rm bot node apps/bot/dist/deploy-commands.js`
6. `https://<domain>` öffnen, anmelden, Bot einladen.
7. Prüfen: `docker compose run --rm bot node apps/bot/dist/doctor.js` (Intents, Commands, Rechte, DB, Redis – siehe OPERATIONS.md).

**Wichtig:** Im Discord Developer Portal unter _Bot → Privileged Gateway Intents_ „Server Members Intent“ und
„Message Content Intent“ aktivieren. Ohne sie lehnt Discord die Verbindung ab – der Bot erscheint dann offline und das Dashboard meldet ihn als „nicht auf dem Server“.

## Stripe (optional)

1. `STRIPE_SECRET_KEY` in `.env` eintragen und Produkte samt Preisen anlegen lassen: `docker compose run --rm --no-deps api node apps/api/dist/stripe-setup.js` (mit Live-Schlüssel zusätzlich `--live`). Die ausgegebenen Preis-IDs in `STRIPE_PRICE_*` übernehmen. Mehrfaches Ausführen legt nichts doppelt an.
2. Webhook-Endpunkt `https://<domain>/api/billing/webhook` mit den Events `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.finalized`; Signing-Secret in `STRIPE_WEBHOOK_SECRET`.
3. Kundenportal in Stripe aktivieren (Zahlungsmethode, Rechnungen, Tarifwechsel nur zwischen den Preisen aus Schritt 1; Mengenänderung aus). Bei einem Wechsel auf einen kleineren Tarif behalten die zuerst zugewiesenen Server Premium, überzählige werden freigegeben. Die Kündigung im Portal kann aktiv bleiben, aber nur mit „Am Ende des Abrechnungszeitraums kündigen“, nicht „Sofort kündigen“: Yukora bestätigt sie per E-Mail und weist ab dem zweiten Jahr auf das frühere Ende mit Erstattung über `/cancel` hin.
4. E-Mail-Versand einrichten: Bei [Resend](https://resend.com/domains) die Domain verifizieren, einen API-Schlüssel nur mit Senderecht anlegen und `RESEND_API_KEY`, `MAIL_FROM` (z. B. `Yukora <vertrag@example.com>`) sowie `LEGAL_CONTACT_EMAIL` setzen. Yukora verschickt damit Vertragsbestätigung samt Widerrufsbelehrung, Kündigungs- und Widerrufsbestätigungen. Ohne Versand beginnt die Widerrufsfrist nicht zu laufen.

Kündigungen (`/cancel`) und Widerrufe (`/withdraw`) laufen automatisch samt Erstattung über Stripe. Nur nicht zuordenbare, verspätete und außerordentliche Fälle landen unter `/admin` → „Kündigungen“ und als E-Mail bei `LEGAL_CONTACT_EMAIL`.

Ohne Stripe-Variablen ist Online-Zahlung deaktiviert; Premium kann im Admin-Bereich manuell vergeben werden.

## Updates

```bash
git pull
docker compose up -d --build     # migrate läuft automatisch vor api/bot/worker
```

Der erste Build dauert am längsten. Danach baut Docker nur, was sich geändert hat: Abhängigkeiten, Prisma-Client, Node-Dienste und Dashboard liegen in getrennten Schritten, und der Next-Cache bleibt auf dem Server erhalten.

- `docker compose build --no-cache` und `docker builder prune` löschen diese Vorteile – nur bei Problemen verwenden.
- Alte, ungenutzte Images räumt `docker image prune` auf, ohne den Build-Cache zu löschen.
- Nur ein Dienst geändert? `docker compose up -d --build dashboard` baut nur diesen (bei neuen Migrationen immer alles bauen).
- Zeigt `docker compose build --progress=plain`, dass vor allem `next build` lange braucht, fehlt dem Server meist Arbeitsspeicher (`free -h`): 4 GB oder etwas Swap helfen.

Der Bot beendet Shards bei `SIGTERM` sauber (`stop_grace_period: 30s`), der Worker schließt laufende Jobs ab.

## Skalierung

- **Bot:** `SHARD_COUNT=auto` nutzt Discords empfohlene Shard-Anzahl. Ab ca. 2 500 Servern pro Shard verteilt der ShardingManager automatisch.
- **Bot über mehrere Hosts:** auf allen Hosts dieselbe `SHARD_COUNT` (feste Zahl) und gemeinsame Postgres/Redis, pro Host eine eigene
  `SHARD_LIST` (z. B. `0-3` und `4-7`). IDENTIFY wird hostübergreifend über Redis gedrosselt (Discords `max_concurrency`), die
  Dashboard-Befehle erreichen jeden Shard über Redis Pub/Sub, `/health` prüft nur die Shards des jeweiligen Hosts.
- **API/Dashboard:** zustandslos (Sitzungen in Redis) – mehrere Instanzen hinter Caddy (`reverse_proxy api-1:4000 api-2:4000`).
- **Worker:** mehrere Instanzen möglich; BullMQ verteilt Jobs, Repeatable-Jobs werden nur einmal eingeplant.
- **PostgreSQL:** Connection-Pooling über PgBouncer empfohlen, sobald > 4 Dienstinstanzen laufen.
