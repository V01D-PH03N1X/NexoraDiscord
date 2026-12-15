import { cacheKeys } from '@nexora/shared';
import type { Redis } from 'ioredis';
import { Counter, Gauge, Registry, collectDefaultMetrics } from 'prom-client';

/** Redis-Hash mit Zählern eines Shards (Shards laufen in eigenen Prozessen). */
export const shardMetricsKey = (shardId: number) => `nexora:metrics:shard:${shardId}`;

/** Im Shard-Prozess: Zähler hochzählen (Fehler werden ignoriert – Metriken dürfen nichts blockieren). */
export function incShardMetric(
  redis: Redis,
  shardId: number,
  field: 'commands' | 'interaction_errors' | 'automod_actions' | 'temp_channels_created',
  by = 1,
): void {
  void redis.hincrby(shardMetricsKey(shardId), field, by).catch(() => undefined);
}

/**
 * Metriken des Shard-Managers für Prometheus. Liest die Werte der eigenen Shards aus Redis,
 * damit bei Sharding über mehrere Hosts jeder Host nur seine Shards meldet.
 */
export function createBotMetrics(redis: Redis, shardIds: () => number[]): Registry {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry, prefix: 'nexora_bot_manager_' });

  const readStatus = async () => {
    const ids = shardIds();
    const raw = ids.length ? await redis.hmget(cacheKeys.shardStatus, ...ids.map(String)) : [];
    return ids.map((id, i) => ({
      id,
      s: raw[i]
        ? (JSON.parse(raw[i]!) as { status: string; guilds: number; ping: number; updatedAt: number })
        : null,
    }));
  };

  new Gauge({
    name: 'nexora_bot_shard_up',
    help: '1, wenn der Shard verbunden ist und in den letzten 2 Minuten einen Heartbeat gemeldet hat',
    labelNames: ['shard'] as const,
    registers: [registry],
    async collect() {
      this.reset();
      for (const { id, s } of await readStatus())
        this.set(
          { shard: String(id) },
          s && s.status === 'ready' && Date.now() - s.updatedAt < 120_000 ? 1 : 0,
        );
    },
  });
  new Gauge({
    name: 'nexora_bot_guilds',
    help: 'Server pro Shard',
    labelNames: ['shard'] as const,
    registers: [registry],
    async collect() {
      this.reset();
      for (const { id, s } of await readStatus()) if (s) this.set({ shard: String(id) }, s.guilds);
    },
  });
  new Gauge({
    name: 'nexora_bot_gateway_ping_milliseconds',
    help: 'Gateway-Latenz pro Shard',
    labelNames: ['shard'] as const,
    registers: [registry],
    async collect() {
      this.reset();
      for (const { id, s } of await readStatus())
        if (s && s.ping >= 0) this.set({ shard: String(id) }, s.ping);
    },
  });

  const counter = (name: string, field: string, help: string) =>
    new Counter({
      name,
      help,
      labelNames: ['shard'] as const,
      registers: [registry],
      async collect() {
        this.reset();
        for (const id of shardIds()) {
          const v = Number((await redis.hget(shardMetricsKey(id), field)) ?? 0);
          if (v > 0) this.inc({ shard: String(id) }, v);
        }
      },
    });
  counter('nexora_bot_commands_total', 'Ausgeführte Slash-Commands', 'commands');
  counter(
    'nexora_bot_interaction_errors_total',
    'Unerwartete Fehler bei Interaktionen',
    'interaction_errors',
  );
  counter('nexora_bot_automod_actions_total', 'Automod-Aktionen', 'automod_actions');
  counter(
    'nexora_bot_temp_channels_created_total',
    'Erstellte temporäre Sprachkanäle',
    'temp_channels_created',
  );
  return registry;
}
