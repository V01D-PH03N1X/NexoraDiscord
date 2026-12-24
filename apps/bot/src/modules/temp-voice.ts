import type { TempChannel } from '@nexora/database';
import { t, renderTagScript, type ModuleConfig } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  ModalBuilder,
  OverwriteType,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  type ButtonInteraction,
  type Guild,
  type GuildMember,
  type ModalSubmitInteraction,
  type OverwriteResolvable,
  type StringSelectMenuInteraction,
  type UserSelectMenuInteraction,
  type VoiceBasedChannel,
  type VoiceState,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { incShardMetric } from '../lib/metrics.js';
import { buildTagContext } from '../lib/tag-context.js';

/*
 * Temp Voice: Join-to-Create-Sprachkanäle, die ihre Besitzer selbst steuern –
 * über ein Interface mit Buttons (im Sprachkanal-Chat oder einem zentralen Kanal) und /voice.
 * Der Zustand (Sperre, Sichtbarkeit, Vertraute, Blockierte) liegt in der Datenbank;
 * die Kanalrechte werden bei jeder Änderung vollständig daraus neu berechnet.
 */

type TempConfig = ModuleConfig<'tempChannels'>;
type Generator = TempConfig['generators'][number];

const MAX_LIST = 50;
const P = PermissionFlagsBits;

export const VOICE_REGIONS: { value: string; label: string }[] = [
  { value: 'auto', label: 'Automatisch' },
  { value: 'rotterdam', label: 'Europa (Rotterdam)' },
  { value: 'us-east', label: 'USA Ost' },
  { value: 'us-central', label: 'USA Mitte' },
  { value: 'us-west', label: 'USA West' },
  { value: 'us-south', label: 'USA Süd' },
  { value: 'brazil', label: 'Brasilien' },
  { value: 'india', label: 'Indien' },
  { value: 'japan', label: 'Japan' },
  { value: 'hongkong', label: 'Hongkong' },
  { value: 'singapore', label: 'Singapur' },
  { value: 'southafrica', label: 'Südafrika' },
  { value: 'sydney', label: 'Sydney' },
];

/** `generatorId` der Sprachkanäle, die zu einer Mitspielersuche gehören. */
export const LFG_GENERATOR = 'lfg';

export class TempVoiceError extends UserError {}

/* ------------------------------------------------------------------ Rechte */

/**
 * Baut die vollständigen Kanalrechte: Rechte der Kategorie als Basis, dann Sperre/Sichtbarkeit,
 * Besitzer, Vertraute, Blockierte und der Bot selbst (damit er den Kanal weiter verwalten kann).
 */
export function buildOverwrites(
  guild: Guild,
  row: Pick<TempChannel, 'ownerId' | 'locked' | 'hidden' | 'trustedIds' | 'blockedIds'>,
  opts: { parentId: string | null; ownerCanManage: boolean; botId: string },
): OverwriteResolvable[] {
  const map = new Map<string, { id: string; type: OverwriteType; allow: bigint; deny: bigint }>();
  const parent = opts.parentId ? guild.channels.cache.get(opts.parentId) : null;
  if (parent && 'permissionOverwrites' in parent) {
    for (const o of parent.permissionOverwrites.cache.values())
      map.set(o.id, { id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield });
  }
  const everyoneId = guild.roles.everyone.id;
  const restrict = (row.locked ? P.Connect : 0n) | (row.hidden ? P.ViewChannel : 0n);
  if (restrict) {
    // Rollen, die laut Kategorie verbinden/sehen dürften, verlieren das bei Sperre/Versteck.
    for (const o of map.values()) if (o.type === OverwriteType.Role) o.allow &= ~restrict;
    const e = map.get(everyoneId) ?? { id: everyoneId, type: OverwriteType.Role, allow: 0n, deny: 0n };
    e.deny |= restrict;
    e.allow &= ~restrict;
    map.set(everyoneId, e);
  }
  const setMember = (id: string, allow: bigint, deny: bigint) =>
    map.set(id, { id, type: OverwriteType.Member, allow, deny });
  for (const id of row.trustedIds) setMember(id, P.ViewChannel | P.Connect, 0n);
  for (const id of row.blockedIds) setMember(id, 0n, P.ViewChannel | P.Connect);
  setMember(
    row.ownerId,
    P.ViewChannel |
      P.Connect |
      P.Speak |
      (opts.ownerCanManage ? P.ManageChannels | P.MoveMembers | P.MuteMembers | P.DeafenMembers : 0n),
    0n,
  );
  setMember(
    opts.botId,
    P.ViewChannel |
      P.Connect |
      P.ManageChannels |
      P.MoveMembers |
      P.SendMessages |
      P.EmbedLinks |
      P.ReadMessageHistory,
    0n,
  );
  return [...map.values()];
}

/** Rechte des Warteraums: alle dürfen beitreten, aber nicht sprechen; Blockierte bleiben draußen. */
export function buildWaitingRoomOverwrites(
  guild: Guild,
  row: Pick<TempChannel, 'ownerId' | 'blockedIds'>,
  opts: { parentId: string | null; botId: string },
): OverwriteResolvable[] {
  const map = new Map<string, { id: string; type: OverwriteType; allow: bigint; deny: bigint }>();
  const parent = opts.parentId ? guild.channels.cache.get(opts.parentId) : null;
  if (parent && 'permissionOverwrites' in parent) {
    for (const o of parent.permissionOverwrites.cache.values())
      map.set(o.id, { id: o.id, type: o.type, allow: o.allow.bitfield & ~P.Speak, deny: o.deny.bitfield });
  }
  const everyoneId = guild.roles.everyone.id;
  const e = map.get(everyoneId) ?? { id: everyoneId, type: OverwriteType.Role, allow: 0n, deny: 0n };
  e.deny |= P.Speak | P.SendMessages;
  map.set(everyoneId, e);
  for (const id of row.blockedIds)
    map.set(id, { id, type: OverwriteType.Member, allow: 0n, deny: P.ViewChannel | P.Connect });
  map.set(opts.botId, {
    id: opts.botId,
    type: OverwriteType.Member,
    allow: P.ViewChannel | P.Connect | P.ManageChannels | P.MoveMembers,
    deny: 0n,
  });
  return [...map.values()];
}

