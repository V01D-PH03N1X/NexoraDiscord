import {
  t,
  assertWithinLimit,
  automodRuleInputSchema,
  customCommandInputSchema,
  embedTemplateInputSchema,
  feedInputSchema,
  isRegexSafe,
  messageTemplateSchema,
  nextCronRun,
  reactionRoleInputSchema,
  scheduledMessageInputSchema,
  stickyInputSchema,
  triggerInputSchema,
  validateCron,
  type AutomodRuleInput,
  type CustomCommandInput,
  type ReactionRoleInput,
} from '@nexora/shared';
import type { ReactionRole } from '@nexora/database';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { sendBotCommand } from '../../lib/bot-bridge.js';
import { registerCrud, type CrudOptions } from '../../lib/crud.js';
import {
  assertAssignableRoles,
  assertGuildChannelOrThread,
  assertGuildChannels,
} from '../../lib/discord-data.js';
import { ApiError, badRequest, notFound, parse } from '../../lib/errors.js';
import { getEntitlements, publishConfigChange } from '../../lib/guild-cache.js';

/** Fügt gespeicherte JSON-Daten mit Metadaten zusammen. */
const withData = <T extends { data: unknown }>(row: T) => {
  const { data, ...rest } = row;
  return { ...rest, ...(data as object) };
};

