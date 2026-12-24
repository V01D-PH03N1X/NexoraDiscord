import { withLocale } from '@nexora/config';
import { getLimit, intlLocale, t, type StatCounter } from '@nexora/shared';
import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits as P,
  type Guild,
  type VoiceChannel,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { UserError } from '../lib/errors.js';
import { SerialQueue } from '../lib/serial.js';

const SWEEP_MS = 10 * 60_000;
/** Discord erlaubt zwei Umbenennungen in zehn Minuten; weitere würde discord.js minutenlang zurückhalten. */
const RENAME_GAP_MS = 5 * 60_000;

const queue = new SerialQueue();
/** Kanäle dieses Shards; das Logging meldet deren ständige Umbenennungen nicht. */
const known = new Set<string>();
export const isStatChannel = (channelId: string) => known.has(channelId);

const errorCode = (err: unknown) => (err as { code?: number | string }).code;

/** Der Zwischenspeicher kennt nach dem Start nicht alle Mitglieder; ohne sie wären die Zahlen falsch. */
async function allMembers(guild: Guild) {
  if (guild.members.cache.size < guild.memberCount) await guild.members.fetch();
  return guild.members.cache;
}

async function countFor(guild: Guild, c: StatCounter): Promise<number> {
  switch (c.type) {
    case 'members':
      return guild.memberCount;
    case 'humans':
      return (await allMembers(guild)).filter((m) => !m.user.bot).size;
    case 'bots':
      return (await allMembers(guild)).filter((m) => m.user.bot).size;
    case 'role':
      return (await allMembers(guild)).filter((m) => m.roles.cache.has(c.roleId!)).size;
    case 'online':
      // Ohne Presence-Intent liefert Discord nur diese gerundete Zahl
      return (
        (await guild.client.guilds.fetch({ guild: guild.id, withCounts: true, force: true }))
          .approximatePresenceCount ?? 0
      );
    case 'voice':
      return guild.voiceStates.cache.filter((v) => v.channelId !== null).size;
    case 'boosts':
      return guild.premiumSubscriptionCount ?? 0;
    case 'channels':
      return guild.channels.cache.filter((ch) => !ch.isThread() && ch.type !== ChannelType.GuildCategory)
        .size;
    case 'roles':
      return guild.roles.cache.size - 1; // ohne @everyone
  }
}

export const statChannelName = (template: string, count: number): string =>
  template.replaceAll('{count}', count.toLocaleString(intlLocale())).slice(0, 100);

