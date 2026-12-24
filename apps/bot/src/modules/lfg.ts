import { withLocale } from '@nexora/config';
import type { LfgPost } from '@nexora/database';
import { assertWithinLimit, t, CHANNELS, type DashboardEvent } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits as P,
  escapeMarkdown,
  type ButtonInteraction,
  type ColorResolvable,
  type Guild,
  type GuildMember,
  type GuildTextBasedChannel,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, infoEmbed, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { SerialQueue } from '../lib/serial.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { moduleOffReply } from './module-switch.js';
import {
  LFG_GENERATOR,
  applyRow,
  buildOverwrites,
  deleteTempChannel,
  interfaceMessage,
  sanitizeChannelName,
} from './temp-voice.js';

/** `lfg:join:<ID>`, `lfg:leave:<ID>`, `lfg:close:<ID>` */
export const LFG_PREFIX = 'lfg:';
const SWEEP_MS = 30_000;
/** So lange darf der Sprachkanal nach der ersten Nutzung leer stehen, bevor die Suche endet. */
const EMPTY_MS = 5 * 60_000;
/** Zwischen zwei Rollen-Erwähnungen auf demselben Server. */
const PING_GAP_SECONDS = 600;
const START_GAP_SECONDS = 30;

const queue = new SerialQueue();
const errorCode = (err: unknown) => (err as { code?: number | string }).code;
const isPermission = (err: unknown) => [50001, 50013].includes(errorCode(err) as number);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);
const mentions = (ids: string[]) => ids.map((id) => `<@${id}>`).join(', ');
const plain = (text: string) =>
  escapeMarkdown(text, { maskedLink: true, heading: true, bulletedList: true, numberedList: true });

async function notifyDashboard(ctx: BotContext, p: Pick<LfgPost, 'id' | 'guildId'>): Promise<void> {
  const ev: DashboardEvent = { type: 'lfg.updated', guildId: p.guildId, lfgId: p.id };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev)).catch(() => undefined);
}

function render(rt: GuildRuntime, p: LfgPost) {
  const open = p.closedAt === null;
  const full = p.playerIds.length >= p.slots;
  const lines = [
    p.note && plain(p.note),
    t('**Dabei ({n} von {slots}):** {list}', {
      n: p.playerIds.length,
      slots: p.slots,
      list: mentions(p.playerIds),
    }),
    open && p.voiceChannelId && t('Sprachkanal: {channel}', { channel: `<#${p.voiceChannelId}>` }),
    open
      ? full
        ? t('Die Gruppe ist voll.')
        : t('Offen bis {date}', { date: `<t:${unix(p.expiresAt)}:t>` })
      : t('Diese Suche ist beendet.'),
  ].filter(Boolean);
  const button = (action: string, label: string, style: ButtonStyle) =>
    new ButtonBuilder().setCustomId(`${LFG_PREFIX}${action}:${p.id}`).setLabel(label).setStyle(style);
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(open ? (rt.settings.configs.general.embedColor as ColorResolvable) : COLORS.muted)
        .setTitle(`🎮 ${plain(p.game)}`)
        .setDescription(lines.join('\n\n')),
    ],
    components: open
      ? [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            button('join', t('Beitreten'), ButtonStyle.Success).setDisabled(full),
            button('leave', t('Verlassen'), ButtonStyle.Secondary),
            button('close', t('Beenden'), ButtonStyle.Danger),
          ),
        ]
      : [],
    allowedMentions: { parse: [] },
  };
}

const textChannel = (guild: Guild, id: string): GuildTextBasedChannel | null => {
  const channel = guild.channels.cache.get(id);
  return channel?.isTextBased() ? channel : null;
};

/** Thread-Kanäle liegen nicht immer im Zwischenspeicher. */
async function fetchTextChannel(guild: Guild, id: string): Promise<GuildTextBasedChannel | null> {
  const known = textChannel(guild, id);
  if (known) return known;
  const channel = await guild.channels.fetch(id).catch(() => null);
  return channel?.isTextBased() ? channel : null;
}

async function updateMessage(ctx: BotContext, guild: Guild, p: LfgPost): Promise<void> {
  if (!p.messageId) return;
  const channel = await fetchTextChannel(guild, p.channelId);
  await channel?.messages
    .edit(p.messageId, render(await ctx.settings.get(guild.id), p))
    .catch((err: unknown) => ctx.logger.debug({ err, id: p.id }, 'Mitspielersuche nicht aktualisiert'));
}

/* ------------------------------------------------------------------ Starten */

