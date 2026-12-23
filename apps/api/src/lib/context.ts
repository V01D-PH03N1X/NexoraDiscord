import type { ApiEnv, Logger } from '@nexora/config';
import type { PrismaClient } from '@nexora/database';
import type { DiscordRest } from '@nexora/discord';
import type { Redis } from 'ioredis';
import type Stripe from 'stripe';
import type { DiscordOAuth } from './discord-oauth.js';
import type { Mailer } from './mailer.js';

export interface AppDeps {
  env: ApiEnv;
  prisma: PrismaClient;
  redis: Redis;
  /** Separate Verbindung für Pub/Sub-Abonnements (Live-Updates). */
  redisSub: Redis;
  /** Separate Verbindung für blockierende Befehle (BLPOP). */
  redisBlocking: Redis;
  discord: DiscordRest;
  oauth: DiscordOAuth;
  stripe: Stripe | null;
  /** null, solange kein E-Mail-Versand eingerichtet ist. */
  mailer: Mailer | null;
  logger: Logger;
}

export interface SessionData {
  userId: string;
  csrf: string;
  createdAt: number;
}

declare module 'fastify' {
  interface FastifyInstance {
    deps: AppDeps;
  }
  interface FastifyRequest {
    session: SessionData | null;
    sessionId: string | null;
  }
}
