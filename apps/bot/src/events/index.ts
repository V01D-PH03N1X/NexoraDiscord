import { withLocale } from '@nexora/config';
import { pickLocale } from '@nexora/shared';
import { Events, Guild, type Client } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { handleJoinProtection } from '../modules/automod.js';
import { registerBirthdayList } from '../modules/birthday-list.js';
import { handleCamOnlyVoiceState, startCamOnly } from '../modules/cam-only.js';
import { startBackups } from '../modules/backup.js';
import { handleCountingChanged } from '../modules/counting.js';
import { startGiveaways } from '../modules/giveaways.js';
import { handleLfgVoiceDeleted, startLfg } from '../modules/lfg.js';
import { registerAuditLogging } from '../modules/logging-audit.js';
import { registerLogging } from '../modules/logging.js';
import {
  applyJoinRoles,
  sendBanAnnouncement,
  sendFarewell,
  sendWelcome,
  snapshotRoles,
} from '../modules/members.js';
import { startQotd } from '../modules/qotd.js';
import { handleReaction } from '../modules/reaction-roles.js';
import { handleStatChannelDeleted, startStatChannels } from '../modules/stat-channels.js';
import { handleStarboard } from '../modules/starboard.js';
import {
  cleanupTempChannels,
  handleTempChannelDeleted,
  handleTempVoiceState,
  syncTempTextAccess,
} from '../modules/temp-voice.js';
import { handleTicketChannelDeleted, startTickets } from '../modules/tickets.js';
import { startVoiceStats } from '../modules/voice-stats.js';
import { runTriggers } from '../modules/triggers.js';
import { handleInteraction } from './interactions.js';
import { handleMessage } from './messages.js';

async function upsertGuild(ctx: BotContext, guild: Guild, present = true): Promise<void> {
  await ctx.prisma.guild.upsert({
    where: { id: guild.id },
    create: {
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      ownerId: guild.ownerId,
      memberCount: guild.memberCount,
      botPresent: present,
    },
    update: {
      name: guild.name,
      icon: guild.icon,
      ownerId: guild.ownerId,
      memberCount: guild.memberCount,
      botPresent: present,
      leftAt: present ? null : new Date(),
    },
  });
}

/** Server-ID aus dem ersten Argument eines Gateway-Ereignisses (Nachricht, Mitglied, Interaktion, Reaktion …). */
function guildIdOf(arg: unknown): string | null {
  if (!arg || typeof arg !== 'object') return null;
  const a = arg as {
    guildId?: string | null;
    guild?: { id: string } | null;
    message?: { guildId?: string | null };
  };
  if (arg instanceof Guild) return arg.id;
  return a.guildId ?? a.guild?.id ?? a.message?.guildId ?? null;
}

/**
 * Jedes Ereignis läuft in der Sprache seines Servers (AsyncLocalStorage), damit alle Antworten,
 * Protokolle und Standardtexte – auch in Modulen wie Logging – ohne Durchreichen übersetzt werden.
 * Interaktionen außerhalb eines Servers (DMs) nutzen die Discord-Sprache des Benutzers.
 */
function localizeEvents(ctx: BotContext, client: Client): void {
  const emit = client.emit.bind(client) as (event: string, ...args: unknown[]) => boolean;
  (client as unknown as { emit: typeof emit }).emit = (event, ...args) => {
    // Audit-Log-Einträge kennen ihren Server nicht, er kommt als zweites Argument
    const guildId = guildIdOf(args[0]) ?? (args[1] instanceof Guild ? args[1].id : null);
    if (guildId) return withLocale(ctx.settings.localeOf(guildId), () => emit(event, ...args));
    const userLocale = (args[0] as { locale?: string } | undefined)?.locale;
    if (typeof userLocale === 'string') return withLocale(pickLocale(userLocale), () => emit(event, ...args));
    return emit(event, ...args);
  };
}