/* ------------------------------------------------------------------ Hilfen */

const locks = new Set<string>();
const renameLog = new Map<string, number[]>();

/** Discord erlaubt nur 2 Umbenennungen pro Kanal in 10 Minuten; darüber würde die Anfrage minutenlang hängen. */
function checkRenameLimit(channelId: string): void {
  const now = Date.now();
  const recent = (renameLog.get(channelId) ?? []).filter((item) => now - item < 10 * 60_000);
  if (recent.length >= 2) {
    const wait = Math.ceil((10 * 60_000 - (now - recent[0]!)) / 60_000);
    throw new TempVoiceError(
      t('Discord erlaubt nur 2 Umbenennungen in 10 Minuten. Versuche es in ca. {wait} Min. erneut.', {
        wait,
      }),
    );
  }
  recent.push(now);
  renameLog.set(channelId, recent);
}

export function sanitizeChannelName(raw: string, blockedWords: string[]): string {
  const name = raw
    .replace(/[\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (!name) throw new TempVoiceError(t('Der Name darf nicht leer sein.'));
  const lower = name.toLowerCase();
  const hit = blockedWords.find((w) => lower.includes(w.toLowerCase()));
  if (hit) throw new TempVoiceError(t('Der Name enthält ein nicht erlaubtes Wort.'));
  return name;
}

const humans = (ch: VoiceBasedChannel) => ch.members.filter((m) => !m.user.bot);

function isManager(member: GuildMember, cfg: TempConfig): boolean {
  return (
    member.permissions.has(P.ManageChannels) || cfg.managerRoleIds.some((r) => member.roles.cache.has(r))
  );
}

async function savePreference(
  ctx: BotContext,
  cfg: TempConfig,
  row: TempChannel,
  channel: VoiceBasedChannel,
): Promise<void> {
  // Kanäle der Mitspielersuche heißen nach dem Spiel, das soll keine Vorliebe werden
  if (!cfg.rememberSettings || row.generatorId === LFG_GENERATOR) return;
  const data = {
    name: channel.name,
    userLimit: channel.userLimit,
    locked: row.locked,
    hidden: row.hidden,
    region: channel.rtcRegion,
    waitingRoom: row.waitingRoomId !== null,
    trustedIds: row.trustedIds,
    blockedIds: row.blockedIds,
  };
  await ctx.prisma.tempVoicePreference
    .upsert({
      where: { guildId_userId: { guildId: row.guildId, userId: row.ownerId } },
      create: { guildId: row.guildId, userId: row.ownerId, ...data },
      update: data,
    })
    .catch((err) => ctx.logger.warn({ err }, 'Temp-Voice-Einstellungen nicht gespeichert'));
}

export async function applyRow(
  ctx: BotContext,
  channel: VoiceBasedChannel,
  row: TempChannel,
  cfg: TempConfig,
  reason: string,
): Promise<void> {
  const gen = cfg.generators.find((g) => g.id === row.generatorId);
  await channel.permissionOverwrites.set(
    buildOverwrites(channel.guild, row, {
      parentId: channel.parentId,
      ownerCanManage: gen?.ownerCanManage ?? false,
      botId: ctx.client.user!.id,
    }),
    reason,
  );
  const room = row.waitingRoomId ? channel.guild.channels.cache.get(row.waitingRoomId) : null;
  if (room?.isVoiceBased())
    await room.permissionOverwrites
      .set(
        buildWaitingRoomOverwrites(channel.guild, row, {
          parentId: channel.parentId,
          botId: ctx.client.user!.id,
        }),
        reason,
      )
      .catch(() => undefined);
}

async function createWaitingRoom(
  ctx: BotContext,
  channel: VoiceBasedChannel,
  row: TempChannel,
): Promise<string> {
  const room = await channel.guild.channels.create({
    name: t('⏳ Warteraum · {name}', { name: channel.name }).slice(0, 100),
    type: ChannelType.GuildVoice,
    parent: channel.parentId,
    permissionOverwrites: buildWaitingRoomOverwrites(channel.guild, row, {
      parentId: channel.parentId,
      botId: ctx.client.user!.id,
    }),
    reason: t('Temp Voice: Warteraum'),
  });
  // Direkt unter den Kanal sortieren
  await room.setPosition(channel.position + 1).catch(() => undefined);
  return room.id;
}

/** Wird ein temporärer Kanal oder sein Warteraum manuell gelöscht, den Zustand bereinigen. */
export async function handleTempChannelDeleted(
  ctx: BotContext,
  guild: Guild,
  channelId: string,
): Promise<void> {
  const row = await ctx.prisma.tempChannel.findUnique({ where: { channelId } });
  if (row) {
    await ctx.prisma.tempChannel.deleteMany({ where: { channelId } });
    if (row.waitingRoomId) await guild.channels.delete(row.waitingRoomId).catch(() => undefined);
    if (row.textChannelId) await guild.channels.delete(row.textChannelId).catch(() => undefined);
    return;
  }
  await ctx.prisma.tempChannel.updateMany({
    where: { waitingRoomId: channelId },
    data: { waitingRoomId: null },
  });
}

/* ------------------------------------------------------------------ Interface */

export function interfaceMessage(): {
  embeds: EmbedBuilder[];
  components: ActionRowBuilder<ButtonBuilder>[];
} {
  const embed = new EmbedBuilder()
    .setColor(COLORS.brand)
    .setTitle(t('🎛️ Sprachkanal steuern'))
    .setDescription(
      [
        t(
          'Mit diesen Buttons verwaltest du **deinen** temporären Sprachkanal. Du musst dich darin befinden.',
        ),
        '',
        t(
          '✏️ **Name** · 👥 **Limit** · 🔒 **Privatsphäre** (sperren, verstecken, Warteraum) · 🌐 **Region** · ℹ️ **Info**',
        ),
        t('✅ **Vertrauen** – darf trotz Sperre beitreten · ❎ **Entziehen**'),
        t(
          '📨 **Einladen** – vertrauen und per DM einladen · 👢 **Rauswerfen** · ⛔ **Blockieren** · 🔓 **Entblocken**',
        ),
        t('👑 **Übernehmen**, wenn der Besitzer weg ist · 🔁 **Übertragen** · 🗑️ **Löschen**'),
      ].join('\n'),
    );
  const b = (id: string, label: string, emoji: string, style = ButtonStyle.Secondary) =>
    new ButtonBuilder().setCustomId(`tv:b:${id}`).setLabel(label).setEmoji(emoji).setStyle(style);
  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        b('name', 'Name', '✏️'),
        b('limit', 'Limit', '👥'),
        b('privacy', t('Privatsphäre'), '🔒'),
        b('region', 'Region', '🌐'),
        b('info', 'Info', 'ℹ️'),
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        b('trust', 'Vertrauen', '✅'),
        b('untrust', 'Entziehen', '❎'),
        b('invite', 'Einladen', '📨'),
        b('kick', 'Rauswerfen', '👢'),
        b('block', 'Blockieren', '⛔'),
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        b('unblock', 'Entblocken', '🔓'),
        b('claim', t('Übernehmen'), '👑'),
        b('transfer', t('Übertragen'), '🔁'),
        b('delete', t('Löschen'), '🗑️', ButtonStyle.Danger),
      ),
    ],
  };
}

