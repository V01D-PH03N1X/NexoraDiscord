import {
  t,
  MONTH_NAMES_DE,
  daysUntilBirthday,
  formatBirthday,
  upcomingBirthdays,
  validateBirthday,
} from '@nexora/shared';
import {
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type User,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed, okEmbed } from '../lib/embeds.js';
import { birthdayLine, refreshBirthdayList } from '../modules/birthday-list.js';
import type { SlashCommand } from './types.js';

const TIMEZONES: string[] = (() => {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return ['UTC', 'Europe/Berlin'];
  }
})();
const isTimezone = (tz: string) => TIMEZONES.includes(tz) || tz === 'UTC';

const monthChoices = MONTH_NAMES_DE.map((name, idx) => ({ name, value: idx + 1 }));

const builder = new SlashCommandBuilder()
  .setName('birthday')
  .setDescription('Geburtstage eintragen und anzeigen')
  .setContexts(0)
  .addSubcommand((s) =>
    s
      .setName('set')
      .setDescription('Deinen Geburtstag eintragen')
      .addIntegerOption((o) =>
        o.setName('tag').setDescription('Tag').setRequired(true).setMinValue(1).setMaxValue(31),
      )
      .addIntegerOption((o) =>
        o
          .setName('monat')
          .setDescription('Monat')
          .setRequired(true)
          .addChoices(...monthChoices),
      )
      .addIntegerOption((o) =>
        o
          .setName('jahr')
          .setDescription('Geburtsjahr (optional, für die Altersanzeige)')
          .setMinValue(1900)
          .setMaxValue(2100),
      )
      .addStringOption((o) =>
        o.setName('zeitzone').setDescription('Deine Zeitzone, z. B. Europe/Berlin').setAutocomplete(true),
      ),
  )
  .addSubcommand((s) => s.setName('remove').setDescription('Deinen Geburtstag löschen'))
  .addSubcommand((s) =>
    s
      .setName('show')
      .setDescription('Geburtstag anzeigen')
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied (leer = du)')),
  )
  .addSubcommand((s) => s.setName('upcoming').setDescription('Die nächsten Geburtstage auf diesem Server'))
  .addSubcommand((s) =>
    s
      .setName('admin-set')
      .setDescription('Geburtstag eines Mitglieds eintragen (Server verwalten)')
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true))
      .addIntegerOption((o) =>
        o.setName('tag').setDescription('Tag').setRequired(true).setMinValue(1).setMaxValue(31),
      )
      .addIntegerOption((o) =>
        o
          .setName('monat')
          .setDescription('Monat')
          .setRequired(true)
          .addChoices(...monthChoices),
      )
      .addIntegerOption((o) =>
        o.setName('jahr').setDescription('Geburtsjahr (optional)').setMinValue(1900).setMaxValue(2100),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName('admin-remove')
      .setDescription('Geburtstag eines Mitglieds löschen (Server verwalten)')
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
  );

async function save(ctx: BotContext, i: ChatInputCommandInteraction<'cached'>, user: User, self: boolean) {
  const rt = await ctx.settings.get(i.guildId);
  const cfg = rt.settings.configs.birthdays;
  const day = i.options.getInteger('tag', true);
  const month = i.options.getInteger('monat', true);
  const year = cfg.allowYear ? i.options.getInteger('jahr') : null;
  const tz = self ? i.options.getString('zeitzone') : null;
  if (self && cfg.allowedRoleIds.length && !cfg.allowedRoleIds.some((r) => i.member.roles.cache.has(r))) {
    return i.reply({
      embeds: [errEmbed(t('Dir fehlt eine Rolle, um einen Geburtstag einzutragen.'))],
      ephemeral: true,
    });
  }
  const invalid = validateBirthday(month, day, year);
  if (invalid) return i.reply({ embeds: [errEmbed(invalid)], ephemeral: true });
  if (tz && !isTimezone(tz))
    return i.reply({
      embeds: [errEmbed(t('Unbekannte Zeitzone. Wähle eine aus der Liste, z. B. Europe/Berlin.'))],
      ephemeral: true,
    });

  const member = await i.guild.members.fetch(user.id).catch(() => null);
  const username = member?.displayName ?? user.globalName ?? user.username;
  const existing = await ctx.prisma.birthday.findUnique({
    where: { guildId_userId: { guildId: i.guildId, userId: user.id } },
  });
  // Wird das Datum geändert, darf im selben Jahr erneut gratuliert werden.
  const changed = !existing || existing.month !== month || existing.day !== day;
  const data = {
    username,
    month,
    day,
    year,
    ...(tz !== null ? { timezone: tz } : {}),
    ...(changed ? { lastAnnouncedYear: null } : {}),
  };
  await ctx.prisma.birthday.upsert({
    where: { guildId_userId: { guildId: i.guildId, userId: user.id } },
    create: { guildId: i.guildId, userId: user.id, ...data, timezone: tz },
    update: data,
  });
  void refreshBirthdayList(ctx, i.guildId);
  const who = self ? t('Dein Geburtstag') : t('Geburtstag von <@{id}>', { id: user.id });
  const zone = tz ? t(' (Zeitzone {tz})', { tz }) : '';
  return i.reply({
    embeds: [okEmbed(`${who}: **${formatBirthday(month, day, year)}**${zone} ${t('gespeichert.')}`)],
    ephemeral: true,
    allowedMentions: { parse: [] },
  });
}

