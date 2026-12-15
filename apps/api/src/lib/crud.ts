/* eslint-disable @typescript-eslint/no-explicit-any */
import { assertWithinLimit, t, type EntitlementContext, type FeatureKey } from '@nexora/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodType } from 'zod';
import { audit } from './audit.js';
import { notFound, parse } from './errors.js';
import { getEntitlements, publishConfigChange } from './guild-cache.js';

/** Strukturelle Teilmenge eines Prisma-Delegates. */
export interface CrudDelegate<Row> {
  findMany(args: any): Promise<Row[]>;
  findFirst(args: any): Promise<Row | null>;
  count(args: any): Promise<number>;
  create(args: any): Promise<Row>;
  update(args: any): Promise<Row>;
  delete(args: any): Promise<Row>;
}

export interface CrudOptions<Input, Row extends { id: string }> {
  path: string;
  scope: string;
  label: string;
  delegate: (app: FastifyInstance) => CrudDelegate<Row>;
  schema: ZodType<Input>;
  /** Mengenlimit für Erstellung. */
  feature?: FeatureKey;
  orderBy?: Record<string, 'asc' | 'desc'>;
  toData: (input: Input, ctx: { guildId: string; actorId: string }) => Record<string, unknown>;
  toDto?: (row: Row) => unknown;
  /** Zusätzliche Prüfungen (Kanäle/Rollen gehören zum Server, weitere Limits …). */
  validate?: (app: FastifyInstance, guildId: string, input: Input, ent: EntitlementContext) => Promise<void>;
  afterChange?: (
    app: FastifyInstance,
    guildId: string,
    row: Row,
    op: 'create' | 'update' | 'delete',
  ) => Promise<void>;
}

const actor = (req: FastifyRequest) => req.session!.userId;
const gid = (req: FastifyRequest) => (req.params as { guildId: string }).guildId;

/**
 * Registriert GET/POST/PUT/DELETE-Endpunkte für eine serverbezogene Sammlung.
 * Alle Abfragen sind auf `guildId` beschränkt, sodass kein Zugriff auf fremde Server möglich ist.
 */
export function registerCrud<Input, Row extends { id: string }>(
  app: FastifyInstance,
  o: CrudOptions<Input, Row>,
): void {
  const dto = (row: Row) => (o.toDto ? o.toDto(row) : row);

  app.get(o.path, async (req) => {
    const rows = await o
      .delegate(app)
      .findMany({ where: { guildId: gid(req) }, orderBy: o.orderBy ?? { createdAt: 'asc' } });
    return rows.map(dto);
  });

  app.get(`${o.path}/:id`, async (req) => {
    const { id } = req.params as { id: string };
    const row = await o.delegate(app).findFirst({ where: { id, guildId: gid(req) } });
    if (!row) throw notFound(t(o.label));
    return dto(row);
  });

  app.post(o.path, async (req, reply) => {
    const guildId = gid(req);
    const input = parse(o.schema, req.body);
    const ent = await getEntitlements(app, guildId);
    if (o.feature) assertWithinLimit(ent, o.feature, await o.delegate(app).count({ where: { guildId } }));
    await o.validate?.(app, guildId, input, ent);
    const row = await o
      .delegate(app)
      .create({ data: { guildId, ...o.toData(input, { guildId, actorId: actor(req) }) } });
    await publishConfigChange(app, guildId, o.scope, actor(req));
    await audit(app, { guildId, actorId: actor(req), action: `${o.scope}.create`, target: row.id });
    await o.afterChange?.(app, guildId, row, 'create');
    return reply.status(201).send(dto(row));
  });

  app.put(`${o.path}/:id`, async (req) => {
    const guildId = gid(req);
    const { id } = req.params as { id: string };
    const existing = await o.delegate(app).findFirst({ where: { id, guildId } });
    if (!existing) throw notFound(t(o.label));
    const input = parse(o.schema, req.body);
    const ent = await getEntitlements(app, guildId);
    await o.validate?.(app, guildId, input, ent);
    const row = await o
      .delegate(app)
      .update({ where: { id }, data: o.toData(input, { guildId, actorId: actor(req) }) });
    await publishConfigChange(app, guildId, o.scope, actor(req));
    await audit(app, { guildId, actorId: actor(req), action: `${o.scope}.update`, target: id });
    await o.afterChange?.(app, guildId, row, 'update');
    return dto(row);
  });

  app.delete(`${o.path}/:id`, async (req, reply) => {
    const guildId = gid(req);
    const { id } = req.params as { id: string };
    const existing = await o.delegate(app).findFirst({ where: { id, guildId } });
    if (!existing) throw notFound(t(o.label));
    await o.delegate(app).delete({ where: { id } });
    await publishConfigChange(app, guildId, o.scope, actor(req));
    await audit(app, { guildId, actorId: actor(req), action: `${o.scope}.delete`, target: id });
    await o.afterChange?.(app, guildId, existing, 'delete');
    return reply.status(204).send();
  });
}
