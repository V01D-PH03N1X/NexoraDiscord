import { randomInt } from 'node:crypto';
import { EmbedBuilder, SlashCommandBuilder, type GuildMember } from 'discord.js';
import { COLORS, errEmbed } from '../lib/embeds.js';
import type { SlashCommand } from './types.js';
import { t } from '@nexora/shared';

const ts = (d: Date | null | undefined, style = 'R') =>
  d ? `<t:${Math.floor(d.getTime() / 1000)}:${style}>` : '–';

const EIGHTBALL = [
  'Ja, absolut.',
  'Ohne Zweifel.',
  'Sehr wahrscheinlich.',
  'Die Zeichen stehen gut.',
  'Frag später noch einmal.',
  'Konzentriere dich und frag erneut.',
  'Darauf würde ich nicht wetten.',
  'Meine Quellen sagen nein.',
  'Sehr zweifelhaft.',
  'Eher nicht.',
];

export const infoCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('userinfo')
      .setDescription('Informationen zu einem Benutzer')
      .setContexts(0)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied')),
    async execute(_ctx, i) {
      const user = await (i.options.getUser('mitglied') ?? i.user).fetch();
      const member = (i.options.getMember('mitglied') ??
        (i.options.getUser('mitglied') ? null : i.member)) as GuildMember | null;
      const e = new EmbedBuilder()
        .setColor(member?.displayColor || COLORS.brand)
        .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .setThumbnail(user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'ID', value: user.id, inline: true },
          { name: t('Account erstellt'), value: ts(user.createdAt), inline: true },
        );
      if (member) {
        e.addFields({ name: t('Beigetreten'), value: ts(member.joinedAt), inline: true });
        const roles = member.roles.cache
          .filter((r) => r.id !== i.guildId)
          .sort((a, b) => b.position - a.position)
          .map((r) => r.toString());
        e.addFields({
          name: t('Rollen ({count})', { count: roles.length }),
          value: roles.slice(0, 20).join(' ') || '–',
        });
        if (member.communicationDisabledUntil && member.communicationDisabledUntil > new Date())
          e.addFields({ name: t('Timeout bis'), value: ts(member.communicationDisabledUntil, 'F') });
      }
      return i.reply({ embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('serverinfo')
      .setDescription('Informationen zum Server')
      .setContexts(0),
    async execute(_ctx, i) {
      const g = i.guild;
      const owner = await g.fetchOwner().catch(() => null);
      const e = new EmbedBuilder()
        .setColor(COLORS.brand)
        .setAuthor({ name: g.name, iconURL: g.iconURL() ?? undefined })
        .setThumbnail(g.iconURL({ size: 256 }))
        .addFields(
          { name: t('Eigentümer'), value: owner ? owner.user.tag : g.ownerId, inline: true },
          { name: t('Mitglieder'), value: String(g.memberCount), inline: true },
          { name: t('Erstellt'), value: ts(g.createdAt), inline: true },
          { name: t('Kanäle'), value: String(g.channels.cache.size), inline: true },
          { name: t('Rollen'), value: String(g.roles.cache.size - 1), inline: true },
          {
            name: t('Boosts'),
            value: t('{v} (Stufe {premiumTier})', {
              v: g.premiumSubscriptionCount ?? 0,
              premiumTier: g.premiumTier,
            }),
            inline: true,
          },
        )
        .setFooter({ text: `ID: ${g.id}` });
      return i.reply({ embeds: [e] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('avatar')
      .setDescription('Avatar eines Benutzers anzeigen')
      .addUserOption((o) => o.setName('benutzer').setDescription('Benutzer')),
    async execute(_ctx, i) {
      const user = i.options.getUser('benutzer') ?? i.user;
      const url = user.displayAvatarURL({ size: 1024 });
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.brand)
            .setTitle(t('Avatar von {tag}', { tag: user.tag }))
            .setURL(url)
            .setImage(url),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('banner')
      .setDescription('Profilbanner eines Benutzers anzeigen')
      .addUserOption((o) => o.setName('benutzer').setDescription('Benutzer')),
    async execute(_ctx, i) {
      const user = await (i.options.getUser('benutzer') ?? i.user).fetch(true);
      const url = user.bannerURL({ size: 1024 });
      if (!url)
        return i.reply({
          embeds: [errEmbed(t('{tag} hat kein Banner.', { tag: user.tag }))],
          ephemeral: true,
        });
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(user.accentColor ?? COLORS.brand)
            .setTitle(t('Banner von {tag}', { tag: user.tag }))
            .setImage(url),
        ],
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('8ball')
      .setDescription('Die magische Kugel befragen')
      .addStringOption((o) =>
        o.setName('frage').setDescription('Deine Frage').setRequired(true).setMaxLength(200),
      ),
    module: 'fun',
    async execute(_ctx, i) {
      const q = i.options.getString('frage', true);
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.brand)
            .setDescription(`❓ ${q}\n🎱 **${t(EIGHTBALL[randomInt(EIGHTBALL.length)]!)}**`),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('roll')
      .setDescription('Würfeln (z. B. 2d6)')
      .addStringOption((o) => o.setName('wurf').setDescription('Format NdS, Standard 1d6')),
    module: 'fun',
    async execute(_ctx, i) {
      const m = /^(\d{1,2})?d(\d{1,4})$/i.exec(i.options.getString('wurf') ?? '1d6');
      if (!m) return i.reply({ embeds: [errEmbed(t('Format: NdS, z. B. 2d20'))], ephemeral: true });
      const n = Math.min(Number(m[1] ?? 1), 20);
      const sides = Math.max(2, Number(m[2]));
      const rolls = Array.from({ length: n }, () => randomInt(1, sides + 1));
      return i.reply(`🎲 ${rolls.join(' + ')}${n > 1 ? ` = **${rolls.reduce((a, b) => a + b, 0)}**` : ''}`);
    },
  },
  {
    data: new SlashCommandBuilder().setName('coinflip').setDescription('Münze werfen'),
    module: 'fun',
    async execute(_ctx, i) {
      return i.reply(randomInt(2) ? t('🪙 **Kopf**') : t('🪙 **Zahl**'));
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('choose')
      .setDescription('Zufällige Auswahl')
      .addStringOption((o) =>
        o.setName('optionen').setDescription('Mit Komma getrennt').setRequired(true).setMaxLength(500),
      ),
    module: 'fun',
    async execute(_ctx, i) {
      const opts = i.options
        .getString('optionen', true)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (opts.length < 2)
        return i.reply({ embeds: [errEmbed(t('Mindestens zwei Optionen angeben.'))], ephemeral: true });
      return i.reply({
        content: t('🤔 Ich wähle: **{v}**', { v: opts[randomInt(opts.length)] }),
        allowedMentions: { parse: [] },
      });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('poll')
      .setDescription('Umfrage erstellen (Discord-Umfrage)')
      .setContexts(0)
      .addStringOption((o) => o.setName('frage').setDescription('Frage').setRequired(true).setMaxLength(300))
      .addStringOption((o) =>
        o
          .setName('antworten')
          .setDescription('Antworten mit | getrennt (2–10)')
          .setRequired(true)
          .setMaxLength(1000),
      )
      .addIntegerOption((o) =>
        o.setName('stunden').setDescription('Laufzeit in Stunden (1–768)').setMinValue(1).setMaxValue(768),
      )
      .addBooleanOption((o) => o.setName('mehrfach').setDescription('Mehrfachauswahl erlauben')),
    module: 'fun',
    async execute(_ctx, i) {
      const answers = i.options
        .getString('antworten', true)
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      if (answers.length < 2)
        return i.reply({ embeds: [errEmbed(t('Mindestens zwei Antworten angeben.'))], ephemeral: true });
      return i.reply({
        poll: {
          question: { text: i.options.getString('frage', true) },
          answers: answers.map((text) => ({ text: text.slice(0, 55) })),
          duration: i.options.getInteger('stunden') ?? 24,
          allowMultiselect: i.options.getBoolean('mehrfach') ?? false,
        },
      });
    },
  },
];