async function createVoice(
  ctx: BotContext,
  guild: Guild,
  rt: GuildRuntime,
  p: LfgPost,
  fallbackParent: string | null,
): Promise<string> {
  const { lfg, tempChannels } = rt.settings.configs;
  const wanted = lfg.voiceCategoryId ? guild.channels.cache.get(lfg.voiceCategoryId) : null;
  const parentId = wanted?.type === ChannelType.GuildCategory ? wanted.id : fallbackParent;
  const access = {
    ownerId: p.hostId,
    locked: lfg.playersOnly,
    hidden: false,
    trustedIds: [] as string[],
    blockedIds: [] as string[],
  };
  const voice = await guild.channels.create({
    name: sanitizeChannelName(`🎮 ${p.game}`, tempChannels.blockedNameWords),
    type: ChannelType.GuildVoice,
    parent: parentId,
    userLimit: p.slots,
    permissionOverwrites: buildOverwrites(guild, access, {
      parentId,
      ownerCanManage: false,
      botId: ctx.client.user!.id,
    }),
    reason: t('Mitspielersuche'),
  });
  try {
    await ctx.prisma.tempChannel.create({
      data: { channelId: voice.id, guildId: guild.id, generatorId: LFG_GENERATOR, ...access },
    });
    await ctx.prisma.lfgPost.update({ where: { id: p.id }, data: { voiceChannelId: voice.id } });
  } catch (err) {
    await deleteTempChannel(ctx, guild, voice.id);
    throw err;
  }
  // Ohne Temp Voice würden die Knöpfe nur eine Absage zeigen
  if (rt.settings.enabled.tempChannels)
    await voice
      .send({ ...interfaceMessage(), allowedMentions: { parse: [] } })
      .catch((err: unknown) => ctx.logger.debug({ err }, 'Steuerung nicht gesendet'));
  return voice.id;
}

export interface LfgInput {
  game: string;
  slots: number;
  note: string | null;
  voice: boolean;
}
export type LfgStarted =
  | { existing: LfgPost }
  | { existing: null; url: string; voiceChannelId: string | null; voiceFailed: boolean };

export function startSearch(
  ctx: BotContext,
  member: GuildMember,
  here: GuildTextBasedChannel,
  input: LfgInput,
): Promise<LfgStarted> {
  const { guild } = member;
  // Nacheinander, damit zwei gleichzeitige Starts das Limit nicht umgehen
  return queue.run(`start:${guild.id}`, async () => {
    const rt = await ctx.settings.get(guild.id);
    const { lfg: cfg, tempChannels } = rt.settings.configs;
    const existing = await ctx.prisma.lfgPost.findFirst({
      where: { guildId: guild.id, hostId: member.id, closedAt: null },
    });
    if (existing) return { existing };
    const active = await ctx.prisma.lfgPost.count({ where: { guildId: guild.id, closedAt: null } });
    assertWithinLimit(rt.entitlements, 'lfg.active', active);

    const game = sanitizeChannelName(input.game, tempChannels.blockedNameWords).slice(0, 60);
    const note = input.note?.trim() || null;
    if (note && tempChannels.blockedNameWords.some((w) => note.toLowerCase().includes(w.toLowerCase())))
      throw new UserError(t('Dein Text enthält ein nicht erlaubtes Wort.'));
    const channel = cfg.channelId ? textChannel(guild, cfg.channelId) : here;
    if (!channel) throw new UserError(t('Den Kanal für Mitspielersuchen gibt es nicht mehr.'));
    const cooldown = `nexora:lfg:cd:${guild.id}:${member.id}`;
    if (!(await ctx.redis.set(cooldown, '1', 'EX', START_GAP_SECONDS, 'NX')))
      throw new UserError(t('Warte kurz, bevor du die nächste Suche startest.'));

    let post = await ctx.prisma.lfgPost.create({
      data: {
        guildId: guild.id,
        channelId: channel.id,
        hostId: member.id,
        game,
        note,
        slots: input.slots,
        playerIds: [member.id],
        expiresAt: new Date(Date.now() + cfg.expireMinutes * 60_000),
      },
    });
    let voiceFailed = false;
    if (cfg.createVoice && input.voice) {
      const parentId = channel.isThread() ? (channel.parent?.parentId ?? null) : channel.parentId;
      const voiceChannelId = await createVoice(ctx, guild, rt, post, parentId).catch((err: unknown) => {
        ctx.logger.warn({ err, guildId: guild.id }, 'Sprachkanal der Mitspielersuche nicht angelegt');
        return null;
      });
      voiceFailed = voiceChannelId === null;
      post = { ...post, voiceChannelId };
    }
    try {
      const role = cfg.pingRoleId ? guild.roles.cache.get(cfg.pingRoleId) : null;
      const ping =
        role &&
        (await ctx.redis.set(`nexora:lfg:ping:${guild.id}`, '1', 'EX', PING_GAP_SECONDS, 'NX')) === 'OK';
      const message = await channel.send({
        ...render(rt, post),
        ...(ping && { content: `<@&${role.id}>`, allowedMentions: { roles: [role.id] } }),
      });
      await ctx.prisma.lfgPost.update({ where: { id: post.id }, data: { messageId: message.id } });
      await notifyDashboard(ctx, post);
      return { existing: null, url: message.url, voiceChannelId: post.voiceChannelId, voiceFailed };
    } catch (err) {
      // Erst die Suche löschen, dann den Kanal: Sonst hielte die Suche ihn für noch gebraucht
      await ctx.prisma.lfgPost.deleteMany({ where: { id: post.id } }).catch(() => undefined);
      if (post.voiceChannelId) await deleteTempChannel(ctx, guild, post.voiceChannelId);
      if (isPermission(err))
        throw new UserError(
          t('Mir fehlen in {channel} Rechte: Kanal ansehen, Nachrichten senden und Links einbetten.', {
            channel: `<#${channel.id}>`,
          }),
        );
      throw err;
    }
  });
}