/** Sendet das zentrale Interface in einen Textkanal (Dashboard → Bridge). */
export async function sendInterface(
  guild: Guild,
  channelId: string,
): Promise<{ messageId: string; url: string }> {
  const ch = guild.channels.cache.get(channelId);
  if (!ch?.isTextBased()) throw new Error(t('Kanal nicht gefunden'));
  const msg = await ch.send({ ...interfaceMessage(), allowedMentions: { parse: [] } });
  return { messageId: msg.id, url: msg.url };
}

/* ------------------------------------------------------------------ Kanal erstellen / aufräumen */

async function createTempChannel(
  ctx: BotContext,
  cfg: TempConfig,
  generator: Generator,
  member: GuildMember,
  lobby: VoiceBasedChannel,
): Promise<void> {
  const guild = member.guild;
  const pref = cfg.rememberSettings
    ? await ctx.prisma.tempVoicePreference.findUnique({
        where: { guildId_userId: { guildId: guild.id, userId: member.id } },
      })
    : null;

  let name =
    renderTagScript(
      t(generator.nameTemplate),
      buildTagContext({ guild, user: member.user, member }),
    ).output.slice(0, 100) || t('{displayName}s Kanal', { displayName: member.displayName });
  if (pref?.name) {
    try {
      name = sanitizeChannelName(pref.name, cfg.blockedNameWords);
    } catch {
      /* gespeicherter Name inzwischen verboten → Vorlage */
    }
  }
  const row = {
    ownerId: member.id,
    locked: pref ? pref.locked : generator.privacy !== 'open',
    hidden: pref ? pref.hidden : generator.privacy === 'hidden',
    trustedIds: (pref?.trustedIds ?? []).slice(0, MAX_LIST),
    blockedIds: (pref?.blockedIds ?? []).filter((id) => id !== member.id).slice(0, MAX_LIST),
  };
  const parentId = generator.categoryId ?? lobby.parentId ?? null;
  const maxBitrate = guild.maximumBitrate;
  const voice = await guild.channels.create({
    name,
    type: ChannelType.GuildVoice,
    parent: parentId,
    userLimit: pref?.userLimit ?? generator.userLimit,
    bitrate: generator.bitrate ? Math.min(generator.bitrate * 1000, maxBitrate) : undefined,
    rtcRegion: pref?.region ?? undefined,
    permissionOverwrites: buildOverwrites(guild, row, {
      parentId,
      ownerCanManage: generator.ownerCanManage,
      botId: ctx.client.user!.id,
    }),
    reason: t('Temporärer Kanal für {tag}', { tag: member.user.tag }),
  });

  let textChannelId: string | null = null;
  if (generator.createTextChannel) {
    const text = await guild.channels
      .create({
        name: name.toLowerCase().replace(/\s+/g, '-').slice(0, 90),
        type: ChannelType.GuildText,
        parent: parentId,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
          { id: member.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages] },
          {
            id: ctx.client.user!.id,
            type: OverwriteType.Member,
            allow: [P.ViewChannel, P.ManageChannels, P.SendMessages],
          },
        ],
      })
      .catch(() => null);
    textChannelId = text?.id ?? null;
  }

  incShardMetric(ctx.redis, guild.shardId, 'temp_channels_created');
  const created = await ctx.prisma.tempChannel.create({
    data: { channelId: voice.id, guildId: guild.id, generatorId: generator.id, textChannelId, ...row },
  });
  const moved = await member.voice.setChannel(voice).then(
    () => true,
    () => false,
  );
  if (!moved) {
    // Mitglied hat die Lobby schon wieder verlassen
    await deleteTempChannel(ctx, guild, voice.id);
    return;
  }
  if (generator.sendInterface) {
    await voice
      .send({
        content: t('<@{id}>, das ist dein Kanal.', { id: member.id }),
        ...interfaceMessage(),
        allowedMentions: { users: [member.id] },
      })
      .catch(() => undefined);
  }
  if (pref?.waitingRoom && cfg.allowWaitingRoom) {
    const waitingRoomId = await createWaitingRoom(ctx, voice, created).catch(() => null);
    if (waitingRoomId)
      await ctx.prisma.tempChannel.update({ where: { channelId: voice.id }, data: { waitingRoomId } });
  }
}

const openSearch = (row: TempChannel) => ({ voiceChannelId: row.channelId, closedAt: null });

