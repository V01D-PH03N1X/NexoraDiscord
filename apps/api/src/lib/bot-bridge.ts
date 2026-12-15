import {
  t,
  CHANNELS,
  botCommandResultKey,
  type BotCommandMessage,
  type BotCommandResult,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { ApiError } from './errors.js';

type WithoutRequestId<T> = T extends unknown ? Omit<T, 'requestId'> : never;

/**
 * Sendet einen Befehl an den Bot (über Redis Pub/Sub) und wartet auf das Ergebnis.
 * Der Shard, der die Guild verwaltet, bearbeitet den Befehl und schreibt das Ergebnis in eine Liste.
 */
export async function sendBotCommand(
  app: FastifyInstance,
  command: WithoutRequestId<BotCommandMessage>,
  timeoutSeconds = 15,
): Promise<BotCommandResult> {
  const requestId = randomUUID();
  const message = { ...command, requestId } as BotCommandMessage;
  const receivers = await app.deps.redis.publish(CHANNELS.botCommand, JSON.stringify(message));
  if (receivers === 0) throw new ApiError(503, 'BOT_OFFLINE', t('Der Bot ist derzeit nicht erreichbar'));
  const res = await app.deps.redisBlocking.blpop(botCommandResultKey(requestId), timeoutSeconds);
  if (!res) throw new ApiError(504, 'BOT_TIMEOUT', t('Der Bot hat nicht rechtzeitig geantwortet'));
  const result = JSON.parse(res[1]) as BotCommandResult;
  if (!result.ok) throw new ApiError(422, 'BOT_ERROR', result.error ?? t('Aktion im Discord fehlgeschlagen'));
  return result;
}