/* ------------------------------------------------------------------ Beenden */

/** Beendet die Suche. Der Sprachkanal bleibt, solange noch jemand darin ist. */
async function close(ctx: BotContext, guild: Guild, id: string): Promise<LfgPost | null> {
  const { count } = await ctx.prisma.lfgPost.updateMany({
    where: { id, guildId: guild.id, closedAt: null },
    data: { closedAt: new Date() },
  });
  if (!count) return null;
  const post = (await ctx.prisma.lfgPost.findUnique({ where: { id } }))!;
  const voice = post.voiceChannelId ? guild.channels.cache.get(post.voiceChannelId) : null;
  if (voice?.isVoiceBased() && !voice.members.some((m) => !m.user.bot))
    await deleteTempChannel(ctx, guild, voice.id);
  await notifyDashboard(ctx, post);
  return post;
}

export function closeLfg(ctx: BotContext, guild: Guild, id: string): Promise<void> {
  return queue.run(id, async () => {
    const post = await close(ctx, guild, id);
    if (!post) throw new UserError(t('Diese Suche ist schon beendet.'));
    await updateMessage(ctx, guild, post);
  });
}

/* ------------------------------------------------------------------ Knöpfe */

/** Gibt einer Person Zugang zum gesperrten Sprachkanal oder nimmt ihn zurück. */
function syncAccess(ctx: BotContext, guild: Guild, p: LfgPost, userId: string, allow: boolean): void {
  const channelId = p.voiceChannelId;
  if (!channelId) return;
  void queue
    .run(`voice:${channelId}`, async () => {
      const row = await ctx.prisma.tempChannel.findUnique({ where: { channelId } });
      const voice = guild.channels.cache.get(channelId);
      if (!row?.locked || !voice?.isVoiceBased()) return;
      const others = row.trustedIds.filter((id) => id !== userId);
      const updated = await ctx.prisma.tempChannel.update({
        where: { channelId },
        data: { trustedIds: allow ? [...others, userId] : others },
      });
      const rt = await ctx.settings.get(guild.id);
      await applyRow(ctx, voice, updated, rt.settings.configs.tempChannels, t('Mitspielersuche'));
    })
    .catch((err: unknown) => ctx.logger.warn({ err, channelId }, 'Zugang zum Sprachkanal nicht geändert'));
}

async function announceFull(ctx: BotContext, guild: Guild, p: LfgPost): Promise<void> {
  const { count } = await ctx.prisma.lfgPost.updateMany({
    where: { id: p.id, notifiedAt: null },
    data: { notifiedAt: new Date() },
  });
  if (!count) return;
  const channel = await fetchTextChannel(guild, p.channelId);
  const params = { list: mentions(p.playerIds), game: plain(p.game) };
  await channel
    ?.send({
      content: p.voiceChannelId
        ? t('🎮 Eure Gruppe für **{game}** ist voll: {list}. Treffpunkt: {channel}', {
            ...params,
            channel: `<#${p.voiceChannelId}>`,
          })
        : t('🎮 Eure Gruppe für **{game}** ist voll: {list}', params),
      allowedMentions: { users: p.playerIds },
      ...(p.messageId && { reply: { messageReference: p.messageId, failIfNotExists: false } }),
    })
    .catch((err: unknown) => ctx.logger.debug({ err, id: p.id }, 'Volle Gruppe nicht gemeldet'));
}