export async function deleteTempChannel(ctx: BotContext, guild: Guild, channelId: string): Promise<void> {
  const row = await ctx.prisma.tempChannel.findUnique({ where: { channelId } });
  await ctx.prisma.tempChannel.deleteMany({ where: { channelId } });
  await guild.channels.delete(channelId, t('Temporärer Kanal leer')).catch(() => undefined);
  if (row?.textChannelId) await guild.channels.delete(row.textChannelId).catch(() => undefined);
  if (row?.waitingRoomId)
    await guild.channels.delete(row.waitingRoomId, t('Temporärer Kanal geschlossen')).catch(() => undefined);
  renameLog.delete(channelId);
}

/** Beim Start: verwaiste Einträge und leere Kanäle aus der Zeit, in der der Bot offline war, aufräumen. */
export async function cleanupTempChannels(ctx: BotContext, guildIds: string[]): Promise<void> {
  if (guildIds.length === 0) return;
  const rows = await ctx.prisma.tempChannel.findMany({ where: { guildId: { in: guildIds } } });
  for (const r of rows) {
    const guild = ctx.client.guilds.cache.get(r.guildId);
    const ch = guild?.channels.cache.get(r.channelId);
    if (!guild) continue;
    if (!ch?.isVoiceBased()) await handleTempChannelDeleted(ctx, guild, r.channelId);
    else if (humans(ch).size === 0) {
      // Zu einer offenen Mitspielersuche gehört der Kanal, bevor jemand darin war
      if (r.generatorId === LFG_GENERATOR && (await ctx.prisma.lfgPost.count({ where: openSearch(r) })))
        continue;
      await deleteTempChannel(ctx, guild, r.channelId);
    }
  }
}

export async function handleTempVoiceState(
  ctx: BotContext,
  oldState: VoiceState,
  newState: VoiceState,
): Promise<void> {
  if (oldState.channelId === newState.channelId) return;
  const guild = newState.guild;
  const rt = await ctx.settings.get(guild.id);
  const cfg = rt.settings.configs.tempChannels;

  // Verlassen: leeren Kanal löschen bzw. Besitz weitergeben
  if (oldState.channelId && oldState.channel) {
    const row = await ctx.prisma.tempChannel.findUnique({ where: { channelId: oldState.channelId } });
    if (row) {
      const left = humans(oldState.channel);
      if (left.size === 0) {
        // Bei einer offenen Mitspielersuche entscheidet deren Durchlauf nach einer kurzen Frist
        const kept =
          row.generatorId === LFG_GENERATOR &&
          (await ctx.prisma.lfgPost.updateMany({ where: openSearch(row), data: { emptySince: new Date() } }))
            .count > 0;
        if (!kept) await deleteTempChannel(ctx, guild, row.channelId);
      }
      if (left.size > 0 && row.ownerId === oldState.id && cfg.transferOnOwnerLeave) {
        const next = left.first()!;
        const updated = await ctx.prisma.tempChannel.update({
          where: { channelId: row.channelId },
          data: { ownerId: next.id, blockedIds: row.blockedIds.filter((id) => id !== next.id) },
        });
        await applyRow(ctx, oldState.channel, updated, cfg, t('Besitz automatisch übertragen')).catch(
          () => undefined,
        );
        await oldState.channel
          .send({
            content: t('👑 <@{id}> ist jetzt Besitzer dieses Kanals.', { id: next.id }),
            allowedMentions: { users: [next.id] },
          })
          .catch(() => undefined);
      }
    }
  }

  if (!rt.settings.enabled.tempChannels || !newState.channelId || !newState.channel || !newState.member)
    return;
  if (!newState.member.user.bot) {
    const waitingFor = await ctx.prisma.tempChannel.findUnique({
      where: { waitingRoomId: newState.channelId },
    });
    if (waitingFor) return requestEntry(ctx, guild, waitingFor, newState.member);
  }
  const generator = cfg.generators.find((g) => g.lobbyChannelId === newState.channelId);
  if (!generator || newState.member.user.bot) return;

  const key = `${guild.id}:${newState.member.id}`;
  if (locks.has(key)) return;
  locks.add(key);
  try {
    // Ein Kanal pro Mitglied und Generator: zurück in den bestehenden Kanal verschieben
    const existing = await ctx.prisma.tempChannel.findFirst({
      where: { guildId: guild.id, ownerId: newState.member.id, generatorId: generator.id },
    });
    if (existing) {
      const ch = guild.channels.cache.get(existing.channelId);
      if (ch?.isVoiceBased()) {
        await newState.member.voice.setChannel(ch).catch(() => undefined);
        return;
      }
      await ctx.prisma.tempChannel.deleteMany({ where: { channelId: existing.channelId } });
    }
    await createTempChannel(ctx, cfg, generator, newState.member, newState.channel);
  } finally {
    locks.delete(key);
  }
}

/** Zugriff auf den optionalen separaten Textkanal für Mitglieder im Sprachkanal synchron halten. */
export async function syncTempTextAccess(
  ctx: BotContext,
  oldState: VoiceState,
  newState: VoiceState,
): Promise<void> {
  const member = newState.member;
  if (!member || oldState.channelId === newState.channelId) return;
  for (const [channelId, allow] of [
    [oldState.channelId, false],
    [newState.channelId, true],
  ] as const) {
    if (!channelId) continue;
    const temp = await ctx.prisma.tempChannel.findUnique({ where: { channelId } });
    if (!temp?.textChannelId || temp.ownerId === member.id) continue;
    const text = newState.guild.channels.cache.get(temp.textChannelId);
    if (text && 'permissionOverwrites' in text) {
      if (allow)
        await text.permissionOverwrites
          .edit(member.id, { ViewChannel: true, SendMessages: true })
          .catch(() => undefined);
      else await text.permissionOverwrites.delete(member.id).catch(() => undefined);
    }
  }
}

