import { withLocale } from '@nexora/config';
import {
  t,
  CHANNELS,
  botCommandResultKey,
  type BotCommandMessage,
  type BotCommandResult,
  type MessageTemplate,
} from '@nexora/shared';
import type { Guild } from 'discord.js';
import type { Redis } from 'ioredis';
import type { BotContext } from '../lib/context.js';
import { buildMessage } from '../lib/send.js';
import { buildTagContext } from '../lib/tag-context.js';
import { refreshAllBirthdayLists, refreshBirthdayList } from './birthday-list.js';
import { reconcileCamOnly } from './cam-only.js';
import { deleteReactionRoleMessage, publishReactionRole } from './reaction-roles.js';
import { repostSticky } from './sticky.js';
import { decideSuggestion } from './suggestions.js';
import { deleteTempChannel, sendInterface } from './temp-voice.js';
import { closeFromDashboard, publishTicketPanel, refreshTicketPanel } from './tickets.js';

/**
 * Empfängt Befehle aus der API über Redis. Nur der Shard, der die Guild im Cache hat, antwortet –
 * so funktioniert die Brücke auch mit mehreren Shards/Prozessen.
 */
export function startBridge(ctx: BotContext, sub: Redis): void {
  void sub.subscribe(CHANNELS.botCommand, CHANNELS.configInvalidate);
  sub.on('message', (channel, raw) => {
    if (channel === CHANNELS.configInvalidate) {
      const { guildId, scope } = JSON.parse(raw) as { guildId: string; scope: string };
      if (scope === 'global') void ctx.settings.loadGlobal();
      ctx.settings.invalidate(guildId);
      // Mitglieder können schon in einem neu eingetragenen CamOnly-Kanal sitzen
      if (scope === 'camOnly' || guildId === '*') void reconcileCamOnly(ctx, guildId);
      if (scope === 'tickets' || scope === 'general') void refreshTicketPanel(ctx, guildId);
      // Eintrag, Schalter, Kanal, Farbe oder Sprache geändert
      if (guildId === '*')
        void refreshAllBirthdayLists(ctx).catch((err) =>
          ctx.logger.warn({ err }, 'Geburtstagslisten konnten nicht aktualisiert werden'),
        );
      else if (scope === 'birthdays' || scope === 'general') void refreshBirthdayList(ctx, guildId);
      return;
    }
    if (channel !== CHANNELS.botCommand) return;
    const cmd = JSON.parse(raw) as BotCommandMessage;
    const guild = ctx.client.guilds.cache.get(cmd.guildId);
    if (!guild) return; // anderer Shard zuständig
    void withLocale(ctx.settings.localeOf(guild.id), () => handle(ctx, cmd, guild)).then(async (result) => {
      const key = botCommandResultKey(cmd.requestId);
      await ctx.redis.multi().rpush(key, JSON.stringify(result)).expire(key, 60).exec();
    });
  });
}

async function handle(ctx: BotContext, cmd: BotCommandMessage, guild: Guild): Promise<BotCommandResult> {
  try {
    switch (cmd.type) {
      case 'reactionRole.publish':
        return {
          requestId: cmd.requestId,
          ok: true,
          data: await publishReactionRole(ctx, guild, cmd.reactionRoleId),
        };
      case 'reactionRole.delete': {
        await deleteReactionRoleMessage(ctx, guild, cmd.channelId, cmd.messageId);
        return { requestId: cmd.requestId, ok: true };
      }
      case 'sticky.refresh':
        await repostSticky(ctx, guild, cmd.stickyId);
        return { requestId: cmd.requestId, ok: true };
      case 'commands.sync':
        ctx.settings.invalidate(guild.id);
        return { requestId: cmd.requestId, ok: true };
      case 'suggestion.decide': {
        const s = await decideSuggestion(
          ctx,
          guild,
          cmd.suggestionId,
          cmd.status,
          cmd.reason,
          cmd.moderatorId,
        );
        return { requestId: cmd.requestId, ok: true, data: { status: s.status } };
      }
      case 'embed.send': {
        const ch = guild.channels.cache.get(cmd.channelId);
        if (!ch?.isTextBased()) throw new Error(t('Kanal nicht gefunden'));
        const rt = await ctx.settings.get(guild.id);
        const msg = buildMessage(
          cmd.message as MessageTemplate,
          buildTagContext({ guild, user: ctx.client.user!, channel: ch }),
          {
            ent: rt.entitlements,
            defaultColor: rt.settings.configs.general.embedColor,
            allowUserPings: false,
          },
        );
        if (!msg) throw new Error(t('Nachricht ist leer'));
        const sent = await ch.send(msg);
        return { requestId: cmd.requestId, ok: true, data: { messageId: sent.id, url: sent.url } };
      }
      case 'branding.apply': {
        const b = await ctx.prisma.botBranding.findUnique({ where: { guildId: guild.id } });
        if (!b) throw new Error(t('Kein Branding gespeichert'));
        // Discord: PATCH /guilds/{id}/members/@me unterstützt nick, avatar, banner und bio.
        await ctx.client.rest.patch(`/guilds/${guild.id}/members/@me`, {
          body: { nick: b.nickname, avatar: b.avatar, banner: b.banner, bio: b.bio },
        });
        await ctx.prisma.botBranding.update({
          where: { guildId: guild.id },
          data: { appliedAt: new Date() },
        });
        return { requestId: cmd.requestId, ok: true };
      }
      case 'ticket.panel':
        // Die Einstellungen können gerade erst gespeichert worden sein
        ctx.settings.invalidate(guild.id);
        return {
          requestId: cmd.requestId,
          ok: true,
          data: { url: await publishTicketPanel(ctx, guild, true) },
        };
      case 'ticket.close':
        await closeFromDashboard(ctx, guild, cmd.ticketId, cmd.moderatorId, cmd.reason);
        return { requestId: cmd.requestId, ok: true };
      case 'tempVoice.sendInterface':
        return { requestId: cmd.requestId, ok: true, data: await sendInterface(guild, cmd.channelId) };
      case 'tempVoice.delete':
        await deleteTempChannel(ctx, guild, cmd.channelId);
        return { requestId: cmd.requestId, ok: true };
      case 'message.send': {
        const ch = guild.channels.cache.get(cmd.channelId);
        if (!ch?.isTextBased()) throw new Error(t('Kanal nicht gefunden'));
        await ch.send(cmd.payload as never);
        return { requestId: cmd.requestId, ok: true };
      }
    }
  } catch (err) {
    ctx.logger.warn({ err, cmd: cmd.type, guildId: cmd.guildId }, 'Bot-Befehl fehlgeschlagen');
    return {
      requestId: cmd.requestId,
      ok: false,
      error: err instanceof Error ? err.message : t('Unbekannter Fehler'),
    };
  }
}
