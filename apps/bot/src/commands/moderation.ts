import { t, formatDuration, parseDuration } from '@nexora/shared';
import {
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type GuildTextBasedChannel,
} from 'discord.js';
import { createCase } from '@nexora/database';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed, okEmbed } from '../lib/embeds.js';
import {
  ModerationError,
  assertHierarchy,
  caseEmbed,
  punish,
  sendModlog,
  type PunishAction,
} from '../lib/moderation.js';
import type { SlashCommand } from './types.js';

type I = ChatInputCommandInteraction<'cached'>;

async function requireReason(ctx: BotContext, i: I): Promise<string | null> {
  const reason = i.options.getString('grund');
  const rt = await ctx.settings.get(i.guildId);
  if (!reason && rt.settings.configs.moderation.requireReason)
    throw new ModerationError(t('Auf diesem Server ist ein Grund erforderlich.'));
  return reason;
}

function durationOption(i: I, required: boolean): number | null {
  const raw = i.options.getString('dauer');
  if (!raw) {
    if (required) throw new ModerationError(t('Bitte gib eine Dauer an, z. B. 10m, 2h, 7d.'));
    return null;
  }
  const s = parseDuration(raw);
  if (!s) throw new ModerationError(t('Ungültige Dauer „{raw}“. Beispiele: 10m, 2h, 1d12h.', { raw }));
  return s;
}

/** Fabrik für die Standard-Strafbefehle mit einheitlicher Fehlerbehandlung. */
function punishCommand(opts: {
  name: string;
  description: string;
  action: PunishAction;
  perm: bigint;
  duration?: 'required' | 'optional';
  deleteDays?: boolean;
}): SlashCommand {
  const data = new SlashCommandBuilder()
    .setName(opts.name)
    .setDescription(opts.description)
    .setDefaultMemberPermissions(opts.perm)
    .setContexts(0)
    .addUserOption((o) => o.setName('mitglied').setDescription('Betroffenes Mitglied').setRequired(true));
  if (opts.duration)
    data.addStringOption((o) =>
      o
        .setName('dauer')
        .setDescription('z. B. 10m, 2h, 7d')
        .setRequired(opts.duration === 'required'),
    );
  data.addStringOption((o) => o.setName('grund').setDescription('Grund').setMaxLength(500));
  if (opts.deleteDays)
    data.addIntegerOption((o) =>
      o
        .setName('nachrichten_loeschen')
        .setDescription('Nachrichten der letzten X Tage löschen')
        .setMinValue(0)
        .setMaxValue(7),
    );

  return {
    data,
    module: 'moderation',
    async execute(ctx, i) {
      const user = i.options.getUser('mitglied', true);
      const member = i.options.getMember('mitglied');
      if (user.id === i.user.id && opts.action !== 'unban')
        throw new ModerationError(t('Du kannst dich nicht selbst bestrafen.'));
      if (!['unban', 'untimeout', 'unwarn'].includes(opts.action)) assertHierarchy(i.guild, i.member, member);
      const reason = await requireReason(ctx, i);
      const duration = opts.duration ? durationOption(i, opts.duration === 'required') : null;
      await i.deferReply();
      const c = await punish(ctx, {
        guild: i.guild,
        target: user,
        member,
        moderator: i.user,
        action: opts.action,
        reason,
        durationSeconds: duration,
        deleteMessageSeconds: (i.options.getInteger('nachrichten_loeschen') ?? 0) * 86400,
      });
      return i.editReply({
        embeds: [
          okEmbed(
            t('**{tag}** – Fall #{caseNumber} ({type}){v}.', {
              tag: user.tag,
              caseNumber: c.caseNumber,
              type: c.type,
              v: duration ? ` für ${formatDuration(duration)}` : '',
            }),
          ),
        ],
      });
    },
  };
}

const M = PermissionFlagsBits;