/** Meldet im Chat des Kanals, dass jemand im Warteraum auf Einlass wartet. */
async function requestEntry(
  ctx: BotContext,
  guild: Guild,
  row: TempChannel,
  member: GuildMember,
): Promise<void> {
  const channel = guild.channels.cache.get(row.channelId);
  if (!channel?.isVoiceBased()) return;
  if (row.trustedIds.includes(member.id)) {
    await member.voice
      .setChannel(channel, t('Temp Voice: vertrautes Mitglied aus dem Warteraum'))
      .catch(() => undefined);
    return;
  }
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`tv:w:a:${member.id}`)
      .setLabel('Einlassen')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`tv:w:d:${member.id}`)
      .setLabel('Ablehnen')
      .setEmoji('✖️')
      .setStyle(ButtonStyle.Danger),
  );
  await channel
    .send({
      content: `<@${row.ownerId}>`,
      embeds: [
        new EmbedBuilder()
          .setColor(COLORS.warning)
          .setDescription(t('🚪 <@{id}> wartet im Warteraum und möchte beitreten.', { id: member.id })),
      ],
      components: [buttons],
      allowedMentions: { users: [row.ownerId] },
    })
    .catch(() => undefined);
}

/* ------------------------------------------------------------------ Aktionen */

export type UserAction = 'trust' | 'untrust' | 'invite' | 'kick' | 'block' | 'unblock' | 'transfer';
export type PrivacyAction = 'lock' | 'unlock' | 'hide' | 'unhide';

interface Target {
  channel: VoiceBasedChannel;
  row: TempChannel;
  cfg: TempConfig;
  member: GuildMember;
}

/** Ermittelt den Kanal, den ein Mitglied steuern möchte: Interface im Sprachkanal-Chat, sonst der aktuelle Sprachkanal. */
async function resolveTarget(
  ctx: BotContext,
  member: GuildMember,
  interactionChannelId: string | null,
  need: 'owner' | 'member' | 'any' = 'owner',
): Promise<Target> {
  const rt = await ctx.settings.get(member.guild.id);
  if (!rt.settings.enabled.tempChannels)
    throw new TempVoiceError(t('Temp Voice ist auf diesem Server deaktiviert.'));
  const cfg = rt.settings.configs.tempChannels;
  const candidates = [interactionChannelId, member.voice.channelId].filter((x): x is string => Boolean(x));
  for (const id of [...new Set(candidates)]) {
    const row = await ctx.prisma.tempChannel.findUnique({ where: { channelId: id } });
    const channel = member.guild.channels.cache.get(id);
    if (!row || !channel?.isVoiceBased()) continue;
    if (need === 'owner' && row.ownerId !== member.id && !isManager(member, cfg))
      throw new TempVoiceError(
        t('Nur der Besitzer (<@{ownerId}>) kann das ändern.', { ownerId: row.ownerId }),
      );
    if (need === 'member' && member.voice.channelId !== id)
      throw new TempVoiceError(t('Du musst dich in diesem Sprachkanal befinden.'));
    return { channel, row, cfg, member };
  }
  throw new TempVoiceError(t('Du bist in keinem temporären Sprachkanal. Betrete zuerst einen.'));
}

async function update(
  ctx: BotContext,
  item: Target,
  data: Partial<
    Pick<TempChannel, 'ownerId' | 'locked' | 'hidden' | 'trustedIds' | 'blockedIds' | 'waitingRoomId'>
  >,
  reason: string,
): Promise<TempChannel> {
  const row = await ctx.prisma.tempChannel.update({ where: { channelId: item.row.channelId }, data });
  await applyRow(ctx, item.channel, row, item.cfg, reason);
  await savePreference(ctx, item.cfg, row, item.channel);
  return row;
}

export async function actionRename(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  raw: string,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  const name = sanitizeChannelName(raw, item.cfg.blockedNameWords);
  checkRenameLimit(item.channel.id);
  await item.channel.setName(name, t('Temp Voice: umbenannt von {tag}', { tag: member.user.tag }));
  await savePreference(ctx, item.cfg, item.row, item.channel);
  return t('Kanal heißt jetzt **{name}**.', { name });
}

export async function actionLimit(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  limit: number,
): Promise<string> {
  if (!Number.isInteger(limit) || limit < 0 || limit > 99)
    throw new TempVoiceError(t('Das Limit muss zwischen 0 und 99 liegen (0 = unbegrenzt).'));
  const item = await resolveTarget(ctx, member, channelId);
  await item.channel.setUserLimit(limit, t('Temp Voice: Limit von {tag}', { tag: member.user.tag }));
  await savePreference(ctx, item.cfg, item.row, item.channel);
  return limit === 0 ? t('Benutzerlimit entfernt.') : t('Benutzerlimit: **{limit}**.', { limit });
}

export async function actionPrivacy(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  action: PrivacyAction,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  const data =
    action === 'lock'
      ? { locked: true }
      : action === 'unlock'
        ? { locked: false }
        : action === 'hide'
          ? { hidden: true }
          : { hidden: false };
  await update(ctx, item, data, t('Temp Voice: Privatsphäre von {tag}', { tag: member.user.tag }));
  return {
    lock: t('🔒 Kanal gesperrt – nur du und vertraute Mitglieder können beitreten.'),
    unlock: t('🔓 Kanal entsperrt – alle können beitreten.'),
    hide: t('🙈 Kanal versteckt – nur du und vertraute Mitglieder sehen ihn.'),
    unhide: t('👀 Kanal ist wieder sichtbar.'),
  }[action];
}

export async function actionRegion(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  region: string,
): Promise<string> {
  const known = VOICE_REGIONS.find((r) => r.value === region);
  if (!known) throw new TempVoiceError(t('Unbekannte Region.'));
  const item = await resolveTarget(ctx, member, channelId);
  await item.channel.setRTCRegion(
    region === 'auto' ? null : region,
    t('Temp Voice: Region von {tag}', { tag: member.user.tag }),
  );
  await savePreference(ctx, item.cfg, item.row, item.channel);
  return t('Region: **{label}**.', { label: t(known.label) });
}