export async function handleLfgButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const rt = await ctx.settings.get(i.guildId);
  const [, action, id = ''] = i.customId.split(':');
  if (!rt.settings.enabled.lfg && action !== 'close') {
    await i.reply(moduleOffReply(ctx, rt, 'lfg', i.memberPermissions));
    return;
  }
  await queue.run(id, async () => {
    const post = await ctx.prisma.lfgPost.findFirst({ where: { id, guildId: i.guildId } });
    if (!post || post.closedAt) throw new UserError(t('Diese Suche ist schon beendet.'));
    const me = i.user.id;

    if (action === 'close') {
      if (post.hostId !== me && !i.memberPermissions.has(P.ManageMessages))
        throw new UserError(t('Beenden kann nur, wer die Suche gestartet hat, oder das Team.'));
      // Kanal löschen und Nachricht ändern dauert länger, als Discord auf eine Antwort wartet
      await i.deferUpdate();
      const closed = await close(ctx, i.guild, id);
      if (i.message.id === post.messageId) await i.editReply(render(rt, closed ?? post));
      else {
        if (closed) await updateMessage(ctx, i.guild, closed);
        await i.editReply({ embeds: [okEmbed(t('Deine alte Suche ist beendet.'))], components: [] });
      }
      return;
    }

    const inside = post.playerIds.includes(me);
    if (action === 'join') {
      if (inside) {
        await i.reply({ embeds: [infoEmbed(t('Du bist schon dabei.'))], ephemeral: true });
        return;
      }
      if (post.playerIds.length >= post.slots) throw new UserError(t('Die Gruppe ist voll.'));
    } else {
      if (post.hostId === me)
        throw new UserError(t('Du hast diese Suche gestartet. Mit „Beenden“ schließt du sie für alle.'));
      if (!inside) throw new UserError(t('Du bist nicht in dieser Gruppe.'));
    }
    const joined = action === 'join';
    const updated = await ctx.prisma.lfgPost.update({
      where: { id },
      data: { playerIds: joined ? [...post.playerIds, me] : post.playerIds.filter((x) => x !== me) },
    });
    await i.update(render(rt, updated));
    syncAccess(ctx, i.guild, updated, me, joined);
    if (joined && updated.playerIds.length >= updated.slots) await announceFull(ctx, i.guild, updated);
    await notifyDashboard(ctx, updated);
  });
}

/* ------------------------------------------------------------------ Aufräumen */

/** Der Sprachkanal wurde von Hand gelöscht: Die Suche läuft ohne ihn weiter. */
export async function handleLfgVoiceDeleted(ctx: BotContext, guild: Guild, channelId: string): Promise<void> {
  const post = await ctx.prisma.lfgPost.findUnique({ where: { voiceChannelId: channelId } });
  if (!post || post.closedAt) return;
  await queue.run(post.id, async () => {
    const { count } = await ctx.prisma.lfgPost.updateMany({
      where: { id: post.id, closedAt: null },
      data: { voiceChannelId: null, emptySince: null },
    });
    const now = count && (await ctx.prisma.lfgPost.findUnique({ where: { id: post.id } }));
    if (now) await updateMessage(ctx, guild, now);
  });
}

export async function sweepLfg(ctx: BotContext): Promise<void> {
  const now = Date.now();
  const due = await ctx.prisma.lfgPost.findMany({
    where: {
      guildId: { in: [...ctx.client.guilds.cache.keys()] },
      closedAt: null,
      OR: [{ expiresAt: { lte: new Date(now) } }, { emptySince: { lte: new Date(now - EMPTY_MS) } }],
    },
    take: 100,
  });
  for (const p of due) {
    const guild = ctx.client.guilds.cache.get(p.guildId);
    if (!guild?.available) continue;
    try {
      const rt = await ctx.settings.get(p.guildId);
      if (rt.settings.platformDisabled.includes('lfg')) continue;
      if (p.expiresAt.getTime() > now) {
        const voice = p.voiceChannelId ? guild.channels.cache.get(p.voiceChannelId) : null;
        if (voice?.isVoiceBased() && voice.members.some((m) => !m.user.bot)) {
          await ctx.prisma.lfgPost.update({ where: { id: p.id }, data: { emptySince: null } });
          continue;
        }
      }
      await withLocale(rt.settings.configs.general.language, () => closeLfg(ctx, guild, p.id));
    } catch (err) {
      if (!(err instanceof UserError)) ctx.logger.warn({ err, id: p.id }, 'Mitspielersuche nicht beendet');
    }
  }
}

export function startLfg(ctx: BotContext): void {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    void sweepLfg(ctx)
      .catch((err: unknown) => ctx.logger.warn({ err }, 'Durchlauf der Mitspielersuche fehlgeschlagen'))
      .finally(() => (running = false));
  }, SWEEP_MS).unref();
}
