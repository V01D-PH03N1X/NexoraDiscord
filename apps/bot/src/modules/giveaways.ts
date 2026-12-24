import { randomInt } from 'node:crypto';
import { withLocale } from '@nexora/config';
import type { Giveaway } from '@nexora/database';
import { assertWithinLimit, t, CHANNELS, type DashboardEvent, type GiveawayInput } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits as P,
  type ButtonInteraction,
  type ColorResolvable,
  type Guild,
  type GuildMember,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, infoEmbed, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { SerialQueue } from '../lib/serial.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { moduleOffReply } from './module-switch.js';

/** `gw:join:<ID>`, `gw:leave:<ID>` */
export const GIVEAWAY_PREFIX = 'gw:';
const SWEEP_MS = 15_000;
/** Der Zähler am Knopf wird gesammelt aktualisiert, sonst bremst Discord bei vielen Klicks. */
const COUNT_DELAY_MS = 5_000;
/** So lange wird eine fehlgeschlagene Bekanntgabe wiederholt. */
const ANNOUNCE_RETRY_MS = 24 * 3_600_000;

const queue = new SerialQueue();
const pendingCounts = new Set<string>();
const errorCode = (err: unknown) => (err as { code?: number | string }).code;
/** Kanal weg oder keine Rechte: Wiederholen hilft nicht. */
const isPermanent = (err: unknown) => [10003, 50001, 50013].includes(errorCode(err) as number);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);
const mentions = (ids: string[]) => ids.map((id) => `<@${id}>`).join(', ');

export const mayManageGiveaways = (member: GuildMember, rt: GuildRuntime): boolean =>
  member.permissions.has(P.ManageGuild) ||
  rt.settings.configs.giveaways.managerRoleIds.some((r) => member.roles.cache.has(r));

async function notifyDashboard(ctx: BotContext, g: Pick<Giveaway, 'id' | 'guildId'>): Promise<void> {
  const ev: DashboardEvent = { type: 'giveaway.updated', guildId: g.guildId, giveawayId: g.id };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev)).catch(() => undefined);
}

async function render(ctx: BotContext, g: Giveaway) {
  const rt = await ctx.settings.get(g.guildId);
  const running = g.status === 'RUNNING';
  const entries = await ctx.prisma.giveawayEntry.count({ where: { giveawayId: g.id } });
  const conditions = [
    g.requiredRoleId && t('Rolle {role}', { role: `<@&${g.requiredRoleId}>` }),
    g.minLevel > 0 && t('mindestens Level {n}', { n: g.minLevel }),
  ].filter(Boolean);
  const when = unix(g.endedAt ?? g.endsAt);
  const lines = [
    g.description,
    running
      ? t('Endet {relative} ({date})', { relative: `<t:${when}:R>`, date: `<t:${when}:f>` })
      : g.status === 'CANCELLED'
        ? t('Dieses Gewinnspiel wurde abgebrochen.')
        : t('Beendet {date}', { date: `<t:${when}:f>` }),
    t('Plätze: **{n}**', { n: g.winnerCount }),
    conditions.length > 0 && t('Bedingung: {list}', { list: conditions.join(', ') }),
    t('Veranstaltet von {host}', { host: `<@${g.hostId}>` }),
    g.status === 'ENDED' &&
      (g.winnerIds.length
        ? t('Gewonnen: {list}', { list: mentions(g.winnerIds) })
        : t('Niemand konnte ausgelost werden.')),
  ].filter(Boolean);
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(running ? (rt.settings.configs.general.embedColor as ColorResolvable) : COLORS.muted)
        .setTitle(`🎉 ${g.prize}`)
        .setDescription(lines.join('\n\n')),
    ],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`${GIVEAWAY_PREFIX}join:${g.id}`)
          .setLabel(t('Teilnehmen ({n})', { n: entries }))
          .setEmoji('🎉')
          .setStyle(running ? ButtonStyle.Primary : ButtonStyle.Secondary)
          .setDisabled(!running),
      ),
    ],
    allowedMentions: { parse: [] },
  };
}

function textChannel(guild: Guild, channelId: string) {
  const channel = guild.channels.cache.get(channelId);
  return channel?.isTextBased() ? channel : null;
}

/** Aktualisiert die Nachricht; ist sie gelöscht, läuft das Gewinnspiel trotzdem weiter. */
async function updateMessage(ctx: BotContext, guild: Guild, id: string): Promise<void> {
  const g = await ctx.prisma.giveaway.findUnique({ where: { id } });
  if (!g?.messageId) return;
  await textChannel(guild, g.channelId)
    ?.messages.edit(g.messageId, await render(ctx, g))
    .catch((err: unknown) => ctx.logger.debug({ err, id }, 'Gewinnspiel-Nachricht nicht aktualisiert'));
}

