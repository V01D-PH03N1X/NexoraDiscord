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

## Logs

Alle Dienste schreiben strukturierte JSON-Logs (pino) nach stdout; Docker rotiert sie (20 MB × 5). Zentralisierung z. B. mit Loki/Promtail oder Vector. Wichtige Felder: `service`, `guildId`, `shard`, `reqId`, `err`.

Fehler werden zusätzlich in der Tabelle `ErrorLog` gespeichert (30 Tage) und sind im Admin-Bereich unter „Fehler“ einsehbar.

## Admin-Bereich

`/admin` ist nur für Discord-IDs in `PLATFORM_ADMIN_IDS` erreichbar (serverseitig geprüft). Funktionen: Status inkl. Shards, Benutzer sperren, Premium manuell vergeben/widerrufen, Limit-Overrides, Feature-Flags, globale Slur-Liste, Ankündigung, Wartungsmodus, Fehlerprotokoll, Audit-Log, Missbrauchserkennung.
