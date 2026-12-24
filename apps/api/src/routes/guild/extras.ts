import { t, FUN_COMMANDS, assertFeature, snowflake, type Paginated } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { sendBotCommand } from '../../lib/bot-bridge.js';
import { assertGuildChannels } from '../../lib/discord-data.js';
import { badRequest, parse } from '../../lib/errors.js';
import { getEntitlements, publishConfigChange } from '../../lib/guild-cache.js';

/** Eingebaute Slash-Commands, deren Rechte pro Server angepasst werden können. */
export const BUILTIN_COMMANDS = [
  'ban',
  'tempban',
  'unban',
  'softban',
  'kick',
  'timeout',
  'untimeout',
  'warn',
  'unwarn',
  'clearwarnings',
  'warnings',
  'case',
  'reason',
  'note',
  'purge',
  'slowmode',
  'lock',
  'unlock',
  'nick',
  'tag',
  'suggest',
  'suggestion',
  'ticket',
  'remind',
  'rank',
  'leaderboard',
  'userinfo',
  'serverinfo',
  'avatar',
  'banner',
  ...FUN_COMMANDS,
  'reactionrole',
  'embed',
  'voice',
  'birthday',
  'giveaway',
  'counting',
  'quiz',
  'lfg',
  'qotd',
] as const;

const dataUrl = z
  .string()
  .max(2_800_000, 'Bild zu groß (max. 2 MB)')
  .regex(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/, 'Ungültiges Bildformat')
  .nullable()
  .default(null);

export async function guildExtraRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /* ---------------------------------------------------------------- Command Permissions */
  app.get('/command-permissions', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const rows = await prisma.commandPermission.findMany({ where: { guildId } });
    const map = new Map(rows.map((r) => [r.command, r]));
    return BUILTIN_COMMANDS.map(
      (command) =>
        map.get(command) ?? {
          guildId,
          command,
          enabled: true,
          allowedRoleIds: [],
          deniedRoleIds: [],
          allowedChannelIds: [],
          deniedChannelIds: [],
        },
    );
  });

  app.put('/command-permissions/:command', async (req) => {
    const { guildId, command } = req.params as { guildId: string; command: string };
    if (!(BUILTIN_COMMANDS as readonly string[]).includes(command)) throw badRequest(t('Unbekannter Befehl'));
    const list = z.array(snowflake).max(100).default([]);
    const body = parse(
      z.object({
        enabled: z.boolean(),
        allowedRoleIds: list,
        deniedRoleIds: list,
        allowedChannelIds: list,
        deniedChannelIds: list,
      }),
      req.body,
    );
    await assertGuildChannels(app, guildId, [...body.allowedChannelIds, ...body.deniedChannelIds]);
    const row = await prisma.commandPermission.upsert({
      where: { guildId_command: { guildId, command } },
      create: { guildId, command, ...body },
      update: body,
    });
    await publishConfigChange(app, guildId, 'commandPermissions', req.session!.userId);
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'commandPermissions.update',
      target: command,
    });
    return row;
  });

  /* ---------------------------------------------------------------- Bot-Branding (Premium Plus) */
  app.get('/branding', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return (
      (await prisma.botBranding.findUnique({ where: { guildId } })) ?? {
        guildId,
        nickname: null,
        bio: null,
        avatar: null,
        banner: null,
        appliedAt: null,
      }
    );
  });

  app.put('/branding', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const ent = await getEntitlements(app, guildId);
    assertFeature(ent, 'branding.customBot');
    const body = parse(
      z.object({
        nickname: z.string().max(32).nullable().default(null),
        bio: z.string().max(190).nullable().default(null),
        avatar: dataUrl,
        banner: dataUrl,
      }),
      req.body,
    );
    await prisma.botBranding.upsert({ where: { guildId }, create: { guildId, ...body }, update: body });
    await sendBotCommand(app, { type: 'branding.apply', guildId }, 30);
    await audit(app, { guildId, actorId: req.session!.userId, action: 'branding.update' });
    return prisma.botBranding.findUniqueOrThrow({ where: { guildId } });
  });

  /* ---------------------------------------------------------------- Audit-Log des Servers */
  app.get('/audit', async (req): Promise<Paginated<unknown>> => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(50),
      }),
      req.query,
    );
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: { guildId },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.auditLog.count({ where: { guildId } }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });
}