export const moderationCommands: SlashCommand[] = [
  punishCommand({
    name: 'ban',
    description: 'Mitglied bannen',
    action: 'ban',
    perm: M.BanMembers,
    deleteDays: true,
  }),
  punishCommand({
    name: 'tempban',
    description: 'Mitglied temporär bannen',
    action: 'tempban',
    perm: M.BanMembers,
    duration: 'required',
    deleteDays: true,
  }),
  punishCommand({
    name: 'softban',
    description: 'Bannen und sofort entbannen (löscht Nachrichten)',
    action: 'softban',
    perm: M.BanMembers,
    deleteDays: true,
  }),
  punishCommand({ name: 'kick', description: 'Mitglied kicken', action: 'kick', perm: M.KickMembers }),
  punishCommand({
    name: 'timeout',
    description: 'Mitglied stummschalten (Timeout)',
    action: 'timeout',
    perm: M.ModerateMembers,
    duration: 'required',
  }),
  punishCommand({
    name: 'untimeout',
    description: 'Timeout aufheben',
    action: 'untimeout',
    perm: M.ModerateMembers,
  }),
  punishCommand({ name: 'warn', description: 'Mitglied verwarnen', action: 'warn', perm: M.ModerateMembers }),
  {
    data: new SlashCommandBuilder()
      .setName('unban')
      .setDescription('Bann aufheben')
      .setDefaultMemberPermissions(M.BanMembers)
      .setContexts(0)
      .addStringOption((o) =>
        o.setName('benutzer_id').setDescription('ID des gebannten Benutzers').setRequired(true),
      )
      .addStringOption((o) => o.setName('grund').setDescription('Grund').setMaxLength(500)),
    module: 'moderation',
    async execute(ctx, i) {
      const id = i.options.getString('benutzer_id', true).replace(/\D/g, '');
      const ban = await i.guild.bans.fetch(id).catch(() => null);
      if (!ban) throw new ModerationError(t('Dieser Benutzer ist nicht gebannt.'));
      await i.deferReply();
      const c = await punish(ctx, {
        guild: i.guild,
        target: ban.user,
        moderator: i.user,
        action: 'unban',
        reason: i.options.getString('grund'),
      });
      return i.editReply({
        embeds: [
          okEmbed(
            t('**{tag}** entbannt – Fall #{caseNumber}.', { tag: ban.user.tag, caseNumber: c.caseNumber }),
          ),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('unwarn')
      .setDescription('Warnung aufheben')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addIntegerOption((o) =>
        o.setName('fall').setDescription('Fallnummer der Warnung').setRequired(true).setMinValue(1),
      )
      .addStringOption((o) => o.setName('grund').setDescription('Grund').setMaxLength(500)),
    module: 'moderation',
    async execute(ctx, i) {
      const n = i.options.getInteger('fall', true);
      const warn = await ctx.prisma.modCase.findUnique({
        where: { guildId_caseNumber: { guildId: i.guildId, caseNumber: n } },
      });
      if (!warn || warn.type !== 'WARN') throw new ModerationError(t('Fall #{n} ist keine Warnung.', { n }));
      if (!warn.active) throw new ModerationError(t('Diese Warnung ist bereits aufgehoben.'));
      await ctx.prisma.modCase.update({ where: { id: warn.id }, data: { active: false } });
      const user = await ctx.client.users.fetch(warn.userId);
      const c = await punish(ctx, {
        guild: i.guild,
        target: user,
        moderator: i.user,
        action: 'unwarn',
        reason: i.options.getString('grund') ?? t('Warnung #{n} aufgehoben', { n }),
      });
      return i.reply({
        embeds: [
          okEmbed(t('Warnung #{n} aufgehoben – Fall #{caseNumber}.', { n, caseNumber: c.caseNumber })),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('clearwarnings')
      .setDescription('Alle Warnungen eines Mitglieds aufheben')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
    module: 'moderation',
    async execute(ctx, i) {
      const user = i.options.getUser('mitglied', true);
      const { count } = await ctx.prisma.modCase.updateMany({
        where: { guildId: i.guildId, userId: user.id, type: 'WARN', active: true },
        data: { active: false },
      });
      return i.reply({
        embeds: [okEmbed(t('{count} Warnung(en) von **{tag}** aufgehoben.', { count, tag: user.tag }))],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('warnings')
      .setDescription('Verstöße eines Mitglieds anzeigen')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
    module: 'moderation',
    async execute(ctx, i) {
      const user = i.options.getUser('mitglied', true);
      const cases = await ctx.prisma.modCase.findMany({
        where: { guildId: i.guildId, userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 15,
      });
      const notes = await ctx.prisma.modNote.count({ where: { guildId: i.guildId, userId: user.id } });
      const lines = cases.map(
        (c) =>
          `\`#${c.caseNumber}\` **${c.type}**${c.active && c.type === 'WARN' ? '' : c.type === 'WARN' ? ' ~~aufgehoben~~' : ''} · <t:${Math.floor(c.createdAt.getTime() / 1000)}:d> · ${c.reason ?? '–'}`,
      );
      const e = new EmbedBuilder()
        .setColor(COLORS.brand)
        .setAuthor({ name: t('Verstöße von {tag}', { tag: user.tag }), iconURL: user.displayAvatarURL() })
        .setDescription(lines.join('\n') || t('Keine Einträge.'))
        .setFooter({
          text: t('{count} aktive Warnung(en) · {notes} Notiz(en)', {
            count: cases.filter((c) => c.type === 'WARN' && c.active).length,
            notes,
          }),
        });
      return i.reply({ embeds: [e], ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('case')
      .setDescription('Moderationsfall anzeigen')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addIntegerOption((o) =>
        o.setName('fall').setDescription('Fallnummer').setRequired(true).setMinValue(1),
      ),
    module: 'moderation',
    async execute(ctx, i) {
      const n = i.options.getInteger('fall', true);
      const c = await ctx.prisma.modCase.findUnique({
        where: { guildId_caseNumber: { guildId: i.guildId, caseNumber: n } },
      });
      if (!c) throw new ModerationError(t('Fall #{n} existiert nicht.', { n }));
      return i.reply({
        embeds: [caseEmbed(c, { id: c.userId, tag: c.userTag ?? undefined }, { id: c.moderatorId })],
        ephemeral: true,
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('reason')
      .setDescription('Grund eines Falls ändern')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addIntegerOption((o) =>
        o.setName('fall').setDescription('Fallnummer').setRequired(true).setMinValue(1),
      )
      .addStringOption((o) =>
        o.setName('grund').setDescription('Neuer Grund').setRequired(true).setMaxLength(500),
      ),
    module: 'moderation',
    async execute(ctx, i) {
      const n = i.options.getInteger('fall', true);
      const c = await ctx.prisma.modCase.findUnique({
        where: { guildId_caseNumber: { guildId: i.guildId, caseNumber: n } },
      });
      if (!c) throw new ModerationError(t('Fall #{n} existiert nicht.', { n }));
      const updated = await ctx.prisma.modCase.update({
        where: { id: c.id },
        data: { reason: i.options.getString('grund', true) },
      });
      // Modlog-Nachricht aktualisieren, falls vorhanden
      const rt = await ctx.settings.get(i.guildId);
      const ch = rt.settings.configs.moderation.modlogChannelId
        ? i.guild.channels.cache.get(rt.settings.configs.moderation.modlogChannelId)
        : null;
      if (ch?.isTextBased() && c.modlogMessageId) {
        await ch.messages
          .edit(c.modlogMessageId, {
            embeds: [
              caseEmbed(updated, { id: c.userId, tag: c.userTag ?? undefined }, { id: c.moderatorId }),
            ],
          })
          .catch(() => undefined);
      }
      return i.reply({ embeds: [okEmbed(t('Grund von Fall #{n} aktualisiert.', { n }))], ephemeral: true });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('note')
      .setDescription('Moderationsnotiz zu einem Mitglied hinzufügen')
      .setDefaultMemberPermissions(M.ModerateMembers)
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true))
      .addStringOption((o) => o.setName('text').setDescription('Notiz').setRequired(true).setMaxLength(1000)),
    module: 'moderation',
    async execute(ctx, i) {
      const user = i.options.getUser('mitglied', true);
      await ctx.prisma.modNote.create({
        data: {
          guildId: i.guildId,
          userId: user.id,
          authorId: i.user.id,
          content: i.options.getString('text', true),
        },
      });
      return i.reply({
        embeds: [okEmbed(t('Notiz zu **{tag}** gespeichert.', { tag: user.tag }))],
        ephemeral: true,
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('purge')
      .setDescription('Nachrichten löschen (max. 14 Tage alt)')
      .setDefaultMemberPermissions(M.ManageMessages)
      .setContexts(0)
      .addIntegerOption((o) =>
        o
          .setName('anzahl')
          .setDescription('Anzahl (1–500)')
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(500),
      )
      .addUserOption((o) => o.setName('mitglied').setDescription('Nur Nachrichten dieses Mitglieds'))
      .addStringOption((o) => o.setName('enthaelt').setDescription('Nur Nachrichten mit diesem Text'))
      .addBooleanOption((o) => o.setName('nur_bots').setDescription('Nur Bot-Nachrichten')),
    module: 'moderation',
    async execute(ctx, i) {
      const channel = i.channel as GuildTextBasedChannel | null;
      if (!channel || !('bulkDelete' in channel))
        throw new ModerationError(t('In diesem Kanal nicht möglich.'));
      await i.deferReply({ ephemeral: true });
      let remaining = i.options.getInteger('anzahl', true);
      const user = i.options.getUser('mitglied');
      const contains = i.options.getString('enthaelt')?.toLowerCase();
      const botsOnly = i.options.getBoolean('nur_bots') ?? false;
      let deleted = 0;
      let before: string | undefined;
      const cutoff = Date.now() - 14 * 86_400_000 + 60_000;
      for (let page = 0; page < 10 && remaining > 0; page++) {
        const batch = await channel.messages.fetch({ limit: 100, before });
        if (batch.size === 0) break;
        before = batch.last()!.id;
        const targets = batch
          .filter((m) => m.createdTimestamp > cutoff && !m.pinned)
          .filter(
            (m) =>
              (!user || m.author.id === user.id) &&
              (!contains || m.content.toLowerCase().includes(contains)) &&
              (!botsOnly || m.author.bot),
          )
          .first(remaining);
        if (targets.length > 0) {
          const res = await channel.bulkDelete(targets, true);
          deleted += res.size;
          remaining -= res.size;
        }
        if (batch.last()!.createdTimestamp < cutoff) break;
      }
      await createCase(ctx.prisma, {
        guildId: i.guildId,
        type: 'PURGE',
        userId: user?.id ?? i.user.id,
        moderatorId: i.user.id,
        reason: t('{deleted} Nachrichten in #{name}', { deleted, name: channel.name }),
      });
      return i.editReply({ embeds: [okEmbed(t('{deleted} Nachricht(en) gelöscht.', { deleted }))] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('slowmode')
      .setDescription('Slowmode setzen')
      .setDefaultMemberPermissions(M.ManageChannels)
      .setContexts(0)
      .addStringOption((o) =>
        o.setName('dauer').setDescription('z. B. 5s, 1m, 0 zum Deaktivieren').setRequired(true),
      )
      .addChannelOption((o) =>
        o.setName('kanal').setDescription('Kanal').addChannelTypes(ChannelType.GuildText),
      ),
    module: 'moderation',
    async execute(ctx, i) {
      const raw = i.options.getString('dauer', true);
      const seconds = raw === '0' ? 0 : parseDuration(raw);
      if (seconds === null || seconds > 21600)
        throw new ModerationError(t('Dauer zwischen 0 und 6h angeben.'));
      const ch = (i.options.getChannel('kanal') ?? i.channel) as GuildTextBasedChannel;
      if (!('setRateLimitPerUser' in ch)) throw new ModerationError(t('Kanal unterstützt keinen Slowmode.'));
      await ch.setRateLimitPerUser(seconds, t('{tag}: Slowmode', { tag: i.user.tag }));
      await createCase(ctx.prisma, {
        guildId: i.guildId,
        type: 'SLOWMODE',
        userId: i.user.id,
        moderatorId: i.user.id,
        reason: `#${ch.name}: ${seconds}s`,
      });
      return i.reply({
        embeds: [
          okEmbed(
            seconds
              ? t('Slowmode in {ch} auf {v} gesetzt.', { ch, v: formatDuration(seconds) })
              : t('Slowmode in {ch} deaktiviert.', { ch }),
          ),
        ],
      });
    },
  },
  ...(['lock', 'unlock'] as const).map((mode): SlashCommand => ({
    data: new SlashCommandBuilder()
      .setName(mode)
      .setDescription(mode === 'lock' ? 'Kanal für @everyone sperren' : 'Kanal entsperren')
      .setDefaultMemberPermissions(M.ManageChannels)
      .setContexts(0)
      .addChannelOption((o) =>
        o.setName('kanal').setDescription('Kanal').addChannelTypes(ChannelType.GuildText),
      )
      .addStringOption((o) => o.setName('grund').setDescription('Grund').setMaxLength(300)),
    module: 'moderation',
    async execute(ctx, i) {
      const ch = (i.options.getChannel('kanal') ?? i.channel) as GuildTextBasedChannel;
      if (!('permissionOverwrites' in ch)) throw new ModerationError(t('Kanal kann nicht gesperrt werden.'));
      await ch.permissionOverwrites.edit(
        i.guild.roles.everyone,
        { SendMessages: mode === 'lock' ? false : null },
        { reason: `${i.user.tag}: ${mode}` },
      );
      await createCase(ctx.prisma, {
        guildId: i.guildId,
        type: mode === 'lock' ? 'LOCK' : 'UNLOCK',
        userId: i.user.id,
        moderatorId: i.user.id,
        reason: `#${ch.name}: ${i.options.getString('grund') ?? '–'}`,
      });
      return i.reply({
        embeds: [okEmbed(mode === 'lock' ? t('🔒 {ch} gesperrt.', { ch }) : t('🔓 {ch} entsperrt.', { ch }))],
      });
    },
  })),
  {
    data: new SlashCommandBuilder()
      .setName('nick')
      .setDescription('Nickname eines Mitglieds ändern oder zurücksetzen')
      .setDefaultMemberPermissions(M.ManageNicknames)
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true))
      .addStringOption((o) =>
        o.setName('name').setDescription('Neuer Nickname (leer = zurücksetzen)').setMaxLength(32),
      ),
    module: 'moderation',
    async execute(ctx, i) {
      const member = i.options.getMember('mitglied') as GuildMember | null;
      if (!member) throw new ModerationError(t('Mitglied nicht gefunden.'));
      assertHierarchy(i.guild, i.member, member);
      const nick = i.options.getString('name');
      const old = member.displayName;
      await member.setNickname(nick, t('{tag}: Nickname', { tag: i.user.tag }));
      const c = await createCase(ctx.prisma, {
        guildId: i.guildId,
        type: 'NICKNAME',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: i.user.id,
        reason: `${old} → ${nick ?? member.user.username}`,
      });
      await sendModlog(ctx, i.guild, c, member.user, i.user);
      return i.reply({
        embeds: [okEmbed(t('Nickname von **{tag}** geändert.', { tag: member.user.tag }))],
        ephemeral: true,
      });
    },
  },
];

export { errEmbed };