export async function actionWaitingRoom(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  enable: boolean,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  if (enable) {
    if (!item.cfg.allowWaitingRoom)
      throw new TempVoiceError(t('Warteräume sind auf diesem Server deaktiviert.'));
    if (item.row.waitingRoomId && item.channel.guild.channels.cache.has(item.row.waitingRoomId))
      return t('Der Warteraum ist bereits aktiv.');
    // Ohne Sperre könnte man den Warteraum einfach umgehen
    const locked = { ...item.row, locked: true };
    const waitingRoomId = await createWaitingRoom(ctx, item.channel, locked);
    await update(
      ctx,
      item,
      { locked: true, waitingRoomId },
      t('Temp Voice: Warteraum von {tag}', { tag: member.user.tag }),
    );
    return t(
      '⏳ Warteraum aktiviert. Der Kanal ist jetzt gesperrt – wer den Warteraum betritt, bittet hier um Einlass.',
    );
  }
  if (!item.row.waitingRoomId) return t('Es gibt keinen Warteraum.');
  const roomId = item.row.waitingRoomId;
  await update(
    ctx,
    item,
    { waitingRoomId: null },
    t('Temp Voice: Warteraum entfernt von {tag}', { tag: member.user.tag }),
  );
  await item.channel.guild.channels
    .delete(roomId, t('Temp Voice: Warteraum entfernt'))
    .catch(() => undefined);
  return t(
    'Warteraum entfernt. Die Sperre bleibt bestehen – entsperre den Kanal bei Bedarf über „Privatsphäre“.',
  );
}

/** Einlass aus dem Warteraum gewähren oder ablehnen. */
export async function actionAdmit(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  userId: string,
  accept: boolean,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  const waiting = item.row.waitingRoomId
    ? item.channel.guild.channels.cache.get(item.row.waitingRoomId)
    : null;
  const target = waiting?.isVoiceBased() ? waiting.members.get(userId) : undefined;
  if (accept) {
    if (!item.row.trustedIds.includes(userId)) {
      if (item.row.trustedIds.length >= MAX_LIST)
        throw new TempVoiceError(t('Höchstens {MAX_LIST} vertraute Mitglieder.', { MAX_LIST }));
      await update(
        ctx,
        item,
        {
          trustedIds: [...item.row.trustedIds, userId],
          blockedIds: item.row.blockedIds.filter((id) => id !== userId),
        },
        t('Temp Voice: Einlass durch {tag}', { tag: member.user.tag }),
      );
    }
    if (target)
      await target.voice.setChannel(item.channel, t('Temp Voice: Einlass gewährt')).catch(() => undefined);
    return t('✅ <@{userId}> wurde eingelassen{v}.', {
      userId,
      v: target ? '' : ' (ist nicht mehr im Warteraum, darf aber jetzt beitreten)',
    });
  }
  if (target) await target.voice.disconnect(t('Temp Voice: Einlass abgelehnt')).catch(() => undefined);
  return t('✖️ Anfrage von <@{userId}> abgelehnt.', { userId });
}

export async function actionUsers(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
  action: UserAction,
  userIds: string[],
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  const botId = ctx.client.user!.id;
  const ids = [...new Set(userIds)].filter((id) => id !== item.row.ownerId && id !== botId);
  if (ids.length === 0)
    throw new TempVoiceError(
      action === 'transfer'
        ? t('Wähle ein anderes Mitglied als den aktuellen Besitzer.')
        : t('Wähle mindestens ein anderes Mitglied aus.'),
    );
  const list = ids.map((id) => `<@${id}>`).join(', ');
  const reason = t('Temp Voice: {action} von {tag}', { action, tag: member.user.tag });

  switch (action) {
    case 'trust':
    case 'invite': {
      const trusted = [...new Set([...item.row.trustedIds, ...ids])];
      if (trusted.length > MAX_LIST)
        throw new TempVoiceError(t('Höchstens {MAX_LIST} vertraute Mitglieder.', { MAX_LIST }));
      await update(
        ctx,
        item,
        { trustedIds: trusted, blockedIds: item.row.blockedIds.filter((id) => !ids.includes(id)) },
        reason,
      );
      if (action === 'trust') return t('✅ Vertraut: {list}', { list });
      const link = `https://discord.com/channels/${item.channel.guild.id}/${item.channel.id}`;
      const failed: string[] = [];
      for (const id of ids) {
        const user = await ctx.client.users.fetch(id).catch(() => null);
        const ok = await user
          ?.send(
            t('📨 **{displayName}** lädt dich in den Sprachkanal **{name}** auf **{name2}** ein: {link}', {
              displayName: member.displayName,
              name: item.channel.name,
              name2: item.channel.guild.name,
              link,
            }),
          )
          .then(
            () => true,
            () => false,
          );
        if (!ok) failed.push(`<@${id}>`);
      }
      return t('📨 Eingeladen: {list}{v}', {
        list,
        v: failed.length
          ? `\nKeine DM möglich an: ${failed.join(', ')} (Zugriff ist trotzdem freigegeben).`
          : '',
      });
    }
    case 'untrust':
      await update(ctx, item, { trustedIds: item.row.trustedIds.filter((id) => !ids.includes(id)) }, reason);
      return t('❎ Vertrauen entzogen: {list}', { list });
    case 'block': {
      const blocked = [...new Set([...item.row.blockedIds, ...ids])];
      if (blocked.length > MAX_LIST)
        throw new TempVoiceError(t('Höchstens {MAX_LIST} blockierte Mitglieder.', { MAX_LIST }));
      await update(
        ctx,
        item,
        { blockedIds: blocked, trustedIds: item.row.trustedIds.filter((id) => !ids.includes(id)) },
        reason,
      );
      for (const id of ids) {
        const m = item.channel.members.get(id);
        if (m) await m.voice.disconnect(reason).catch(() => undefined);
      }
      return t('⛔ Blockiert: {list}', { list });
    }
    case 'unblock':
      await update(ctx, item, { blockedIds: item.row.blockedIds.filter((id) => !ids.includes(id)) }, reason);
      return t('🔓 Blockierung aufgehoben: {list}', { list });
    case 'kick': {
      const kicked: string[] = [];
      for (const id of ids) {
        const m = item.channel.members.get(id);
        if (
          m &&
          (await m.voice.disconnect(reason).then(
            () => true,
            () => false,
          ))
        )
          kicked.push(`<@${id}>`);
      }
      if (kicked.length === 0) throw new TempVoiceError(t('Keines der Mitglieder ist in deinem Kanal.'));
      return t('👢 Rausgeworfen: {v}. Mit ⛔ Blockieren verhinderst du, dass sie zurückkommen.', {
        v: kicked.join(', '),
      });
    }
    case 'transfer': {
      const newOwner = ids[0]!;
      const target = item.channel.members.get(newOwner);
      if (!target || target.user.bot)
        throw new TempVoiceError(t('Der neue Besitzer muss sich in deinem Kanal befinden.'));
      await update(
        ctx,
        item,
        { ownerId: newOwner, blockedIds: item.row.blockedIds.filter((id) => id !== newOwner) },
        reason,
      );
      return t('🔁 <@{newOwner}> ist jetzt Besitzer des Kanals.', { newOwner });
    }
  }
}

