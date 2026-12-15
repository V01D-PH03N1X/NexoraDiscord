import type { Logger, WorkerEnv } from '@nexora/config';
import type { PrismaClient } from '@nexora/database';
import type { DiscordRest } from '@nexora/discord';
import type { Redis } from 'ioredis';

export interface WorkerContext {
  env: WorkerEnv;
  logger: Logger;
  prisma: PrismaClient;
  redis: Redis;
  discord: DiscordRest;
}
