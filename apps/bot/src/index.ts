import { botEnvSchema, createLogger, loadEnv } from '@nexora/config';
import { cacheKeys } from '@nexora/shared';
import { ShardingManager } from 'discord.js';
import { Redis } from 'ioredis';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createBotMetrics } from './lib/metrics.js';

/**
 * Prozess-Einstieg: startet Shards über den ShardingManager.
 *
 * Sharding über mehrere Hosts: SHARD_COUNT (gesamt, auf allen Hosts gleich) und pro Host
 * SHARD_LIST setzen, z. B. Host A "0-3", Host B "4-7". IDENTIFY wird hostübergreifend über Redis
 * gedrosselt, die API-Brücke erreicht jeden Shard über Redis Pub/Sub (siehe docs/DEPLOYMENT.md).
 */
const env = loadEnv(botEnvSchema);
const logger = createLogger('bot-manager', env.LOG_LEVEL);
const isTs = import.meta.url.endsWith('.ts');
const shardFile = fileURLToPath(new URL(isTs ? './shard.ts' : './shard.js', import.meta.url));

const manager = new ShardingManager(shardFile, {
  token: env.DISCORD_BOT_TOKEN,
  totalShards: env.SHARD_COUNT,
  shardList: env.SHARD_LIST ?? 'auto',
  respawn: true,
  execArgv: isTs ? ['--import', 'tsx'] : [],
});

manager.on('shardCreate', (shard) => {
  logger.info({ shard: shard.id }, 'Shard gestartet');
  shard.on('death', () => logger.error({ shard: shard.id }, 'Shard-Prozess beendet – wird neu gestartet'));
});

const redis = new Redis(env.REDIS_URL);
const ownShardIds = () => [...manager.shards.keys()];
const metrics = createBotMetrics(redis, ownShardIds);

/**
 * /health: OK, wenn alle Shards dieses Hosts in den letzten 2 Minuten einen Heartbeat gemeldet haben.
 * /metrics: Prometheus (nur intern erreichbar).
 */
createServer((req, res) => {
  void (async () => {
    if (req.url === '/metrics') {
      res.writeHead(200, { 'content-type': metrics.contentType });
      res.end(await metrics.metrics());
      return;
    }
    const ids = ownShardIds();
    const raw = ids.length
      ? await redis.hmget(cacheKeys.shardStatus, ...ids.map(String)).catch(() => [])
      : [];
    const shards = raw
      .filter((v): v is string => Boolean(v))
      .map((v) => JSON.parse(v) as { status: string; updatedAt: number });
    const healthy =
      ids.length > 0 &&
      shards.length >= ids.length &&
      shards.every((s) => s.status === 'ready' && Date.now() - s.updatedAt < 120_000);
    res.writeHead(healthy ? 200 : 503, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({ healthy, shards: ids, reported: shards.length, totalShards: manager.totalShards }),
    );
  })().catch(() => {
    res.writeHead(500).end();
  });
}).listen(env.BOT_HEALTH_PORT);

// Nur den Status der eigenen Shards zurücksetzen – andere Hosts melden ihre eigenen.
if (env.SHARD_LIST) await redis.hdel(cacheKeys.shardStatus, ...env.SHARD_LIST.map(String));
else await redis.del(cacheKeys.shardStatus);
await manager.spawn({ timeout: 120_000 });
logger.info(
  { shards: ownShardIds(), totalShards: manager.totalShards },
  'Alle Shards dieses Hosts gestartet',
);

const stop = async () => {
  logger.info('Beende alle Shards …');
  for (const shard of manager.shards.values()) shard.kill();
  await redis.quit();
  process.exit(0);
};
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