export async function actionClaim(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId, 'member');
  if (item.row.ownerId === member.id) throw new TempVoiceError(t('Der Kanal gehört dir bereits.'));
  if (item.channel.members.has(item.row.ownerId))
    throw new TempVoiceError(
      t('Der Besitzer <@{ownerId}> ist noch im Kanal.', { ownerId: item.row.ownerId }),
    );
  await update(
    ctx,
    item,
    { ownerId: member.id, blockedIds: item.row.blockedIds.filter((id) => id !== member.id) },
    t('Temp Voice: übernommen von {tag}', { tag: member.user.tag }),
  );
  return t('👑 Du bist jetzt Besitzer dieses Kanals.');
}

export async function actionDelete(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
): Promise<string> {
  const item = await resolveTarget(ctx, member, channelId);
  await deleteTempChannel(ctx, item.channel.guild, item.channel.id);
  return t('🗑️ Kanal gelöscht.');
}

export async function actionInfo(
  ctx: BotContext,
  member: GuildMember,
  channelId: string | null,
): Promise<EmbedBuilder> {
  const item = await resolveTarget(ctx, member, channelId, 'any');
  const fmt = (ids: string[]) =>
    ids.length
      ? ids
          .slice(0, 20)
          .map((id) => `<@${id}>`)
          .join(', ') + (ids.length > 20 ? ` … (+${ids.length - 20})` : '')
      : '–';
  const region =
    t(VOICE_REGIONS.find((r) => r.value === (item.channel.rtcRegion ?? 'auto'))?.label ?? '') ||
    item.channel.rtcRegion;
  return new EmbedBuilder()
    .setColor(COLORS.brand)
    .setTitle(`🔊 ${item.channel.name}`)
    .addFields(
      { name: t('Besitzer'), value: `<@${item.row.ownerId}>`, inline: true },
      {
        name: t('Limit'),
        value: item.channel.userLimit
          ? `${humans(item.channel).size} / ${item.channel.userLimit}`
          : `${humans(item.channel).size} / ∞`,
        inline: true,
      },
      { name: t('Region'), value: region ?? 'Automatisch', inline: true },
      {
        name: t('Privatsphäre'),
        value: `${item.row.locked ? '🔒 gesperrt' : '🔓 offen'} · ${item.row.hidden ? '🙈 versteckt' : '👀 sichtbar'}${item.row.waitingRoomId ? t(' · ⏳ Warteraum <#{waitingRoomId}>', { waitingRoomId: item.row.waitingRoomId }) : ''}`,
        inline: false,
      },
      { name: t('Vertraut'), value: fmt(item.row.trustedIds), inline: false },
      { name: t('Blockiert'), value: fmt(item.row.blockedIds), inline: false },
    );
}

/* ------------------------------------------------------------------ Interaktionen (Interface) */

const USER_ACTION_LABEL: Record<UserAction, string> = {
  trust: 'Wem möchtest du vertrauen? (darf trotz Sperre beitreten)',
  untrust: 'Wem möchtest du das Vertrauen entziehen?',
  invite: 'Wen möchtest du einladen?',
  kick: 'Wen möchtest du aus dem Kanal werfen?',
  block: 'Wen möchtest du blockieren?',
  unblock: 'Wessen Blockierung möchtest du aufheben?',
  transfer: 'An wen möchtest du den Kanal übertragen?',
};

function errorText(err: unknown): string | null {
  if (err instanceof TempVoiceError) return err.message;
  const code = (err as { code?: number }).code;
  if (code === 50013)
    return t(
      'Mir fehlen Berechtigungen für diesen Kanal (Kanäle verwalten, Rollen verwalten, Mitglieder verschieben).',
    );
  if (code === 10003) return t('Der Kanal existiert nicht mehr.');
  return null;
}

async function safeReply(
  i:
    | ButtonInteraction<'cached'>
    | StringSelectMenuInteraction<'cached'>
    | UserSelectMenuInteraction<'cached'>
    | ModalSubmitInteraction<'cached'>,
  fn: () => Promise<string | EmbedBuilder>,
  mode: 'reply' | 'update',
): Promise<void> {
  try {
    const res = await fn();
    const payload =
      typeof res === 'string'
        ? { embeds: [okEmbed(res)], components: [] }
        : { embeds: [res], components: [] };
    if (mode === 'update' && 'update' in i) await i.update(payload);
    else await i.reply({ ...payload, ephemeral: true, allowedMentions: { parse: [] } });
  } catch (err) {
    const msg = errorText(err);
    if (!msg) throw err;
    const payload = { embeds: [errEmbed(msg)], components: [] };
    if (mode === 'update' && 'update' in i) await i.update(payload);
    else await i.reply({ ...payload, ephemeral: true });
  }
}

