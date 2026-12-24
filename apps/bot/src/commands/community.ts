import {
  t,
  assertWithinLimit,
  commandNameSchema,
  getLimit,
  intlLocale,
  levelFromXp,
  parseDuration,
  type CustomCommandInput,
} from '@nexora/shared';
import {
  ActionRowBuilder,
  EmbedBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ModalSubmitInteraction,
} from 'discord.js';
import { cardName, createCard } from '../lib/cards.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed, okEmbed, truncate } from '../lib/embeds.js';
import { ModerationError } from '../lib/moderation.js';
import { runCustomCommand } from '../modules/custom-commands.js';
import { createSuggestion, decideSuggestion } from '../modules/suggestions.js';
import type { SlashCommand } from './types.js';

export const communityCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('suggest')
      .setDescription('Einen Vorschlag einreichen')
      .setContexts(0)
      .addStringOption((o) =>
        o.setName('vorschlag').setDescription('Dein Vorschlag').setRequired(true).setMaxLength(2000),
      )
      .addBooleanOption((o) => o.setName('anonym').setDescription('Anonym einreichen (falls erlaubt)')),
    module: 'suggestions',
    async execute(ctx, i) {
      await i.deferReply({ ephemeral: true });
      const s = await createSuggestion(
        ctx,
        i.guild,
        i.user,
        i.options.getString('vorschlag', true),
        i.options.getBoolean('anonym') ?? false,
      );
      return i.editReply({ embeds: [okEmbed(t('Vorschlag #{number} eingereicht.', { number: s.number }))] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('suggestion')
      .setDescription('Über einen Vorschlag entscheiden (Server verwalten oder Prüferrolle)')
      .setContexts(0)
      .addIntegerOption((o) =>
        o.setName('nummer').setDescription('Vorschlagsnummer').setRequired(true).setMinValue(1),
      )
      .addStringOption((o) =>
        o
          .setName('status')
          .setDescription('Neuer Status')
          .setRequired(true)
          .addChoices(
            { name: 'Angenommen', value: 'APPROVED' },
            { name: 'Abgelehnt', value: 'DENIED' },
            { name: 'In Prüfung', value: 'CONSIDERED' },
            { name: 'Umgesetzt', value: 'IMPLEMENTED' },
          ),
      )
      .addStringOption((o) => o.setName('grund').setDescription('Begründung').setMaxLength(1000)),
    module: 'suggestions',
    async execute(ctx, i) {
      const rt = await ctx.settings.get(i.guildId);
      const reviewers = rt.settings.configs.suggestions.reviewerRoleIds;
      const allowed =
        i.memberPermissions.has(PermissionFlagsBits.ManageGuild) ||
        reviewers.some((r) => i.member.roles.cache.has(r));
      if (!allowed)
        return i.reply({
          embeds: [errEmbed(t('Du darfst über Vorschläge nicht entscheiden.'))],
          ephemeral: true,
        });
      const s = await ctx.prisma.suggestion.findFirst({
        where: { guildId: i.guildId, number: i.options.getInteger('nummer', true) },
      });
      if (!s) return i.reply({ embeds: [errEmbed(t('Vorschlag nicht gefunden.'))], ephemeral: true });
      await i.deferReply({ ephemeral: true });
      const status = i.options.getString('status', true) as
        'APPROVED' | 'DENIED' | 'CONSIDERED' | 'IMPLEMENTED';
      const updated = await decideSuggestion(
        ctx,
        i.guild,
        s.id,
        status,
        i.options.getString('grund'),
        i.user.id,
      );
      return i.editReply({
        embeds: [okEmbed(t('Vorschlag #{number} aktualisiert.', { number: updated.number }))],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('rank')
      .setDescription('Level und XP anzeigen')
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied')),
    module: 'levels',
    async execute(ctx, i) {
      const user = i.options.getUser('mitglied') ?? i.user;
      const rt = await ctx.settings.get(i.guildId);
      const row = await ctx.prisma.levelMember.findUnique({
        where: { guildId_userId: { guildId: i.guildId, userId: user.id } },
      });
      if (!row)
        return i.reply({
          embeds: [errEmbed(t('{tag} hat noch keine XP.', { tag: user.tag }))],
          ephemeral: true,
        });
      const rank =
        (await ctx.prisma.levelMember.count({
          where: { guildId: i.guildId, excluded: false, xp: { gt: row.xp } },
        })) + 1;
      const lv = levelFromXp(row.xp, rt.settings.configs.levels.curve);
      const locale = intlLocale();
      const design = rt.settings.configs.levels.card;
      if (design.enabled) {
        await i.deferReply();
        const member = i.options.getMember('mitglied') ?? (user.id === i.user.id ? i.member : null);
        const card = await createCard(
          ctx,
          rt,
          'rank',
          { name: cardName(user, member), rank, ...lv, locale },
          user,
          member,
        );
        // Ohne Bild (z. B. fehlendes Recht „Dateien anhängen“) folgt unten die Textfassung
        const sent =
          card &&
          (await i.editReply({ files: [card] }).catch((err: unknown) => {
            ctx.logger.debug({ err }, 'Rangkarte nicht gesendet');
            return null;
          }));
        if (sent) return sent;
      }
      const pct = Math.floor((lv.current / lv.needed) * 20);
      const bar = '▰'.repeat(pct) + '▱'.repeat(20 - pct);
      const e = new EmbedBuilder()
        .setColor(COLORS.brand)
        .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .addFields(
          { name: t('Rang'), value: `#${rank}`, inline: true },
          { name: t('Level'), value: String(lv.level), inline: true },
          { name: t('XP gesamt'), value: row.xp.toLocaleString(locale), inline: true },
        )
        .setDescription(
          `${bar}\n${t('{current} / {needed} XP bis Level {level}', {
            current: lv.current.toLocaleString(locale),
            needed: lv.needed.toLocaleString(locale),
            level: lv.level + 1,
          })}`,
        );
      return i.deferred ? i.editReply({ embeds: [e] }) : i.reply({ embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder().setName('leaderboard').setDescription('Top 10 nach XP').setContexts(0),
    module: 'levels',
    async execute(ctx, i) {
      const rt = await ctx.settings.get(i.guildId);
      const rows = await ctx.prisma.levelMember.findMany({
        where: { guildId: i.guildId, excluded: false },
        orderBy: { xp: 'desc' },
        take: 10,
      });
      const lines = rows.map((r, idx) =>
        t('**{v}.** <@{userId}> · Level {level} · {v2} XP', {
          v: idx + 1,
          userId: r.userId,
          level: levelFromXp(r.xp, rt.settings.configs.levels.curve).level,
          v2: r.xp.toLocaleString('de-DE'),
        }),
      );
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.brand)
            .setTitle(t('🏆 Rangliste – {name}', { name: i.guild.name }))
            .setDescription(lines.join('\n') || t('Noch keine Einträge.')),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('remind')
      .setDescription('Erinnerungen verwalten')
      .addSubcommand((s) =>
        s
          .setName('neu')
          .setDescription('Neue Erinnerung')
          .addStringOption((o) => o.setName('in').setDescription('z. B. 10m, 2h, 1d').setRequired(true))
          .addStringOption((o) =>
            o.setName('text').setDescription('Woran soll ich erinnern?').setRequired(true).setMaxLength(1500),
          )
          .addStringOption((o) => o.setName('wiederholen').setDescription('Intervall, z. B. 1d (min. 1h)'))
          .addBooleanOption((o) => o.setName('per_dm').setDescription('Per Direktnachricht statt im Kanal')),
      )
      .addSubcommand((s) => s.setName('liste').setDescription('Deine offenen Erinnerungen'))
      .addSubcommand((s) =>
        s
          .setName('loeschen')
          .setDescription('Erinnerung löschen')
          .addStringOption((o) => o.setName('id').setDescription('ID aus der Liste').setRequired(true)),
      ),
    module: 'reminders',
    async execute(ctx, i) {
      const sub = i.options.getSubcommand();
      if (sub === 'liste') {
        const rows = await ctx.prisma.reminder.findMany({
          where: { userId: i.user.id, guildId: i.guildId, sentAt: null },
          orderBy: { remindAt: 'asc' },
          take: 20,
        });
        const lines = rows.map(
          (r) =>
            `\`${r.id.slice(-8)}\` <t:${Math.floor(r.remindAt.getTime() / 1000)}:R> – ${truncate(r.content, 80)}`,
        );
        return i.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.brand)
              .setTitle(t('Deine Erinnerungen'))
              .setDescription(lines.join('\n') || t('Keine offenen Erinnerungen.')),
          ],
          ephemeral: true,
        });
      }
      if (sub === 'loeschen') {
        const suffix = i.options.getString('id', true).trim();
        const rows = await ctx.prisma.reminder.findMany({ where: { userId: i.user.id, sentAt: null } });
        const match = rows.find((r) => r.id.endsWith(suffix));
        if (!match) return i.reply({ embeds: [errEmbed(t('Erinnerung nicht gefunden.'))], ephemeral: true });
        await ctx.prisma.reminder.delete({ where: { id: match.id } });
        return i.reply({ embeds: [okEmbed(t('Erinnerung gelöscht.'))], ephemeral: true });
      }
      const seconds = parseDuration(i.options.getString('in', true));
      if (!seconds || seconds < 60 || seconds > 3 * 365 * 86400)
        throw new ModerationError(t('Zeitraum zwischen 1 Minute und 3 Jahren angeben (z. B. 10m, 2h, 1d).'));
      const repeatRaw = i.options.getString('wiederholen');
      const repeat = repeatRaw ? parseDuration(repeatRaw) : 0;
      if (repeatRaw && (!repeat || repeat < 3600))
        throw new ModerationError(t('Wiederholung mindestens 1h.'));
      const rt = await ctx.settings.get(i.guildId);
      const open = await ctx.prisma.reminder.count({
        where: { userId: i.user.id, guildId: i.guildId, sentAt: null },
      });
      assertWithinLimit(rt.entitlements, 'reminders.perUser', open);
      const remindAt = new Date(Date.now() + seconds * 1000);
      await ctx.prisma.reminder.create({
        data: {
          guildId: i.guildId,
          userId: i.user.id,
          channelId: i.options.getBoolean('per_dm') ? null : i.channelId,
          content: i.options.getString('text', true),
          remindAt,
          repeatSeconds: repeat ?? 0,
        },
      });
      return i.reply({
        embeds: [okEmbed(t('Ich erinnere dich <t:{v}:R>.', { v: Math.floor(remindAt.getTime() / 1000) }))],
        ephemeral: true,
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('tag')
      .setDescription('Tags anzeigen und verwalten')
      .setContexts(0)
      .addSubcommand((s) =>
        s
          .setName('zeigen')
          .setDescription('Tag anzeigen')
          .addStringOption((o) =>
            o.setName('name').setDescription('Name').setRequired(true).setAutocomplete(true),
          )
          .addStringOption((o) => o.setName('argumente').setDescription('Argumente für den Tag')),
      )
      .addSubcommand((s) => s.setName('liste').setDescription('Alle Tags'))
      .addSubcommand((s) =>
        s.setName('erstellen').setDescription('Neuen Tag erstellen (öffnet ein Formular)'),
      )
      .addSubcommand((s) =>
        s
          .setName('loeschen')
          .setDescription('Tag löschen')
          .addStringOption((o) =>
            o.setName('name').setDescription('Name').setRequired(true).setAutocomplete(true),
          ),
      ),
    module: 'customCommands',
    async autocomplete(ctx, i) {
      const rt = await ctx.settings.get(i.guildId);
      const q = i.options.getFocused().toLowerCase();
      const names = [...new Set([...rt.commands.values()].map((c) => c.name))]
        .filter((n) => n.includes(q))
        .slice(0, 25);
      return i.respond(names.map((n) => ({ name: n, value: n })));
    },
    async execute(ctx, i) {
      const sub = i.options.getSubcommand();
      const rt = await ctx.settings.get(i.guildId);
      if (sub === 'liste') {
        const names = [...new Set([...rt.commands.values()].map((c) => c.name))].sort();
        return i.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.brand)
              .setTitle(t('Tags ({count})', { count: names.length }))
              .setDescription(truncate(names.map((n) => `\`${n}\``).join(' ') || t('Keine Tags.'), 4000)),
          ],
          ephemeral: true,
        });
      }
      const canManage = i.memberPermissions.has(PermissionFlagsBits.ManageMessages);
      if (sub === 'erstellen') {
        if (!canManage)
          throw new ModerationError(t('Zum Erstellen von Tags benötigst du „Nachrichten verwalten“.'));
        const modal = new ModalBuilder()
          .setCustomId('tag:create')
          .setTitle(t('Neuen Tag erstellen'))
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('name')
                .setLabel('Name')
                .setStyle(TextInputStyle.Short)
                .setMaxLength(32)
                .setRequired(true),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('content')
                .setLabel(t('Inhalt (TagScript erlaubt)'))
                .setStyle(TextInputStyle.Paragraph)
                .setMaxLength(4000)
                .setRequired(true),
            ),
          );
        return i.showModal(modal);
      }
      const name = i.options.getString('name', true).toLowerCase();
      if (sub === 'loeschen') {
        if (!canManage) throw new ModerationError(t('Dafür benötigst du „Nachrichten verwalten“.'));
        const { count } = await ctx.prisma.customCommand.deleteMany({ where: { guildId: i.guildId, name } });
        ctx.settings.invalidate(i.guildId);
        return i.reply({
          embeds: [
            count ? okEmbed(t('Tag `{name}` gelöscht.', { name })) : errEmbed(t('Tag nicht gefunden.')),
          ],
          ephemeral: true,
        });
      }
      const cmd = rt.commands.get(name);
      if (!cmd)
        return i.reply({ embeds: [errEmbed(t('Tag `{name}` existiert nicht.', { name }))], ephemeral: true });
      if (!i.channel) return;
      const args = (i.options.getString('argumente') ?? '').split(/\s+/).filter(Boolean);
      const out = await runCustomCommand(ctx, rt, cmd, {
        guild: i.guild,
        channel: i.channel,
        user: i.user,
        member: i.member,
        args,
      });
      if (out.error) return i.reply({ embeds: [errEmbed(out.error)], ephemeral: true });
      if (!out.message) return i.reply({ content: '✅', ephemeral: true });
      if (out.dm) {
        await i.user.send(out.message).catch(() => undefined);
        return i.reply({ content: t('📬 Per DM gesendet.'), ephemeral: true });
      }
      return i.reply({ ...out.message, ephemeral: out.ephemeral } as never);
    },
  },
];

