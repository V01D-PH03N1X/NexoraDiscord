import './i18n.js';
import { createLogger, loadEnv, workerEnvSchema } from '@nexora/config';
import { disconnectPrisma, getPrisma } from '@nexora/database';
import { DiscordRest } from '@nexora/discord';
import { QUEUES, type DelayedAutoroleJob, type PunishmentJob } from '@nexora/shared';
import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { createServer } from 'node:http';
import { processAutoPurge } from './jobs/auto-purge.js';
import { processBirthdays } from './jobs/birthdays.js';
import { createWorkerMetrics } from './metrics.js';
import type { WorkerContext } from './context.js';
import { pollFeeds } from './feeds/poller.js';
import { processDelayedAutorole, processPunishment } from './jobs/punishments.js';
import {
  processExpirations,
  processReminders,
  processRetention,
  processScheduled,
} from './jobs/scheduler.js';

/**
 * Hintergrundprozess für wiederkehrende und verzögerte Aufgaben. Mehrere Instanzen sind möglich:
 * BullMQ stellt sicher, dass jeder Job (auch geplante Ticks) nur von einem Worker verarbeitet wird.
 */
const env = loadEnv(workerEnvSchema);
const logger = createLogger('worker', env.LOG_LEVEL);
const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const redis = new Redis(env.REDIS_URL);
const ctx: WorkerContext = {
  env,
  logger,
  prisma: getPrisma(env.DATABASE_URL),
  redis,
  discord: new DiscordRest(env.DISCORD_BOT_TOKEN),
};

async function recordError(job: Job | undefined, err: Error): Promise<void> {
  logger.error({ err, job: job?.name, queue: job?.queueName }, 'Job fehlgeschlagen');
  await ctx.prisma.errorLog
    .create({
      data: {
        service: 'worker',
        message: err.message.slice(0, 1000),
        stack: err.stack?.slice(0, 4000),
        context: { job: job?.name, queue: job?.queueName, attempts: job?.attemptsMade },
      },
    })
    .catch(() => undefined);
}

const maintenanceQueue = new Queue(QUEUES.maintenance, { connection });
const feedsQueue = new Queue(QUEUES.feeds, { connection });
// Eigene Warteschlange: lange Löschläufe dürfen Erinnerungen und Strafen nicht aufhalten
const autoPurgeQueue = new Queue(QUEUES.autoPurge, { connection });

// Wiederkehrende Ticks (idempotent registriert)
await maintenanceQueue.upsertJobScheduler(
  'tick-30s',
  { every: 30_000 },
  { name: 'tick', opts: { removeOnComplete: 100, removeOnFail: 100 } },
);
await maintenanceQueue.upsertJobScheduler(
  'birthdays-5m',
  { every: 5 * 60_000 },
  { name: 'birthdays', opts: { removeOnComplete: 20, removeOnFail: 50 } },
);
await maintenanceQueue.upsertJobScheduler(
  'retention-daily',
  { pattern: '17 3 * * *', tz: 'UTC' },
  { name: 'retention', opts: { removeOnComplete: 10, removeOnFail: 50 } },
);
await autoPurgeQueue.upsertJobScheduler(
  'auto-purge-1m',
  { every: 60_000 },
  { name: 'purge', opts: { removeOnComplete: 20, removeOnFail: 50 } },
);
await feedsQueue.upsertJobScheduler(
  'feeds-poll',
  { every: env.FEED_POLL_INTERVAL_SECONDS * 1000 },
  { name: 'poll', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);

const workers = [
  new Worker<PunishmentJob>(QUEUES.punishments, (job) => processPunishment(ctx, job.data), {
    connection,
    concurrency: 5,
  }),
  new Worker<DelayedAutoroleJob>(QUEUES.autoroles, (job) => processDelayedAutorole(ctx, job.data), {
    connection,
    concurrency: 10,
  }),
  new Worker(
    QUEUES.maintenance,
    async (job) => {
      if (job.name === 'retention') return processRetention(ctx);
      if (job.name === 'birthdays') return { birthdays: await processBirthdays(ctx) };
      const [reminders, scheduled] = await Promise.all([processReminders(ctx), processScheduled(ctx)]);
      await processExpirations(ctx);
      return { reminders, scheduled };
    },
    { connection, concurrency: 1 },
  ),
  new Worker(QUEUES.autoPurge, async () => ({ deleted: await processAutoPurge(ctx) }), {
    connection,
    concurrency: 1,
    lockDuration: 5 * 60_000,
  }),
  new Worker(QUEUES.feeds, () => pollFeeds(ctx), { connection, concurrency: 1, lockDuration: 5 * 60_000 }),
];
for (const w of workers) {
  w.on('failed', (job, err) => void recordError(job, err));
  w.on('error', (err) => logger.error({ err }, 'Worker-Fehler'));
}

// Zusätzliche Queue-Handles nur für die Metriken (Warteschlangenlängen)
const metricQueues = [
  maintenanceQueue,
  feedsQueue,
  autoPurgeQueue,
  new Queue(QUEUES.punishments, { connection }),
  new Queue(QUEUES.autoroles, { connection }),
];
const metrics = createWorkerMetrics(workers, metricQueues);

/** /health für Docker, /metrics für Prometheus (nur intern erreichbar). */
createServer(async (req, res) => {
  if (req.url === '/metrics') {
    res.writeHead(200, { 'content-type': metrics.contentType });
    res.end(await metrics.metrics().catch(() => ''));
    return;
  }
  const ok = workers.every((w) => w.isRunning()) && (await redis.ping().catch(() => null)) === 'PONG';
  res.writeHead(ok ? 200 : 503, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ healthy: ok, workers: workers.length }));
}).listen(env.WORKER_HEALTH_PORT);

logger.info({ queues: Object.values(QUEUES) }, 'Worker gestartet');

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Worker fährt herunter (laufende Jobs werden beendet) …');
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all(metricQueues.map((q) => q.close()));
  await Promise.all([connection.quit(), redis.quit()]);
  await disconnectPrisma();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
