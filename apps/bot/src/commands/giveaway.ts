import {
  GIVEAWAY_MAX_SECONDS,
  GIVEAWAY_MIN_SECONDS,
  giveawayInputSchema,
  parseDuration,
  t,
} from '@nexora/shared';
import { ChannelType, SlashCommandBuilder, type SlashCommandSubcommandBuilder } from 'discord.js';
import { okEmbed, truncate } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import {
  cancelGiveaway,
  endGiveaway,
  mayManageGiveaways,
  rerollGiveaway,
  startGiveaway,
} from '../modules/giveaways.js';
import type { SlashCommand } from './types.js';

const pickGiveaway = (s: SlashCommandSubcommandBuilder) =>
  s.addStringOption((o) =>
    o.setName('gewinnspiel').setDescription('Welches Gewinnspiel?').setRequired(true).setAutocomplete(true),
  );

export const giveawayCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('giveaway')
      .setDescription('Gewinnspiele starten und auslosen')
      .setContexts(0)
      .addSubcommand((s) =>
        s
          .setName('start')
          .setDescription('Neues Gewinnspiel starten')
          .addStringOption((o) =>
            o.setName('preis').setDescription('Was gibt es zu gewinnen?').setRequired(true).setMaxLength(200),
          )
          .addStringOption((o) =>
            o.setName('dauer').setDescription('z. B. 30m, 12h, 7d').setRequired(true).setMaxLength(20),
          )
          .addIntegerOption((o) =>
            o
              .setName('gewinner')
              .setDescription('Wie viele Personen gewinnen? (Standard: 1)')
              .setMinValue(1)
              .setMaxValue(20),
          )
          .addRoleOption((o) =>
            o.setName('rolle').setDescription('Nur Mitglieder mit dieser Rolle dürfen mitmachen'),
          )
          .addIntegerOption((o) =>
            o.setName('level').setDescription('Mindestlevel zum Mitmachen').setMinValue(1).setMaxValue(500),
          )
          .addChannelOption((o) =>
            o
              .setName('kanal')
              .setDescription('Kanal (Standard: dieser)')
              .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
          )
          .addStringOption((o) =>
            o.setName('beschreibung').setDescription('Weitere Angaben').setMaxLength(1000),
          ),
      )
      .addSubcommand((s) =>
        pickGiveaway(s.setName('end').setDescription('Gewinnspiel sofort beenden und auslosen')),
      )
      .addSubcommand((s) => pickGiveaway(s.setName('reroll').setDescription('Eine weitere Person auslosen')))
      .addSubcommand((s) =>
        pickGiveaway(s.setName('cancel').setDescription('Gewinnspiel ohne Auslosung abbrechen')),
      ),
    module: 'giveaways',
    async execute(ctx, i) {
      if (!mayManageGiveaways(i.member, await ctx.settings.get(i.guildId)))
        throw new UserError(
          t('Dafür brauchst du das Recht „Server verwalten“ oder eine im Dashboard festgelegte Rolle.'),
        );
      await i.deferReply({ ephemeral: true });
      const sub = i.options.getSubcommand();
      if (sub === 'start') {
        const durationSeconds = parseDuration(i.options.getString('dauer', true)) ?? 0;
        if (durationSeconds < GIVEAWAY_MIN_SECONDS || durationSeconds > GIVEAWAY_MAX_SECONDS)
          throw new UserError(t('Die Dauer muss zwischen 1 Minute und 60 Tagen liegen, z. B. 12h oder 7d.'));
        const input = giveawayInputSchema.safeParse({
          channelId: i.options.getChannel('kanal')?.id ?? i.channelId,
          prize: i.options.getString('preis', true),
          description: i.options.getString('beschreibung') ?? '',
          winnerCount: i.options.getInteger('gewinner') ?? 1,
          durationSeconds,
          requiredRoleId: i.options.getRole('rolle')?.id ?? null,
          minLevel: i.options.getInteger('level') ?? 0,
        });
        if (!input.success) throw new UserError(t(input.error.issues[0]!.message));
        const { url } = await startGiveaway(ctx, i.guild, i.user.id, input.data);
        return i.editReply({ embeds: [okEmbed(t('Das [Gewinnspiel]({url}) läuft.', { url }))] });
      }
      const id = i.options.getString('gewinnspiel', true);
      if (sub === 'end') {
        await endGiveaway(ctx, i.guild, id);
        return i.editReply({ embeds: [okEmbed(t('Das Gewinnspiel ist beendet.'))] });
      }
      if (sub === 'reroll') {
        const user = await rerollGiveaway(ctx, i.guild, id);
        return i.editReply({ embeds: [okEmbed(t('Neu ausgelost: {user}', { user: `<@${user}>` }))] });
      }
      await cancelGiveaway(ctx, i.guild, id);
      return i.editReply({ embeds: [okEmbed(t('Das Gewinnspiel ist abgebrochen.'))] });
    },
    async autocomplete(ctx, i) {
      const rows = mayManageGiveaways(i.member, await ctx.settings.get(i.guildId))
        ? await ctx.prisma.giveaway.findMany({
            where: {
              guildId: i.guildId,
              status: i.options.getSubcommand() === 'reroll' ? 'ENDED' : 'RUNNING',
              prize: { contains: i.options.getFocused(), mode: 'insensitive' },
            },
            orderBy: { endsAt: 'desc' },
            take: 25,
          })
        : [];
      return i.respond(rows.map((g) => ({ name: truncate(g.prize, 100), value: g.id })));
    },
  },
];
