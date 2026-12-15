import { apiEnvSchema, createLogger, loadEnv } from '@nexora/config';
import { disconnectPrisma, getPrisma } from '@nexora/database';
import { DiscordRest } from '@nexora/discord';
import { Redis } from 'ioredis';
import Stripe from 'stripe';
import { buildApp } from './app.js';
import { DiscordOAuth } from './lib/discord-oauth.js';

const env = loadEnv(apiEnvSchema);
const logger = createLogger('api', env.LOG_LEVEL);

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3 });
const redisSub = new Redis(env.REDIS_URL);
const redisBlocking = new Redis(env.REDIS_URL);

const app = await buildApp({
  env,
  logger,
  prisma: getPrisma(env.DATABASE_URL),
  redis,
  redisSub,
  redisBlocking,
  discord: new DiscordRest(env.DISCORD_BOT_TOKEN),
  oauth: new DiscordOAuth(env.DISCORD_CLIENT_ID, env.DISCORD_CLIENT_SECRET, `${env.PUBLIC_API_URL.replace(/\/$/, '')}/auth/callback`),
  stripe: env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null,
});

await app.listen({ port: env.API_PORT, host: env.API_HOST });

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Fahre API herunter …');
  const timer = setTimeout(() => process.exit(1), 15_000);
  try {
    await app.close();
    await Promise.all([redis.quit(), redisSub.quit(), redisBlocking.quit()]);
    await disconnectPrisma();
  } finally {
    clearTimeout(timer);
    process.exit(0);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
