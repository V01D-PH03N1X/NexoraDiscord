import { botEnvSchema, createLogger, loadEnv } from '@nexora/config';
import { ShardingManager } from 'discord.js';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Redis } from 'ioredis';
import { cacheKeys } from '@nexora/shared';

/**
 * Prozess-Einstieg: startet Shards über den ShardingManager. Bei vielen Servern kann
 * SHARD_COUNT erhöht bzw. auf mehrere Hosts verteilt werden (siehe docs/DEPLOYMENT.md).
 */
const env = loadEnv(botEnvSchema);
const logger = createLogger('bot-manager', env.LOG_LEVEL);
const isTs = import.meta.url.endsWith('.ts');
const shardFile = fileURLToPath(new URL(isTs ? './shard.ts' : './shard.js', import.meta.url));

const manager = new ShardingManager(shardFile, {
  token: env.DISCORD_BOT_TOKEN,
  totalShards: env.SHARD_COUNT,
  respawn: true,
  execArgv: isTs ? ['--import', 'tsx'] : [],
});

manager.on('shardCreate', (shard) => {
  logger.info({ shard: shard.id }, 'Shard gestartet');
  shard.on('death', () => logger.error({ shard: shard.id }, 'Shard-Prozess beendet – wird neu gestartet'));
});

const redis = new Redis(env.REDIS_URL);
/** Health-Check: OK, wenn alle Shards in den letzten 2 Minuten einen Heartbeat gemeldet haben. */
createServer(async (_req, res) => {
  const raw = await redis.hgetall(cacheKeys.shardStatus).catch(() => ({}));
  const shards = Object.values(raw).map((v) => JSON.parse(v) as { status: string; updatedAt: number });
  const healthy = manager.shards.size > 0 && shards.length >= manager.shards.size && shards.every((s) => s.status === 'ready' && Date.now() - s.updatedAt < 120_000);
  res.writeHead(healthy ? 200 : 503, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ healthy, shards: manager.shards.size, reported: shards.length }));
}).listen(env.BOT_HEALTH_PORT);

await redis.del(cacheKeys.shardStatus);
await manager.spawn({ timeout: 60_000 });

const stop = async () => {
  logger.info('Beende alle Shards …');
  for (const shard of manager.shards.values()) shard.kill();
  await redis.quit();
  process.exit(0);
};
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