export const birthdayCommands: SlashCommand[] = [
  {
    data: builder,
    module: 'birthdays',
    async autocomplete(_ctx, i) {
      const q = i.options.getFocused().toLowerCase();
      const hits = TIMEZONES.filter((tz) => tz.toLowerCase().includes(q)).slice(0, 25);
      await i.respond(hits.map((tz) => ({ name: tz, value: tz })));
    },
    async execute(ctx, i) {
      const sub = i.options.getSubcommand();
      const isAdmin = i.memberPermissions.has(PermissionFlagsBits.ManageGuild);

      if (sub === 'set') return save(ctx, i, i.user, true);
      if (sub === 'admin-set') {
        if (!isAdmin)
          return i.reply({ embeds: [errEmbed(t('Dafür brauchst du „Server verwalten“.'))], ephemeral: true });
        return save(ctx, i, i.options.getUser('mitglied', true), false);
      }
      if (sub === 'remove' || sub === 'admin-remove') {
        if (sub === 'admin-remove' && !isAdmin)
          return i.reply({ embeds: [errEmbed(t('Dafür brauchst du „Server verwalten“.'))], ephemeral: true });
        const userId = sub === 'remove' ? i.user.id : i.options.getUser('mitglied', true).id;
        const res = await ctx.prisma.birthday.deleteMany({ where: { guildId: i.guildId, userId } });
        if (res.count) void refreshBirthdayList(ctx, i.guildId);
        return i.reply({
          embeds: [
            res.count
              ? okEmbed(t('Geburtstag gelöscht.'))
              : errEmbed(t('Es ist kein Geburtstag eingetragen.')),
          ],
          ephemeral: true,
        });
      }

      const rt = await ctx.settings.get(i.guildId);
      const guildTz = rt.settings.configs.general.timezone;
      if (sub === 'show') {
        const user = i.options.getUser('mitglied') ?? i.user;
        const b = await ctx.prisma.birthday.findUnique({
          where: { guildId_userId: { guildId: i.guildId, userId: user.id } },
        });
        if (!b)
          return i.reply({
            embeds: [
              errEmbed(
                user.id === i.user.id
                  ? t('Du hast noch keinen Geburtstag eingetragen. Nutze `/birthday set`.')
                  : t('Für dieses Mitglied ist kein Geburtstag eingetragen.'),
              ),
            ],
            ephemeral: true,
          });
        const days = daysUntilBirthday(
          b,
          new Date(),
          (rt.settings.configs.birthdays.useMemberTimezone && b.timezone) || guildTz,
        );
        const when = days === 0 ? t('🎉 heute') : days === 1 ? t('morgen') : t('in {days} Tagen', { days });
        // Das Geburtsjahr anderer Mitglieder wird nicht angezeigt.
        const date = formatBirthday(b.month, b.day, user.id === i.user.id ? b.year : null);
        return i.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.brand)
              .setDescription(`🎂 <@${user.id}>: **${date}** – ${when}`),
          ],
          ephemeral: true,
          allowedMentions: { parse: [] },
        });
      }

      // upcoming
      const rows = await ctx.prisma.birthday.findMany({ where: { guildId: i.guildId }, take: 5000 });
      const list = upcomingBirthdays(
        rows,
        new Date(),
        guildTz,
        rt.settings.configs.birthdays.useMemberTimezone,
      ).slice(0, 15);
      if (list.length === 0)
        return i.reply({
          embeds: [errEmbed(t('Noch keine Geburtstage eingetragen. Nutze `/birthday set`.'))],
          ephemeral: true,
        });
      return i.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(COLORS.brand)
            .setTitle(t('🎂 Nächste Geburtstage'))
            .setDescription(list.map(birthdayLine).join('\n')),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },
];