/** Verarbeitet das Tag-Erstellungsformular. */
export async function handleTagModal(ctx: BotContext, i: ModalSubmitInteraction<'cached'>): Promise<void> {
  const name = i.fields.getTextInputValue('name').trim().toLowerCase();
  const content = i.fields.getTextInputValue('content');
  if (!commandNameSchema.safeParse(name).success) {
    await i.reply({
      embeds: [errEmbed(t('Ungültiger Name: nur Kleinbuchstaben, Zahlen, - und _.'))],
      ephemeral: true,
    });
    return;
  }
  const rt = await ctx.settings.get(i.guildId);
  const count = await ctx.prisma.customCommand.count({ where: { guildId: i.guildId } });
  if (count >= getLimit(rt.entitlements, 'customCommands.count')) {
    await i.reply({
      embeds: [errEmbed(t('Limit für Custom Commands/Tags erreicht. Mit Premium sind mehr möglich.'))],
      ephemeral: true,
    });
    return;
  }
  const data: CustomCommandInput = {
    name,
    kind: 'tag',
    description: '',
    aliases: [],
    responses: [content],
    replyEphemeral: false,
    deleteTrigger: false,
    cooldownSeconds: 0,
    allowedRoleIds: [],
    deniedRoleIds: [],
    allowedChannelIds: [],
    deniedChannelIds: [],
    enabled: true,
  };
  try {
    await ctx.prisma.customCommand.create({
      data: {
        guildId: i.guildId,
        name,
        kind: 'tag',
        aliases: [],
        data: data as object,
        createdBy: i.user.id,
      },
    });
  } catch {
    await i.reply({
      embeds: [errEmbed(t('Ein Tag `{name}` existiert bereits.', { name }))],
      ephemeral: true,
    });
    return;
  }
  ctx.settings.invalidate(i.guildId);
  await i.reply({
    embeds: [okEmbed(t('Tag `{name}` erstellt. Nutze `/tag zeigen {name}`.', { name }))],
    ephemeral: true,
  });
}
