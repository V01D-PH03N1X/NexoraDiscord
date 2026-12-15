import { botEnvSchema, createLogger, loadEnv } from '@nexora/config';
import { disconnectPrisma, getPrisma } from '@nexora/database';
import { QUEUES, cacheKeys } from '@nexora/shared';
import { Queue } from 'bullmq';
import { Client, GatewayIntentBits, Options, Partials } from 'discord.js';
import { Redis } from 'ioredis';
import './lib/i18n.js';
import { registerEvents } from './events/index.js';
import type { BotContext } from './lib/context.js';
import { SettingsCache } from './lib/settings-cache.js';
import { StatsBuffer } from './lib/stats.js';
import { startBridge } from './modules/bridge.js';
import { RedisIdentifyThrottler } from './lib/identify-throttler.js';

const env = loadEnv(botEnvSchema);
const logger = createLogger('bot', env.LOG_LEVEL);
const prisma = getPrisma(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3 });
const sub = new Redis(env.REDIS_URL);
const queueConn = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });

/**
 * Gateway-Intents: GuildMembers und MessageContent sind privilegiert und müssen im
 * Discord Developer Portal aktiviert werden (Automod, Welcome, Logging, Custom Commands).
 */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildInvites,
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.User, Partials.GuildMember, Partials.Channel],
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 200,
    PresenceManager: 0,
  }),
  sweepers: { ...Options.DefaultSweeperSettings, messages: { interval: 600, lifetime: 3600 } },
  allowedMentions: { parse: ['users'], repliedUser: false },
  // IDENTIFY hostübergreifend drosseln (wichtig bei Sharding über mehrere Hosts)
  ws: {
    async buildIdentifyThrottler(manager) {
      const info = await manager.fetchGatewayInformation();
      return new RedisIdentifyThrottler(redis, info.session_start_limit.max_concurrency);
    },
  },
});

const settings = new SettingsCache(prisma);
const stats = new StatsBuffer(prisma, (err) => logger.warn({ err }, 'Statistik-Flush fehlgeschlagen'));
const ctx: BotContext = {
  client,
  env,
  logger,
  prisma,
  redis,
  settings,
  stats,
  queues: {
    punishments: new Queue(QUEUES.punishments, { connection: queueConn }),
    autoroles: new Queue(QUEUES.autoroles, { connection: queueConn }),
  },
};

registerEvents(ctx, client);
startBridge(ctx, sub);
stats.start();

/** Shard-Status für Dashboard und Admin-Bereich (Heartbeat alle 30 s). */
async function reportStatus(status: string): Promise<void> {
  const ids = client.shard?.ids ?? [0];
  for (const id of ids) {
    await redis.hset(
      cacheKeys.shardStatus,
      String(id),
      JSON.stringify({
        status,
        guilds: client.guilds.cache.size,
        ping: client.ws.ping,
        updatedAt: Date.now(),
        pid: process.pid,
      }),
    );
  }
}
const heartbeat = setInterval(
  () => void reportStatus(client.isReady() ? 'ready' : 'connecting').catch(() => undefined),
  30_000,
);
client.on('shardReady', () => void reportStatus('ready'));
client.on('shardDisconnect', () => void reportStatus('disconnected'));
client.on('shardReconnecting', () => void reportStatus('reconnecting'));
client.on('error', (err) => logger.error({ err }, 'Client-Fehler'));
client.rest.on('rateLimited', (info) =>
  logger.warn({ route: info.route, retryAfter: info.retryAfter, global: info.global }, 'Discord-Rate-Limit'),
);

/** Tägliche Mitgliederzahl für Statistiken mitschreiben. */
setInterval(() => {
  const counts = new Map(client.guilds.cache.map((g) => [g.id, g.memberCount]));
  for (const id of counts.keys()) stats.inc(id, 'messages', 0);
  void stats.flush(counts);
}, 15 * 60_000);

await client.login(env.DISCORD_BOT_TOKEN);

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Shard fährt herunter …');
  clearInterval(heartbeat);
  await reportStatus('stopped').catch(() => undefined);
  await stats.stop();
  await client.destroy();
  await Promise.all([ctx.queues.punishments.close(), ctx.queues.autoroles.close()]);
  await Promise.all([redis.quit(), sub.quit(), queueConn.quit()]);
  await disconnectPrisma();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