function scheduleCount(ctx: BotContext, guild: Guild, id: string): void {
  if (pendingCounts.has(id)) return;
  pendingCounts.add(id);
  setTimeout(() => {
    pendingCounts.delete(id);
    void queue
      .run(id, () => updateMessage(ctx, guild, id))
      .catch((err: unknown) => ctx.logger.warn({ err, id }, 'Teilnehmerzahl nicht aktualisiert'));
  }, COUNT_DELAY_MS).unref();
}

export function startGiveaway(
  ctx: BotContext,
  guild: Guild,
  hostId: string,
  input: GiveawayInput,
): Promise<{ id: string; url: string }> {
  // Nacheinander, damit zwei gleichzeitige Starts das Limit nicht umgehen
  return queue.run(`start:${guild.id}`, async () => {
    const rt = await ctx.settings.get(guild.id);
    if (!rt.settings.enabled.giveaways) throw new UserError(t('Das Modul „Gewinnspiele“ ist ausgeschaltet.'));
    const active = await ctx.prisma.giveaway.count({ where: { guildId: guild.id, status: 'RUNNING' } });
    assertWithinLimit(rt.entitlements, 'giveaways.active', active);
    const channel = textChannel(guild, input.channelId);
    if (!channel) throw new UserError(t('Diesen Kanal gibt es nicht mehr oder ich kann ihn nicht sehen.'));
    if (input.requiredRoleId && !guild.roles.cache.has(input.requiredRoleId))
      throw new UserError(t('Die gewählte Rolle gibt es nicht mehr.'));
    const row = await ctx.prisma.giveaway.create({
      data: {
        guildId: guild.id,
        channelId: channel.id,
        hostId,
        prize: input.prize,
        description: input.description || null,
        winnerCount: input.winnerCount,
        requiredRoleId: input.requiredRoleId,
        minLevel: input.minLevel,
        endsAt: new Date(Date.now() + input.durationSeconds * 1000),
      },
    });
    try {
      const message = await channel.send(await render(ctx, row));
      await ctx.prisma.giveaway.update({ where: { id: row.id }, data: { messageId: message.id } });
      await notifyDashboard(ctx, row);
      return { id: row.id, url: message.url };
    } catch (err) {
      await ctx.prisma.giveaway.delete({ where: { id: row.id } }).catch(() => undefined);
      if (isPermanent(err))
        throw new UserError(
          t('Mir fehlen in diesem Kanal Rechte: Kanal ansehen, Nachrichten senden und Links einbetten.'),
        );
      throw err;
    }
  });
}