export async function guildResourceRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /* ---------------------------------------------------------------- Automod */
  registerCrud<AutomodRuleInput, Awaited<ReturnType<typeof prisma.automodRule.create>>>(app, {
    path: '/automod/rules',
    scope: 'automod',
    label: t('Automod-Regel'),
    delegate: () => prisma.automodRule,
    schema: automodRuleInputSchema,
    feature: 'automod.rules',
    orderBy: { priority: 'asc' },
    toData: (input) => ({
      name: input.name,
      type: input.conditions.type,
      enabled: input.enabled,
      data: input,
    }),
    toDto: withData,
    validate: async (app2, guildId, input, ent) => {
      if (input.conditions.type === 'regex') {
        if (input.conditions.patterns.some((p) => !isRegexSafe(p)))
          throw badRequest(t('Regex ist ungültig oder potenziell zu aufwendig (verschachtelte Quantoren)'));
        const regexRules = await prisma.automodRule.count({ where: { guildId, type: 'regex' } });
        assertWithinLimit(ent, 'automod.regexRules', regexRules);
      }
      await assertGuildChannels(app2, guildId, [
        ...input.exemptChannelIds,
        ...input.onlyChannelIds,
        ...input.actions.map((a) => a.channelId),
      ]);
      const roleActions = input.actions.filter((a) => a.type === 'addRole');
      if (roleActions.some((a) => !a.roleId))
        throw badRequest(t('Aktion „Rolle hinzufügen“ benötigt eine Rolle'));
      await assertAssignableRoles(
        app2,
        guildId,
        roleActions.map((a) => a.roleId!),
      );
      if (input.actions.some((a) => (a.type === 'timeout' || a.type === 'tempban') && !a.durationSeconds))
        throw badRequest(t('Timeout/Tempban benötigt eine Dauer'));
    },
  });

  /** Reihenfolge (Priorität) der Automod-Regeln setzen. */
  app.put('/automod/rules-order', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const ids = (req.body as { ids?: unknown })?.ids;
    if (!Array.isArray(ids) || ids.some((i) => typeof i !== 'string')) throw badRequest('ids erwartet');
    await prisma.$transaction(
      (ids as string[]).map((id, priority) =>
        prisma.automodRule.updateMany({ where: { id, guildId }, data: { priority } }),
      ),
    );
    return { ok: true };
  });

  /* ---------------------------------------------------------------- Reaction Roles */
  const reactionRoles: CrudOptions<ReactionRoleInput, ReactionRole> = {
    path: '/reaction-roles',
    scope: 'reactionRoles',
    label: 'Reaction-Role-Nachricht',
    delegate: () => prisma.reactionRole,
    schema: reactionRoleInputSchema,
    feature: 'reactionRoles.messages',
    toData: (i) => ({
      name: i.name,
      channelId: i.channelId,
      type: i.type,
      mode: i.mode,
      message: i.message,
      options: i.options,
      tempDurationSeconds: i.tempDurationSeconds,
      maxSelect: i.maxSelect,
      requiredRoleIds: i.requiredRoleIds,
      blacklistedRoleIds: i.blacklistedRoleIds,
    }),
    validate: async (app2, guildId, input, ent) => {
      assertWithinLimit(ent, 'reactionRoles.rolesPerMessage', 0, input.options.length);
      if (input.type === 'reaction' && input.options.length > 20)
        throw badRequest(t('Discord erlaubt maximal 20 Reaktionen pro Nachricht'));
      await assertGuildChannelOrThread(app2, guildId, input.channelId);
      await assertAssignableRoles(
        app2,
        guildId,
        input.options.map((o) => o.roleId),
      );
    },
    afterChange: async (app2, guildId, row, op) => {
      if (op === 'delete' && row.messageId) {
        await sendBotCommand(app2, {
          type: 'reactionRole.delete',
          guildId,
          channelId: row.channelId,
          messageId: row.messageId,
        }).catch((err) => app2.log.warn({ err }, 'Reaction-Role-Nachricht konnte nicht gelöscht werden'));
      }
    },
  };
  registerCrud(app, reactionRoles);

  /**
   * Vorhandene Reaktions-Nachricht (auch eines anderen Bots) übernehmen: gleiche Prüfungen wie beim
   * Anlegen, die Nachricht und die Reaktionen der Mitglieder bleiben unverändert.
   */
  app.post('/reaction-roles/adopt', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    const actorId = req.session!.userId;
    const { messageId, ...body } = parse(
      z.looseObject({ messageId: z.string().regex(/^\d{17,20}$/) }),
      req.body,
    );
    const input = parse(reactionRoleInputSchema, { ...body, type: 'reaction' });
    const ent = await getEntitlements(app, guildId);
    assertWithinLimit(ent, 'reactionRoles.messages', await prisma.reactionRole.count({ where: { guildId } }));
    await reactionRoles.validate!(app, guildId, input, ent);
    // Der Kanal gehört zum Server (geprüft in validate); die Nachricht muss in genau diesem Kanal liegen
    const message = await app.deps.discord.getMessage(input.channelId, messageId).catch(() => null);
    if (!message) throw notFound(t('Nachricht'));
    if (await prisma.reactionRole.findFirst({ where: { messageId } }))
      throw new ApiError(409, 'CONFLICT', t('Diese Nachricht ist bereits mit Yukora verknüpft'));
    const row = await prisma.reactionRole.create({
      data: { guildId, messageId, ...reactionRoles.toData(input, { guildId, actorId }) } as never,
    });
    await publishConfigChange(app, guildId, 'reactionRoles', actorId);
    await audit(app, { guildId, actorId, action: 'reactionRoles.adopt', target: row.id });
    // Eigene Reaktionen ergänzen, damit die Emojis auch ohne den alten Bot stehen bleiben
    await sendBotCommand(app, { type: 'reactionRole.publish', guildId, reactionRoleId: row.id }).catch(
      (err) => app.log.warn({ err }, 'Übernommene Reaction Role konnte nicht synchronisiert werden'),
    );
    return reply.status(201).send(row);
  });

  /** Nachricht im Discord erstellen oder aktualisieren (Synchronisierung Dashboard → Discord). */
  app.post('/reaction-roles/:id/publish', async (req) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const rr = await prisma.reactionRole.findFirst({ where: { id, guildId } });
    if (!rr) throw notFound(t('Reaction-Role-Nachricht'));
    const result = await sendBotCommand(app, { type: 'reactionRole.publish', guildId, reactionRoleId: id });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'reactionRoles.publish', target: id });
    return result.data ?? { ok: true };
  });

  /* ---------------------------------------------------------------- Custom Commands & Tags */
  registerCrud<CustomCommandInput, Awaited<ReturnType<typeof prisma.customCommand.create>>>(app, {
    path: '/custom-commands',
    scope: 'customCommands',
    label: t('Befehl'),
    delegate: () => prisma.customCommand,
    schema: customCommandInputSchema,
    feature: 'customCommands.count',
    orderBy: { name: 'asc' },
    toData: (i, ctx) => ({ name: i.name, kind: i.kind, aliases: i.aliases, data: i, createdBy: ctx.actorId }),
    toDto: withData,
    validate: async (app2, guildId, input) => {
      await assertGuildChannels(app2, guildId, [...input.allowedChannelIds, ...input.deniedChannelIds]);
      const clash = await prisma.customCommand.findFirst({
        where: {
          guildId,
          name: { not: input.name },
          OR: [{ name: { in: input.aliases } }, { aliases: { hasSome: [input.name, ...input.aliases] } }],
        },
      });
      if (clash)
        throw new ApiError(
          409,
          'CONFLICT',
          t('Name oder Alias kollidiert mit „{name}“', { name: clash.name }),
        );
    },
    afterChange: async (app2, guildId) => {
      await sendBotCommand(app2, { type: 'commands.sync', guildId }).catch(() => undefined);
    },
  });

  /* ---------------------------------------------------------------- Trigger */
  registerCrud(app, {
    path: '/triggers',
    scope: 'triggers',
    label: t('Trigger'),
    delegate: () => prisma.trigger,
    schema: triggerInputSchema,
    feature: 'triggers.count',
    orderBy: { priority: 'desc' },
    toData: (i) => ({ name: i.name, event: i.event, priority: i.priority, enabled: i.enabled, data: i }),
    toDto: withData,
    validate: async (app2, guildId, input, ent) => {
      assertWithinLimit(ent, 'triggers.actionsPerTrigger', 0, input.actions.length);
      if (input.matchType === 'regex' && !isRegexSafe(input.pattern))
        throw badRequest(t('Regex ist potenziell zu aufwendig'));
      const roles = input.actions.flatMap((a) =>
        a.type === 'addRole' || a.type === 'removeRole' ? [a.roleId] : [],
      );
      await assertAssignableRoles(app2, guildId, roles);
      await assertGuildChannels(
        app2,
        guildId,
        input.actions.flatMap((a) => (a.type === 'sendMessage' ? [a.channelId] : [])),
      );
    },
  });

  /* ---------------------------------------------------------------- Sticky Messages */
  registerCrud(app, {
    path: '/sticky',
    scope: 'sticky',
    label: t('Sticky Message'),
    delegate: () => prisma.stickyMessage,
    schema: stickyInputSchema,
    feature: 'sticky.count',
    toData: (i) => ({
      channelId: i.channelId,
      message: i.message,
      enabled: i.enabled,
      repostAfterMessages: i.repostAfterMessages,
    }),
    validate: async (app2, guildId, input) => assertGuildChannels(app2, guildId, [input.channelId]),
    afterChange: async (app2, guildId, row, op) => {
      if (op !== 'delete')
        await sendBotCommand(app2, { type: 'sticky.refresh', guildId, stickyId: row.id }).catch(
          () => undefined,
        );
    },
  });

  /* ---------------------------------------------------------------- Feeds */
  registerCrud(app, {
    path: '/feeds',
    scope: 'feeds',
    label: t('Feed'),
    delegate: () => prisma.feed,
    schema: feedInputSchema,
    feature: 'feeds.count',
    toData: (i) => ({
      type: i.type,
      source: i.source,
      channelId: i.channelId,
      mentionRoleId: i.mentionRoleId,
      message: i.message,
      embed: i.embed ?? null,
      enabled: i.enabled,
      state: {},
      lastError: null,
    }),
    validate: async (app2, guildId, input) => {
      await assertGuildChannels(app2, guildId, [input.channelId]);
      if (input.type === 'twitch' && !process.env.TWITCH_CLIENT_ID)
        throw badRequest(t('Twitch ist auf dieser Instanz nicht konfiguriert (TWITCH_CLIENT_ID fehlt)'));
    },
  });

  /* ---------------------------------------------------------------- Geplante Nachrichten */
  registerCrud(app, {
    path: '/scheduled',
    scope: 'scheduled',
    label: t('Geplante Nachricht'),
    delegate: () => prisma.scheduledMessage,
    schema: scheduledMessageInputSchema,
    feature: 'scheduled.count',
    toData: (i) => ({
      name: i.name,
      channelId: i.channelId,
      message: i.message,
      cron: i.cron,
      runAt: i.runAt,
      timezone: i.timezone,
      mentionRoleId: i.mentionRoleId,
      enabled: i.enabled,
      nextRunAt: i.cron ? nextCronRun(i.cron, i.timezone) : i.runAt,
    }),
    validate: async (app2, guildId, input) => {
      if (input.cron) {
        const err = validateCron(input.cron, input.timezone);
        if (err) throw badRequest(err);
      }
      if (input.runAt && input.runAt.getTime() < Date.now() - 60_000)
        throw badRequest(t('Der Zeitpunkt liegt in der Vergangenheit'));
      await assertGuildChannels(app2, guildId, [input.channelId]);
    },
  });

  /* ---------------------------------------------------------------- Embed-Vorlagen */
  registerCrud(app, {
    path: '/embeds',
    scope: 'embeds',
    label: t('Embed-Vorlage'),
    delegate: () => prisma.embedTemplate,
    schema: embedTemplateInputSchema,
    feature: 'embeds.templates',
    orderBy: { name: 'asc' },
    toData: (i) => ({ name: i.name, message: i.message }),
  });

  /** Embed direkt in einen Kanal senden (Embed Builder). */
  app.post('/embeds/send', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const body = req.body as { channelId?: string; message?: unknown };
    const parsed = messageTemplateSchema.safeParse(body?.message);
    if (!parsed.success || typeof body.channelId !== 'string')
      throw badRequest(t('Kanal und gültige Nachricht erforderlich'));
    await assertGuildChannels(app, guildId, [body.channelId]);
    const res = await sendBotCommand(app, {
      type: 'embed.send',
      guildId,
      channelId: body.channelId,
      message: parsed.data,
    });
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'embeds.send',
      target: body.channelId,
    });
    return res.data ?? { ok: true };
  });

  /* ---------------------------------------------------------------- Reminders (Übersicht) */
  app.get('/reminders', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.reminder.findMany({
      where: { guildId, sentAt: null },
      orderBy: { remindAt: 'asc' },
      take: 500,
    });
  });
  app.delete('/reminders/:id', async (req, reply) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const { count } = await prisma.reminder.deleteMany({ where: { id, guildId } });
    if (!count) throw notFound(t('Erinnerung'));
    return reply.status(204).send();
  });
}
