import { Events, type Client, type Guild } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { handleJoinProtection } from '../modules/automod.js';
import { registerLogging } from '../modules/logging.js';
import { applyJoinRoles, sendBanAnnouncement, sendFarewell, sendWelcome, snapshotRoles } from '../modules/members.js';
import { handleReaction } from '../modules/reaction-roles.js';
import { handleStarboard } from '../modules/starboard.js';
import { handleTempChannels, syncTempTextAccess } from '../modules/temp-channels.js';
import { runTriggers } from '../modules/triggers.js';
import { handleInteraction } from './interactions.js';
import { handleMessage } from './messages.js';

async function upsertGuild(ctx: BotContext, guild: Guild, present = true): Promise<void> {
  await ctx.prisma.guild.upsert({
    where: { id: guild.id },
    create: { id: guild.id, name: guild.name, icon: guild.icon, ownerId: guild.ownerId, memberCount: guild.memberCount, botPresent: present },
    update: { name: guild.name, icon: guild.icon, ownerId: guild.ownerId, memberCount: guild.memberCount, botPresent: present, leftAt: present ? null : new Date() },
  });
}

/** Registriert alle Gateway-Ereignisse. Fehler werden isoliert, damit ein Handler den Bot nicht blockiert. */
export function registerEvents(ctx: BotContext, client: Client): void {
  const safe =
    <A extends unknown[]>(name: string, fn: (...args: A) => Promise<unknown>) =>
    (...args: A) =>
      void fn(...args).catch((err) => ctx.logger.error({ err, event: name }, 'Event-Handler fehlgeschlagen'));

  client.on(Events.MessageCreate, safe('messageCreate', (m) => handleMessage(ctx, m)));
  client.on(Events.InteractionCreate, safe('interactionCreate', (i) => handleInteraction(ctx, i)));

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
  client.on(Events.GuildBanAdd, safe('guildBanAdd', async (ban) => sendBanAnnouncement(ctx, await ctx.settings.get(ban.guild.id), ban)));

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
      await handleTempChannels(ctx, o, n);
      await syncTempTextAccess(ctx, o, n);
    }),
  );

  client.on(Events.GuildCreate, safe('guildCreate', async (g) => {
    await upsertGuild(ctx, g);
    await g.invites.fetch().catch(() => undefined);
    ctx.logger.info({ guildId: g.id }, 'Server beigetreten');
  }));
  client.on(Events.GuildDelete, safe('guildDelete', async (g) => {
    if (!g.available) return; // Ausfall, kein Verlassen
    await ctx.prisma.guild.updateMany({ where: { id: g.id }, data: { botPresent: false, leftAt: new Date() } });
    ctx.settings.invalidate(g.id);
  }));
  client.on(Events.GuildUpdate, safe('guildUpdate', async (_o, n) => upsertGuild(ctx, n)));
  client.on(Events.ChannelDelete, safe('channelDelete', async (c) => {
    if (c.isDMBased()) return;
    await ctx.prisma.tempChannel.deleteMany({ where: { channelId: c.id } });
  }));

  registerLogging(ctx, client);

  client.once(Events.ClientReady, safe('ready', async (c) => {
    ctx.logger.info({ user: c.user.tag, guilds: c.guilds.cache.size }, 'Shard bereit');
    for (const g of c.guilds.cache.values()) await upsertGuild(ctx, g).catch(() => undefined);
    await ctx.settings.loadGlobal();
  }));
}
