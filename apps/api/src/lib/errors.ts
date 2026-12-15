import { t, EntitlementError } from '@nexora/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError, type ZodType, type infer as ZodInfer } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = t('Ressource')) =>
  new ApiError(404, 'NOT_FOUND', t('{what} nicht gefunden', { what }));
export const forbidden = (msg = t('Keine Berechtigung')) => new ApiError(403, 'FORBIDDEN', msg);
export const unauthorized = () => new ApiError(401, 'UNAUTHORIZED', t('Nicht angemeldet'));
export const badRequest = (msg: string, details?: unknown) => new ApiError(400, 'BAD_REQUEST', msg, details);

/** Validiert Eingaben mit Zod und wirft eine einheitliche 400-Antwort. */
export function parse<T extends ZodType>(schema: T, data: unknown): ZodInfer<T> {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      t('Ungültige Eingabe'),
      // Meldungen aus den gemeinsamen Schemas sind deutsche Katalogschlüssel
      result.error.issues.map((i) => ({ ...i, message: t(i.message) })),
    );
  return result.data;
}

export function errorHandler(err: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof ApiError) {
    return reply.status(err.statusCode).send({ error: err.code, message: err.message, details: err.details });
  }
  if (err instanceof EntitlementError) {
    return reply.status(402).send({
      error: err.code,
      message: err.message,
      details: { feature: err.feature, limit: err.limit, requiredTier: err.requiredTier },
    });
  }
  if (err instanceof ZodError) {
    return reply
      .status(400)
      .send({ error: 'VALIDATION_ERROR', message: t('Ungültige Eingabe'), details: err.issues });
  }
  // Prisma: Eindeutigkeitsverletzung -> 409
  if ((err as { code?: string }).code === 'P2002') {
    return reply
      .status(409)
      .send({ error: 'CONFLICT', message: t('Ein Eintrag mit diesem Namen existiert bereits') });
  }
  if ((err as { code?: string }).code === 'P2025') {
    return reply.status(404).send({ error: 'NOT_FOUND', message: t('Eintrag nicht gefunden') });
  }
  const statusCode = (err as FastifyError).statusCode;
  if (statusCode && statusCode < 500) {
    return reply
      .status(statusCode)
      .send({ error: (err as FastifyError).code ?? 'ERROR', message: err.message });
  }
  req.log.error({ err }, 'Unbehandelter Fehler');
  return reply.status(500).send({ error: 'INTERNAL', message: t('Interner Serverfehler') });
}
