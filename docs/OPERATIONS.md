# Betrieb: Backup, Monitoring, Logs

## Backup

**PostgreSQL** enthält alle dauerhaften Daten. Tägliches Backup per Cron auf dem Host:

```bash
# /etc/cron.d/nexora-backup – täglich 03:15, 14 Tage aufbewahren
15 3 * * * root cd /opt/nexora && docker compose exec -T postgres pg_dump -U nexora -Fc nexora > /var/backups/nexora/$(date +\%F).dump && find /var/backups/nexora -name '*.dump' -mtime +14 -delete
```

Backups verschlüsselt außerhalb des Servers ablegen (z. B. `restic`, `borg` oder S3 mit Server-Side-Encryption).

**Wiederherstellung:**

```bash
docker compose stop api bot worker
docker compose exec -T postgres pg_restore -U nexora -d nexora --clean --if-exists < backup.dump
docker compose start api bot worker
```

**Redis** enthält nur Sitzungen, Caches und Job-Warteschlangen (AOF aktiviert). Ein Verlust meldet Benutzer ab und plant wiederkehrende Jobs beim Worker-Start neu; fällige Strafen werden aus der Datenbank nachgeholt.

## Health-Checks

| Dienst | Endpoint | gesund wenn |
| --- | --- | --- |
| API | `:4000/health` (Liveness), `GET /api/ready` (extern) | `/ready`: DB und Redis erreichbar |
| Bot | `:4100/health` | alle Shards melden `ready` innerhalb der letzten 120 s |
| Worker | `:4200/health` | Redis erreichbar, alle Worker laufen |

Docker markiert Container als `unhealthy`; für externe Überwachung `https://<domain>/api/ready` mit Uptime Kuma, Better Stack o. Ä. prüfen.

## Diagnose

```bash
docker compose run --rm bot node apps/bot/dist/doctor.js                    # alles prüfen
docker compose run --rm bot node apps/bot/dist/doctor.js --guild <server-id> # gezielt einen Server
docker compose run --rm bot node apps/bot/dist/doctor.js --send-test <kanal-id>  # zusätzlich Schreibtest
```

Prüft Token und `DISCORD_CLIENT_ID`, die privilegierten Intents (Server Members, Message Content), registrierte
Slash-Commands, Gateway-Limits, PostgreSQL inkl. fehlgeschlagener Migrationen, Redis, Shard-Heartbeats sowie pro Server
fehlende Bot-Rechte und konfigurierte Rollen oberhalb der Bot-Rolle. Ändert nichts (außer mit `--send-test`), Exit-Code 1 bei Fehlern.
Typische Ursache für „Bot reagiert nicht / Dashboard meldet Bot fehlt“: deaktivierte Intents oder nicht registrierte Commands.

## Metriken (Prometheus)

| Dienst | Endpoint (nur internes Docker-Netz) | Inhalt |
| --- | --- | --- |
| API | `api:9464/metrics` (`API_METRICS_PORT`) | Requests nach Route/Status, Latenz-Histogramm, offene Live-WebSockets, Node-Prozess |
| Bot | `bot:4100/metrics` | pro Shard: verbunden, Server, Gateway-Ping, Befehle, Interaktionsfehler, Automod-Aktionen, erstellte Temp-Kanäle |
| Worker | `worker:4200/metrics` | Jobs abgeschlossen/fehlgeschlagen, Laufzeit, Warteschlangenlängen |

Mitgelieferter Prometheus: `docker compose --profile monitoring up -d` – erreichbar nur auf dem Host unter `127.0.0.1:9090`
(z. B. per SSH-Tunnel oder als Datenquelle für Grafana). Die Metrik-Ports werden nicht nach außen veröffentlicht.

## Notschalter (Feature-Flags)

Im Admin-Bereich unter „Konfiguration“ lässt sich pro Modul ein Notschalter `disable.<modul>` anlegen. Aktiv (global oder nur für
eingetragene Server) gilt das Modul sofort in Bot, Worker und API als deaktiviert, das Dashboard zeigt einen Hinweis und verhindert
das Einschalten. Die Einstellungen der Server bleiben erhalten. Andere Flags werden weiterhin in der Guild-Meta (`flags`) bereitgestellt.

## Logs

Alle Dienste schreiben strukturierte JSON-Logs (pino) nach stdout; Docker rotiert sie (20 MB × 5). Zentralisierung z. B. mit Loki/Promtail oder Vector. Wichtige Felder: `service`, `guildId`, `shard`, `reqId`, `err`.

Fehler werden zusätzlich in der Tabelle `ErrorLog` gespeichert (30 Tage) und sind im Admin-Bereich unter „Fehler“ einsehbar.

## Admin-Bereich

`/admin` ist nur für Discord-IDs in `PLATFORM_ADMIN_IDS` erreichbar (serverseitig geprüft). Funktionen: Status inkl. Shards, Benutzer sperren, Premium manuell vergeben/widerrufen, Limit-Overrides, Feature-Flags, globale Slur-Liste, Ankündigung, Wartungsmodus, Fehlerprotokoll, Audit-Log, Missbrauchserkennung.
