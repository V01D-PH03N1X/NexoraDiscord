import { t, type LogEvent } from '@nexora/shared';
import {
  AuditLogEvent,
  EmbedBuilder,
  PermissionFlagsBits,
  type Client,
  type Guild,
  type GuildAuditLogsEntry,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, truncate } from '../lib/embeds.js';
import { executor, logEvent, userLine } from './logging.js';

/** So lange wartet der Audit-Log-Eintrag einer Thread-Löschung auf das ausführlichere Gateway-Ereignis. */
const THREAD_WAIT_MS = 2_000;

const canReadAudit = (guild: Guild) =>
  guild.members.me?.permissions.has(PermissionFlagsBits.ViewAuditLog) ?? false;

const stamp = (ms: number) => `<t:${Math.floor(ms / 1000)}:F> (<t:${Math.floor(ms / 1000)}:R>)`;

/** Alter und neuer Wert einer Änderung im Audit-Log. */
function change(entry: GuildAuditLogsEntry, key: string): { old?: unknown; new?: unknown } | undefined {
  return (entry.changes as { key: string; old?: unknown; new?: unknown }[]).find((c) => c.key === key);
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** Kleine Verwaltungsaktionen, die nur einen Namen und den Auslöser zeigen. */
const NAMED: Partial<Record<AuditLogEvent, { event: LogEvent; title: () => string; color: number }>> = {
  [AuditLogEvent.EmojiCreate]: {
    event: 'emojiUpdate',
    title: () => t('Emoji erstellt'),
    color: COLORS.success,
  },
  [AuditLogEvent.EmojiUpdate]: {
    event: 'emojiUpdate',
    title: () => t('Emoji bearbeitet'),
    color: COLORS.info,
  },
  [AuditLogEvent.EmojiDelete]: {
    event: 'emojiUpdate',
    title: () => t('Emoji gelöscht'),
    color: COLORS.danger,
  },
  [AuditLogEvent.StickerCreate]: {
    event: 'stickerUpdate',
    title: () => t('Sticker erstellt'),
    color: COLORS.success,
  },
  [AuditLogEvent.StickerUpdate]: {
    event: 'stickerUpdate',
    title: () => t('Sticker bearbeitet'),
    color: COLORS.info,
  },
  [AuditLogEvent.StickerDelete]: {
    event: 'stickerUpdate',
    title: () => t('Sticker gelöscht'),
    color: COLORS.danger,
  },
  [AuditLogEvent.WebhookCreate]: {
    event: 'webhookUpdate',
    title: () => t('Webhook erstellt'),
    color: COLORS.success,
  },
  [AuditLogEvent.WebhookUpdate]: {
    event: 'webhookUpdate',
    title: () => t('Webhook bearbeitet'),
    color: COLORS.info,
  },
  [AuditLogEvent.WebhookDelete]: {
    event: 'webhookUpdate',
    title: () => t('Webhook gelöscht'),
    color: COLORS.danger,
  },
};

/** Timeouts, Kicks, Threads, Pins, Emojis und Webhooks protokollieren. */
export function registerAuditLogging(ctx: BotContext, client: Client): void {
  const run = (fn: () => Promise<void>) =>
    void fn().catch((err) => ctx.logger.debug({ err }, 'Logging fehlgeschlagen'));

  const memberMeta = (guild: Guild, userId: string) => {
    const member = guild.members.cache.get(userId);
    return { isBot: member?.user.bot, roleIds: member ? [...member.roles.cache.keys()] : [] };
  };
  const line = async (userId: string) =>
    userLine((await client.users.fetch(userId).catch(() => null)) ?? { id: userId });

  /** Ergänzt Grund und Auslöser. */
  const by = (e: EmbedBuilder, executorId?: string | null, reason?: string | null) => {
    if (reason) e.addFields({ name: t('Grund'), value: truncate(reason, 1024) });
    if (executorId) e.addFields({ name: t('Von'), value: `<@${executorId}>` });
    return e;
  };

  const logTimeout = async (
    guild: Guild,
    userId: string,
    until: number | null,
    executorId?: string | null,
    reason?: string | null,
  ) => {
    const e = new EmbedBuilder()
      .setColor(until ? COLORS.warning : COLORS.success)
      .setTitle(until ? t('Timeout verhängt') : t('Timeout aufgehoben'))
      .setDescription(await line(userId));
    if (until) e.addFields({ name: t('Endet'), value: stamp(until) });
    await logEvent(
      ctx,
      guild,
      until ? 'memberTimeout' : 'memberTimeoutRemove',
      by(e, executorId, reason),
      memberMeta(guild, userId),
    );
  };

  // Gateway und Audit-Log melden dieselbe Löschung; nur die erste Meldung wird protokolliert
  const deletedThreads = new Set<string>();
  const claimThread = (id: string) => {
    if (deletedThreads.has(id)) return false;
    deletedThreads.add(id);
    setTimeout(() => deletedThreads.delete(id), 60_000).unref();
    return true;
  };

  const handleEntry = async (entry: GuildAuditLogsEntry, guild: Guild): Promise<void> => {
    const { action, targetId, executorId, reason } = entry;
    const named = NAMED[action];
    if (named) {
      const name = change(entry, 'name');
      const channel = change(entry, 'channel_id');
      const before = text(name?.old);
      const after = text(name?.new);
      const lines = [
        before && after
          ? t('Name: {name} → {name2}', { name: before, name2: after })
          : (after ?? before ?? `ID ${targetId}`),
      ];
      const [from, to] = [text(channel?.old), text(channel?.new)];
      if (from || to) lines.push([from, to].flatMap((c) => (c ? [`<#${c}>`] : [])).join(' → '));
      const e = new EmbedBuilder()
        .setColor(named.color)
        .setTitle(named.title())
        .setDescription(truncate(lines.join('\n'), 4000));
      return logEvent(ctx, guild, named.event, by(e, executorId, reason));
    }
    if (!targetId) return;
    switch (action) {
      case AuditLogEvent.MemberUpdate: {
        // Denselben Typ nutzt Discord auch für Nicknames und Server-Stumm
        const c = change(entry, 'communication_disabled_until');
        if (!c) return;
        const until = text(c.new);
        return logTimeout(guild, targetId, until ? Date.parse(until) : null, executorId, reason);
      }
      case AuditLogEvent.AutoModerationUserCommunicationDisabled: {
        const rule = (entry.extra as { autoModerationRuleName?: string } | null)?.autoModerationRuleName;
        const e = new EmbedBuilder()
          .setColor(COLORS.warning)
          .setTitle(t('Timeout verhängt'))
          .setDescription(await line(targetId));
        return logEvent(
          ctx,
          guild,
          'memberTimeout',
          by(e, null, `Discord AutoMod${rule ? `: ${rule}` : ''}`),
          memberMeta(guild, targetId),
        );
      }
      case AuditLogEvent.MemberKick: {
        const meta = memberMeta(guild, targetId);
        const e = new EmbedBuilder()
          .setColor(COLORS.danger)
          .setTitle(t('Mitglied gekickt'))
          .setDescription(await line(targetId));
        return logEvent(ctx, guild, 'memberKick', by(e, executorId, reason), meta);
      }
      case AuditLogEvent.BotAdd: {
        const e = new EmbedBuilder()
          .setColor(COLORS.warning)
          .setTitle(t('Bot hinzugefügt'))
          .setDescription(await line(targetId));
        // Bewusst trotz „Bots ignorieren“: Hier geht es um die Verwaltung, nicht um Aktionen des Bots
        return logEvent(ctx, guild, 'botAdd', by(e, executorId));
      }
      case AuditLogEvent.MessagePin:
      case AuditLogEvent.MessageUnpin: {
        const extra = entry.extra as { channel: { id: string }; messageId: string };
        const pinned = action === AuditLogEvent.MessagePin;
        const e = new EmbedBuilder()
          .setColor(pinned ? COLORS.info : COLORS.muted)
          .setTitle(pinned ? t('Nachricht angepinnt') : t('Nachricht losgelöst'))
          .setURL(`https://discord.com/channels/${guild.id}/${extra.channel.id}/${extra.messageId}`)
          .addFields(
            { name: t('Autor'), value: await line(targetId), inline: true },
            { name: t('Kanal'), value: `<#${extra.channel.id}>`, inline: true },
          );
        return logEvent(ctx, guild, 'messagePin', by(e, executorId), {
          channelId: extra.channel.id,
          ...memberMeta(guild, targetId),
        });
      }
      case AuditLogEvent.ThreadDelete: {
        // Alte Threads liegen oft nicht im Cache, dann meldet discord.js die Löschung nur hier
        await new Promise((resolve) => setTimeout(resolve, THREAD_WAIT_MS));
        if (!claimThread(targetId)) return;
        const e = new EmbedBuilder()
          .setColor(COLORS.danger)
          .setTitle(t('Thread gelöscht'))
          .setDescription(text(change(entry, 'name')?.old) ?? `ID ${targetId}`);
        return logEvent(ctx, guild, 'threadDelete', by(e, executorId, reason));
      }
    }
  };
  client.on('guildAuditLogEntryCreate', (entry, guild) => run(() => handleEntry(entry, guild)));

  // Ohne „Audit-Log anzeigen“ bleibt nur dieser Weg: ohne Auslöser und nur für Mitglieder im Cache
  client.on('guildMemberUpdate', (o, n) =>
    run(async () => {
      if (o.partial || canReadAudit(n.guild)) return;
      const [before, after] = [o.communicationDisabledUntilTimestamp, n.communicationDisabledUntilTimestamp];
      if (before === after) return;
      const now = Date.now();
      if (after && after > now) await logTimeout(n.guild, n.id, after);
      else if (before && before > now) await logTimeout(n.guild, n.id, null);
    }),
  );

  client.on('threadCreate', (th, newlyCreated) =>
    run(async () => {
      if (!newlyCreated) return; // Bot wurde nur einem bestehenden Thread hinzugefügt
      const e = new EmbedBuilder()
        .setColor(COLORS.success)
        .setTitle(t('Thread erstellt'))
        .setDescription(`${th} (${th.name})`);
      if (th.parentId) e.addFields({ name: t('Kanal'), value: `<#${th.parentId}>`, inline: true });
      await logEvent(ctx, th.guild, 'threadCreate', by(e, th.ownerId), {
        channelId: th.parentId,
        ...(th.ownerId ? memberMeta(th.guild, th.ownerId) : {}),
      });
    }),
  );

  client.on('threadUpdate', (o, n) =>
    run(async () => {
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(t('Name: {name} → {name2}', { name: o.name, name2: n.name }));
      if (o.locked !== n.locked) changes.push(n.locked ? t('Gesperrt') : t('Entsperrt'));
      if (o.rateLimitPerUser !== n.rateLimitPerUser)
        changes.push(
          t('Slowmode: {rateLimitPerUser}s → {rateLimitPerUser2}s', {
            rateLimitPerUser: o.rateLimitPerUser ?? 0,
            rateLimitPerUser2: n.rateLimitPerUser ?? 0,
          }),
        );
      if (o.archived !== n.archived) changes.push(n.archived ? t('Archiviert') : t('Wieder geöffnet'));
      if (!changes.length) return;
      const e = new EmbedBuilder()
        .setColor(COLORS.info)
        .setTitle(t('Thread bearbeitet'))
        .setDescription(`${n} (${n.name})\n${changes.join('\n')}`);
      await logEvent(ctx, n.guild, 'threadUpdate', e, { channelId: n.parentId });
    }),
  );

  client.on('threadDelete', (th) =>
    run(async () => {
      if (!claimThread(th.id)) return;
      const executorId = canReadAudit(th.guild)
        ? await executor(th.guild, AuditLogEvent.ThreadDelete, th.id)
        : null;
      const e = new EmbedBuilder()
        .setColor(COLORS.danger)
        .setTitle(t('Thread gelöscht'))
        .setDescription(th.name);
      if (th.parentId) e.addFields({ name: t('Kanal'), value: `<#${th.parentId}>`, inline: true });
      if (th.ownerId) e.addFields({ name: t('Erstellt von'), value: `<@${th.ownerId}>`, inline: true });
      await logEvent(ctx, th.guild, 'threadDelete', by(e, executorId), { channelId: th.parentId });
    }),
  );
}