export async function handleTempVoiceButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const action = i.customId.slice('tv:b:'.length);
  switch (action) {
    case 'name':
    case 'limit': {
      // Vorab prüfen, damit Nicht-Besitzer kein sinnloses Formular sehen
      try {
        await resolveTarget(ctx, i.member, i.channelId);
      } catch (err) {
        const msg = errorText(err);
        if (!msg) throw err;
        await i.reply({ embeds: [errEmbed(msg)], ephemeral: true });
        return;
      }
      const input =
        action === 'name'
          ? new TextInputBuilder()
              .setCustomId('value')
              .setLabel(t('Neuer Kanalname'))
              .setStyle(TextInputStyle.Short)
              .setMinLength(1)
              .setMaxLength(100)
              .setRequired(true)
          : new TextInputBuilder()
              .setCustomId('value')
              .setLabel(t('Benutzerlimit (0 = unbegrenzt)'))
              .setStyle(TextInputStyle.Short)
              .setMinLength(1)
              .setMaxLength(2)
              .setPlaceholder('0–99')
              .setRequired(true);
      await i.showModal(
        new ModalBuilder()
          .setCustomId(`tv:m:${action}`)
          .setTitle(action === 'name' ? t('Kanal umbenennen') : 'Benutzerlimit')
          .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)),
      );
      return;
    }
    case 'privacy': {
      const menu = new StringSelectMenuBuilder()
        .setCustomId('tv:s:privacy')
        .setPlaceholder(t('Privatsphäre wählen'))
        .addOptions(
          {
            label: t('Sperren'),
            description: t('Nur du und Vertraute können beitreten'),
            value: 'lock',
            emoji: '🔒',
          },
          { label: t('Entsperren'), description: t('Alle können beitreten'), value: 'unlock', emoji: '🔓' },
          {
            label: t('Verstecken'),
            description: t('Nur du und Vertraute sehen den Kanal'),
            value: 'hide',
            emoji: '🙈',
          },
          {
            label: t('Sichtbar machen'),
            description: t('Alle sehen den Kanal'),
            value: 'unhide',
            emoji: '👀',
          },
          {
            label: t('Warteraum an'),
            description: t('Sperrt den Kanal; Wartende bitten um Einlass'),
            value: 'waiting-on',
            emoji: '⏳',
          },
          {
            label: t('Warteraum aus'),
            description: t('Warteraum entfernen'),
            value: 'waiting-off',
            emoji: '🚫',
          },
        );
      await i.reply({
        components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
        ephemeral: true,
      });
      return;
    }
    case 'region': {
      const menu = new StringSelectMenuBuilder()
        .setCustomId('tv:s:region')
        .setPlaceholder(t('Sprachregion wählen'))
        .addOptions(VOICE_REGIONS.map((r) => ({ label: t(r.label), value: r.value })));
      await i.reply({
        components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
        ephemeral: true,
      });
      return;
    }
    case 'info':
      return safeReply(i, () => actionInfo(ctx, i.member, i.channelId), 'reply');
    case 'claim':
      return safeReply(i, () => actionClaim(ctx, i.member, i.channelId), 'reply');
    case 'delete': {
      const confirm = new ButtonBuilder()
        .setCustomId('tv:b:confirm-delete')
        .setLabel(t('Endgültig löschen'))
        .setStyle(ButtonStyle.Danger);
      await i.reply({
        embeds: [errEmbed(t('Kanal wirklich löschen? Alle Mitglieder werden getrennt.'))],
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(confirm)],
        ephemeral: true,
      });
      return;
    }
    case 'confirm-delete':
      return safeReply(i, () => actionDelete(ctx, i.member, i.channelId), 'update');
    case 'trust':
    case 'untrust':
    case 'invite':
    case 'kick':
    case 'block':
    case 'unblock':
    case 'transfer': {
      const menu = new UserSelectMenuBuilder()
        .setCustomId(`tv:s:${action}`)
        .setPlaceholder(t('Mitglieder wählen'))
        .setMinValues(1)
        .setMaxValues(action === 'transfer' ? 1 : 10);
      await i.reply({
        content: t(USER_ACTION_LABEL[action]),
        components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(menu)],
        ephemeral: true,
      });
      return;
    }
  }
}

/** Buttons an Einlass-Anfragen im Kanal-Chat: tv:w:a:<userId> bzw. tv:w:d:<userId>. */
export async function handleWaitingRoomButton(
  ctx: BotContext,
  i: ButtonInteraction<'cached'>,
): Promise<void> {
  const [, , decision, userId] = i.customId.split(':');
  if (!userId) return;
  try {
    const text = await actionAdmit(ctx, i.member, i.channelId, userId, decision === 'a');
    await i.update({
      embeds: [okEmbed(t('{text} (von <@{id}>)', { text, id: i.user.id }))],
      components: [],
      content: '',
      allowedMentions: { parse: [] },
    });
  } catch (err) {
    const msg = errorText(err);
    if (!msg) throw err;
    await i.reply({ embeds: [errEmbed(msg)], ephemeral: true });
  }
}

export async function handleTempVoiceSelect(
  ctx: BotContext,
  i: StringSelectMenuInteraction<'cached'> | UserSelectMenuInteraction<'cached'>,
): Promise<void> {
  const action = i.customId.slice('tv:s:'.length);
  const value = i.values[0] ?? '';
  // Die Auswahl erscheint in einer flüchtigen Antwort; deren channelId ist der Kanal des Interfaces.
  if (action === 'privacy' && value.startsWith('waiting-'))
    return safeReply(
      i,
      () => actionWaitingRoom(ctx, i.member, i.channelId, value === 'waiting-on'),
      'update',
    );
  if (action === 'privacy')
    return safeReply(i, () => actionPrivacy(ctx, i.member, i.channelId, value as PrivacyAction), 'update');
  if (action === 'region')
    return safeReply(i, () => actionRegion(ctx, i.member, i.channelId, value), 'update');
  if (i.isUserSelectMenu())
    return safeReply(
      i,
      () => actionUsers(ctx, i.member, i.channelId, action as UserAction, i.values),
      'update',
    );
}

export async function handleTempVoiceModal(
  ctx: BotContext,
  i: ModalSubmitInteraction<'cached'>,
): Promise<void> {
  const value = i.fields.getTextInputValue('value');
  if (i.customId === 'tv:m:name')
    return safeReply(i, () => actionRename(ctx, i.member, i.channelId, value), 'reply');
  if (i.customId === 'tv:m:limit') {
    const n = Number(value.trim());
    return safeReply(i, () => actionLimit(ctx, i.member, i.channelId, n), 'reply');
  }
}