/** Registriert alle Gateway-Ereignisse. Fehler werden isoliert, damit ein Handler den Bot nicht blockiert. */
export function registerEvents(ctx: BotContext, client: Client): void {
  localizeEvents(ctx, client);
  const safe =
    <A extends unknown[]>(name: string, fn: (...args: A) => Promise<unknown>) =>
    (...args: A) =>
      void fn(...args).catch((err) => ctx.logger.error({ err, event: name }, 'Event-Handler fehlgeschlagen'));

  client.on(
    Events.MessageCreate,
    safe('messageCreate', (m) => handleMessage(ctx, m)),
  );
  client.on(
    Events.InteractionCreate,
    safe('interactionCreate', (i) => handleInteraction(ctx, i)),
  );

  client.on(
    Events.GuildMemberAdd,
    safe('guildMemberAdd', async (member) => {
      ctx.stats.inc(member.guild.id, 'joins');
      const rt = await ctx.settings.get(member.guild.id);
      if (await handleJoinProtection(ctx, rt, member)) return;
      await applyJoinRoles(ctx, rt, member);
      await sendWelcome(ctx, rt, member);
      await runTriggers(ctx, rt, 'join', member.guild, member, null);
    }),
  );
  client.on(
    Events.GuildMemberRemove,
    safe('guildMemberRemove', async (member) => {
      ctx.stats.inc(member.guild.id, 'leaves');
      const rt = await ctx.settings.get(member.guild.id);
      await snapshotRoles(ctx, rt, member);
      await sendFarewell(ctx, rt, member);
      if (!member.partial) await runTriggers(ctx, rt, 'leave', member.guild, member, null);
    }),
  );
  client.on(
    Events.GuildBanAdd,
    safe('guildBanAdd', async (ban) => sendBanAnnouncement(ctx, await ctx.settings.get(ban.guild.id), ban)),
  );

  client.on(
    Events.MessageReactionAdd,
    safe('reactionAdd', async (reaction, user) => {
      await handleReaction(ctx, reaction, user, true);
      await handleStarboard(ctx, reaction);
    }),
  );
  client.on(
    Events.MessageReactionRemove,
    safe('reactionRemove', async (reaction, user) => {
      await handleReaction(ctx, reaction, user, false);
      await handleStarboard(ctx, reaction);
    }),
  );

  client.on(
    Events.VoiceStateUpdate,
    safe('voiceStateUpdate', async (o, n) => {
      await handleTempVoiceState(ctx, o, n);
      await syncTempTextAccess(ctx, o, n);
    }),
  );

  // Eigener Listener, damit ein Fehler in Temp Voice die Kamerapflicht nicht aushebelt
  client.on(
    Events.VoiceStateUpdate,
    safe('camOnly', (_o, n) => handleCamOnlyVoiceState(ctx, n)),
  );

  client.on(
    Events.GuildCreate,
    safe('guildCreate', async (g) => {
      await upsertGuild(ctx, g);
      await g.invites.fetch().catch(() => undefined);
      ctx.logger.info({ guildId: g.id }, 'Server beigetreten');
    }),
  );
  client.on(
    Events.GuildDelete,
    safe('guildDelete', async (g) => {
      if (!g.available) return; // Ausfall, kein Verlassen
      await ctx.prisma.guild.updateMany({
        where: { id: g.id },
        data: { botPresent: false, leftAt: new Date() },
      });
      ctx.settings.invalidate(g.id);
    }),
  );
  client.on(
    Events.GuildUpdate,
    safe('guildUpdate', async (_o, n) => upsertGuild(ctx, n)),
  );
  client.on(
    Events.ChannelDelete,
    safe('channelDelete', async (c) => {
      if (c.isDMBased()) return;
      await handleTempChannelDeleted(ctx, c.guild, c.id);
      await handleTicketChannelDeleted(ctx, c.guild.id, c.id);
      await handleStatChannelDeleted(ctx, c.id);
      await handleLfgVoiceDeleted(ctx, c.guild, c.id);
    }),
  );

  client.on(
    Events.MessageDelete,
    safe('countingDelete', (m) => handleCountingChanged(ctx, m)),
  );
  client.on(
    Events.MessageUpdate,
    safe('countingEdit', (o, n) => handleCountingChanged(ctx, o, n)),
  );

  registerLogging(ctx, client);
  registerAuditLogging(ctx, client);
  registerBirthdayList(ctx, client);

  client.once(
    Events.ClientReady,
    safe('ready', async (c) => {
      ctx.logger.info({ user: c.user.tag, guilds: c.guilds.cache.size }, 'Shard bereit');
      for (const g of c.guilds.cache.values()) await upsertGuild(ctx, g).catch(() => undefined);
      await ctx.settings.loadGlobal();
      await ctx.settings.loadLocales([...c.guilds.cache.keys()]);
      startTickets(ctx);
      startGiveaways(ctx);
      startLfg(ctx);
      startQotd(ctx);
      startVoiceStats(ctx);
      await startBackups(ctx).catch((err) => ctx.logger.warn({ err }, 'Backups nicht gestartet'));
      await startStatChannels(ctx).catch((err) =>
        ctx.logger.warn({ err }, 'Statistik-Kanäle nicht gestartet'),
      );
      await startCamOnly(ctx);
      await cleanupTempChannels(ctx, [...c.guilds.cache.keys()]).catch((err) =>
        ctx.logger.warn({ err }, 'Temp-Voice-Aufräumen fehlgeschlagen'),
      );
    }),
  );
}
