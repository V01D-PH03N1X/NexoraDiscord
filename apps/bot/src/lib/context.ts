import type { BotEnv, Logger } from '@nexora/config';
import type { PrismaClient } from '@nexora/database';
import type { Queue } from 'bullmq';
import type { Client } from 'discord.js';
import type { Redis } from 'ioredis';
import type { SettingsCache } from './settings-cache.js';
import type { StatsBuffer } from './stats.js';

export interface BotContext {
  client: Client;
  env: BotEnv;
  logger: Logger;
  prisma: PrismaClient;
  redis: Redis;
  settings: SettingsCache;
  stats: StatsBuffer;
  queues: {
    punishments: Queue;
    autoroles: Queue;
  };
}