/** Zieht zufällig aus allen Teilnahmen, die beim Auslosen noch die Bedingungen erfüllen. */
async function draw(
  ctx: BotContext,
  guild: Guild,
  g: Giveaway,
  amount: number,
  exclude: string[],
): Promise<string[]> {
  const pool = (await ctx.prisma.giveawayEntry.findMany({ where: { giveawayId: g.id } }))
    .map((e) => e.userId)
    .filter((id) => !exclude.includes(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const winners: string[] = [];
  // Portionsweise: Bei tausenden Teilnahmen müssen nur wenige Mitglieder geladen werden
  for (let i = 0; i < pool.length && winners.length < amount; i += 50) {
    const batch = pool.slice(i, i + 50);
    const members = await guild.members.fetch({ user: batch });
    const levels = g.minLevel
      ? await ctx.prisma.levelMember.findMany({
          where: { guildId: guild.id, userId: { in: batch }, level: { gte: g.minLevel } },
          select: { userId: true },
        })
      : null;
    winners.push(
      ...batch.filter((id) => {
        const member = members.get(id);
        if (!member) return false;
        if (g.requiredRoleId && !member.roles.cache.has(g.requiredRoleId)) return false;
        return !levels || levels.some((l) => l.userId === id);
      }),
    );
  }
  return winners.slice(0, amount);
}

async function congratulate(ctx: BotContext, guild: Guild, g: Giveaway, ids: string[], reroll: boolean) {
  const channel = textChannel(guild, g.channelId);
  if (!channel) throw Object.assign(new Error('Kanal nicht gefunden'), { code: 10003 });
  const prize = g.prize;
  const sent = await channel.send({
    content: ids.length
      ? reroll
        ? t('🎉 Neu ausgelost: {list}! Gewonnen: **{prize}**', { list: mentions(ids), prize })
        : t('🎉 Herzlichen Glückwunsch {list}! Gewonnen: **{prize}**', { list: mentions(ids), prize })
      : t('Das Gewinnspiel **{prize}** ist vorbei, aber niemand konnte ausgelost werden.', { prize }),
    allowedMentions: { users: ids },
    ...(g.messageId && { reply: { messageReference: g.messageId, failIfNotExists: false } }),
  });
  const rt = await ctx.settings.get(guild.id);
  if (!rt.settings.configs.giveaways.dmWinners) return;
  for (const id of ids) {
    const member = guild.members.cache.get(id);
    await member
      ?.send({
        embeds: [
          infoEmbed(
            t('🎉 Du hast auf **{server}** gewonnen: **{prize}**\n{url}', {
              server: guild.name,
              prize,
              url: sent.url,
            }),
          ),
        ],
      })
      .catch(() => undefined); // Direktnachrichten geschlossen
  }
}

async function announce(ctx: BotContext, guild: Guild, g: Giveaway): Promise<void> {
  try {
    await congratulate(ctx, guild, g, g.winnerIds, false);
  } catch (err) {
    if (!isPermanent(err)) throw err; // der nächste Durchlauf versucht es erneut
    ctx.logger.warn({ err, id: g.id, guildId: g.guildId }, 'Ergebnis des Gewinnspiels nicht zustellbar');
  }
  await ctx.prisma.giveaway.update({ where: { id: g.id }, data: { announcedAt: new Date() } });
  await updateMessage(ctx, guild, g.id);
  await notifyDashboard(ctx, g);
}

/** Lost aus und gibt das Ergebnis bekannt. Gewinner stehen fest in der Datenbank, bevor Discord sie erfährt. */
export function endGiveaway(ctx: BotContext, guild: Guild, id: string): Promise<string[]> {
  return queue.run(id, async () => {
    const g = await ctx.prisma.giveaway.findFirst({ where: { id, guildId: guild.id } });
    if (!g) throw new UserError(t('Dieses Gewinnspiel gibt es nicht mehr.'));
    if (g.status === 'RUNNING') {
      const winnerIds = await draw(ctx, guild, g, g.winnerCount, []);
      const { count } = await ctx.prisma.giveaway.updateMany({
        where: { id, status: 'RUNNING' },
        data: { status: 'ENDED', winnerIds, endedAt: new Date() },
      });
      if (!count) throw new UserError(t('Dieses Gewinnspiel ist schon beendet.'));
      await announce(ctx, guild, { ...g, status: 'ENDED', winnerIds });
      return winnerIds;
    }
    if (g.status === 'ENDED' && !g.announcedAt) {
      await announce(ctx, guild, g);
      return g.winnerIds;
    }
    throw new UserError(t('Dieses Gewinnspiel ist schon beendet.'));
  });
}

/** Lost eine weitere Person aus; wer schon gewonnen hat, ist ausgeschlossen. */
export function rerollGiveaway(ctx: BotContext, guild: Guild, id: string): Promise<string> {
  return queue.run(id, async () => {
    const g = await ctx.prisma.giveaway.findFirst({ where: { id, guildId: guild.id } });
    if (g?.status !== 'ENDED') throw new UserError(t('Neu auslosen geht erst nach dem Ende.'));
    const [winner] = await draw(ctx, guild, g, 1, g.winnerIds);
    if (!winner)
      throw new UserError(
        t('Es ist niemand mehr übrig, der die Bedingungen erfüllt und noch nicht gewonnen hat.'),
      );
    const winnerIds = [...g.winnerIds, winner];
    await ctx.prisma.giveaway.update({ where: { id }, data: { winnerIds } });
    const told = await congratulate(ctx, guild, g, [winner], true).then(
      () => true,
      (err: unknown) => {
        ctx.logger.warn({ err, id, guildId: guild.id }, 'Neuauslosung nicht zustellbar');
        return false;
      },
    );
    await updateMessage(ctx, guild, id);
    await notifyDashboard(ctx, g);
    // Die Person steht fest. Ein zweiter Versuch würde jemand anderen ziehen, also den Namen nennen.
    if (!told)
      throw new UserError(
        t('Neu ausgelost wurde {user}, aber ich kann im Kanal nicht schreiben. Sag bitte selbst Bescheid.', {
          user: `<@${winner}>`,
        }),
      );
    return winner;
  });
}

export function cancelGiveaway(ctx: BotContext, guild: Guild, id: string): Promise<void> {
  return queue.run(id, async () => {
    const { count } = await ctx.prisma.giveaway.updateMany({
      where: { id, guildId: guild.id, status: 'RUNNING' },
      data: { status: 'CANCELLED', endedAt: new Date() },
    });
    if (!count) throw new UserError(t('Dieses Gewinnspiel läuft nicht mehr.'));
    await updateMessage(ctx, guild, id);
    await notifyDashboard(ctx, { id, guildId: guild.id });
  });
}

export async function handleGiveawayButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const rt = await ctx.settings.get(i.guildId);
  if (!rt.settings.enabled.giveaways) {
    await i.reply(moduleOffReply(ctx, rt, 'giveaways', i.memberPermissions));
    return;
  }
  const [, action, id = ''] = i.customId.split(':');
  const g = await ctx.prisma.giveaway.findFirst({ where: { id, guildId: i.guildId } });
  if (g?.status !== 'RUNNING' || g.endsAt.getTime() <= Date.now())
    throw new UserError(t('Dieses Gewinnspiel ist schon beendet.'));
  const key = { giveawayId_userId: { giveawayId: g.id, userId: i.user.id } };

  if (action === 'leave') {
    await ctx.prisma.giveawayEntry.deleteMany({ where: { giveawayId: g.id, userId: i.user.id } });
    scheduleCount(ctx, i.guild, g.id);
    await i.update({ embeds: [infoEmbed(t('Du nimmst nicht mehr teil.'))], components: [] });
    return;
  }
  if (await ctx.prisma.giveawayEntry.findUnique({ where: key })) {
    await i.reply({
      embeds: [infoEmbed(t('Du nimmst schon teil. Viel Glück!'))],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`${GIVEAWAY_PREFIX}leave:${g.id}`)
            .setLabel(t('Nicht mehr teilnehmen'))
            .setStyle(ButtonStyle.Secondary),
        ),
      ],
      ephemeral: true,
    });
    return;
  }
  if (g.requiredRoleId && !i.member.roles.cache.has(g.requiredRoleId))
    throw new UserError(
      t('Für dieses Gewinnspiel brauchst du die Rolle {role}.', { role: `<@&${g.requiredRoleId}>` }),
    );
  if (g.minLevel > 0) {
    const level = await ctx.prisma.levelMember.findUnique({
      where: { guildId_userId: { guildId: i.guildId, userId: i.user.id } },
    });
    if ((level?.level ?? 0) < g.minLevel)
      throw new UserError(
        t('Du brauchst mindestens Level {n}. Du hast gerade Level {level}.', {
          n: g.minLevel,
          level: level?.level ?? 0,
        }),
      );
  }
  // Doppelklick: der zweite Eintrag ändert nichts
  await ctx.prisma.giveawayEntry.upsert({
    where: key,
    create: { giveawayId: g.id, userId: i.user.id },
    update: {},
  });
  scheduleCount(ctx, i.guild, g.id);
  await i.reply({ embeds: [okEmbed(t('Du bist dabei. Viel Glück!'))], ephemeral: true });
}

