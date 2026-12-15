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
3. In der Discord-Anwendung Redirect `https://<domain>/api/auth/callback` eintragen.
4. `docker compose up -d --build`
5. Slash-Commands einmalig registrieren: `docker compose run --rm bot node apps/bot/dist/deploy-commands.js`
6. `https://<domain>` öffnen, anmelden, Bot einladen.

## Stripe (optional)

1. Produkte „Premium“ und „Premium Plus“ mit je einem Monats- und Jahrespreis anlegen, Preis-IDs in `STRIPE_PRICE_*` eintragen.
2. Webhook-Endpunkt `https://<domain>/api/billing/webhook` mit den Events `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.finalized`; Signing-Secret in `STRIPE_WEBHOOK_SECRET`.
3. Kundenportal in Stripe aktivieren (Kündigung, Zahlungsmethode).

Ohne Stripe-Variablen ist Online-Zahlung deaktiviert; Premium kann im Admin-Bereich manuell vergeben werden.

## Updates

```bash
git pull
docker compose up -d --build     # migrate läuft automatisch vor api/bot/worker
```

Der Bot beendet Shards bei `SIGTERM` sauber (`stop_grace_period: 30s`), der Worker schließt laufende Jobs ab.

## Skalierung

- **Bot:** `SHARD_COUNT=auto` nutzt Discords empfohlene Shard-Anzahl. Ab ca. 2 500 Servern pro Shard verteilt der ShardingManager automatisch.
- **API/Dashboard:** zustandslos (Sitzungen in Redis) – mehrere Instanzen hinter Caddy (`reverse_proxy api-1:4000 api-2:4000`).
- **Worker:** mehrere Instanzen möglich; BullMQ verteilt Jobs, Repeatable-Jobs werden nur einmal eingeplant.
- **PostgreSQL:** Connection-Pooling über PgBouncer empfohlen, sobald > 4 Dienstinstanzen laufen.