async function sync(ctx: BotContext, guild: Guild, create: boolean): Promise<void> {
  const rt = await ctx.settings.get(guild.id);
  // Vom Betreiber abgeschaltet: nichts anfassen, sonst wären die Kanäle nach der Störung weg
  if (rt.settings.platformDisabled.includes('statChannels')) return;
  const cfg = rt.settings.configs.statChannels;
  const counters = rt.settings.enabled.statChannels
    ? cfg.counters.slice(0, getLimit(rt.entitlements, 'statChannels.count'))
    : [];
  const rows = await ctx.prisma.statChannel.findMany({ where: { guildId: guild.id } });

  // Gelöscht werden nur Kanäle, die der Bot selbst angelegt und hier vermerkt hat
  for (const row of rows.filter((r) => !counters.some((c) => c.id === r.counterId))) {
    const channel = guild.channels.cache.get(row.channelId);
    await channel?.delete(t('Zähler entfernt')).catch((err: unknown) => {
      if (errorCode(err) !== 10003) throw err; // 10003 = schon gelöscht
    });
    await ctx.prisma.statChannel.deleteMany({ where: { channelId: row.channelId } });
    known.delete(row.channelId);
  }

  const parent = cfg.parentId ? guild.channels.cache.get(cfg.parentId) : null;
  const parentId = parent?.type === ChannelType.GuildCategory ? parent.id : null;
  for (const [position, counter] of counters.entries()) {
    const row = rows.find((r) => r.counterId === counter.id);
    const channel = row && (guild.channels.cache.get(row.channelId) as VoiceChannel | undefined);
    if (!channel && !create) continue; // von Hand gelöscht: erst beim nächsten Speichern neu anlegen
    const name = statChannelName(counter.name, await countFor(guild, counter));
    if (channel) {
      known.add(channel.id);
      if (create && channel.parentId !== parentId)
        await channel.setParent(parentId, { lockPermissions: false });
      if (channel.name === name || Date.now() - row.renamedAt.getTime() < RENAME_GAP_MS) continue;
      await ctx.prisma.statChannel.updateMany({
        where: { channelId: channel.id },
        data: { renamedAt: new Date() },
      });
      await channel.setName(name);
      continue;
    }
    const created = await guild.channels.create({
      name,
      type: ChannelType.GuildVoice,
      parent: parentId,
      position,
      permissionOverwrites: [
        // Nur zum Ansehen. „Verbinden“ zu verbieten nähme sonst auch dem Bot das Verwalten.
        { id: guild.id, type: OverwriteType.Role, deny: [P.Connect, P.SendMessages] },
        {
          id: ctx.client.user!.id,
          type: OverwriteType.Member,
          allow: [P.ViewChannel, P.Connect, P.ManageChannels],
        },
      ],
      reason: t('Statistik-Kanal'),
    });
    known.add(created.id);
    try {
      const data = { channelId: created.id, renamedAt: new Date() };
      await ctx.prisma.statChannel.upsert({
        where: { guildId_counterId: { guildId: guild.id, counterId: counter.id } },
        create: { guildId: guild.id, counterId: counter.id, ...data },
        update: data,
      });
    } catch (err) {
      await created.delete().catch(() => undefined); // sonst bliebe ein unbekannter Kanal zurück
      throw err;
    }
  }
}

/**
 * Gleicht die Kanäle eines Servers mit den Einstellungen ab. `create` legt fehlende an (nach dem
 * Speichern); der regelmäßige Durchlauf aktualisiert nur die Zahlen.
 */
export function syncStatChannels(ctx: BotContext, guild: Guild, create: boolean): Promise<void> {
  return queue
    .run(guild.id, () => sync(ctx, guild, create))
    .catch((err: unknown) => {
      const code = errorCode(err);
      if (code === 50013 || code === 50001)
        throw new UserError(
          t('Mir fehlt das Recht „Kanäle verwalten“, auch in der gewählten Kategorie, oder „Verbinden“.'),
        );
      if (code === 30013 || code === 50035)
        throw new UserError(
          t('Discord hat den Kanal abgelehnt. Vielleicht ist der Server oder die Kategorie voll.'),
        );
      throw err;
    });
}

export async function refreshStatChannels(ctx: BotContext, guildId: string, create: boolean): Promise<void> {
  const guild = ctx.client.guilds.cache.get(guildId);
  if (!guild?.available) return; // anderer Shard oder Ausfall
  try {
    const rt = await ctx.settings.get(guildId);
    await withLocale(rt.settings.configs.general.language, () => syncStatChannels(ctx, guild, create));
  } catch (err) {
    ctx.logger.warn({ err, guildId }, 'Statistik-Kanäle konnten nicht aktualisiert werden');
  }
}

export async function handleStatChannelDeleted(ctx: BotContext, channelId: string): Promise<void> {
  if (known.delete(channelId)) await ctx.prisma.statChannel.deleteMany({ where: { channelId } });
}

export async function startStatChannels(ctx: BotContext): Promise<void> {
  const own = () => [...ctx.client.guilds.cache.keys()];
  const rows = await ctx.prisma.statChannel.findMany({ where: { guildId: { in: own() } } });
  rows.forEach((r) => known.add(r.channelId));
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const active = await ctx.prisma.statChannel.findMany({
        where: { guildId: { in: own() } },
        distinct: ['guildId'],
        select: { guildId: true },
      });
      for (const { guildId } of active) await refreshStatChannels(ctx, guildId, false);
    } finally {
      running = false;
    }
  };
  const run = () =>
    void sweep().catch((err) => ctx.logger.warn({ err }, 'Durchlauf der Statistik-Kanäle fehlgeschlagen'));
  run();
  setInterval(run, SWEEP_MS).unref();
}