export async function sweepGiveaways(ctx: BotContext): Promise<void> {
  const now = Date.now();
  const due = await ctx.prisma.giveaway.findMany({
    where: {
      guildId: { in: [...ctx.client.guilds.cache.keys()] },
      OR: [
        { status: 'RUNNING', endsAt: { lte: new Date(now) } },
        { status: 'ENDED', announcedAt: null, endedAt: { gt: new Date(now - ANNOUNCE_RETRY_MS) } },
      ],
    },
    select: { id: true, guildId: true },
    take: 100,
  });
  for (const { id, guildId } of due) {
    const guild = ctx.client.guilds.cache.get(guildId);
    if (!guild?.available) continue;
    try {
      const rt = await ctx.settings.get(guildId);
      // Ein ausgeschaltetes Modul beendet Laufendes trotzdem, nur der Notschalter des Betreibers hält es an
      if (rt.settings.platformDisabled.includes('giveaways')) continue;
      await withLocale(rt.settings.configs.general.language, () => endGiveaway(ctx, guild, id));
    } catch (err) {
      if (!(err instanceof UserError)) ctx.logger.warn({ err, id, guildId }, 'Gewinnspiel nicht ausgelost');
    }
  }
}

export function startGiveaways(ctx: BotContext): void {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    void sweepGiveaways(ctx)
      .catch((err: unknown) => ctx.logger.warn({ err }, 'Durchlauf der Gewinnspiele fehlgeschlagen'))
      .finally(() => (running = false));
  }, SWEEP_MS).unref();
}
