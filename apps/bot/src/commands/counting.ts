import { t } from '@nexora/shared';
import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { infoEmbed, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { COUNTING_MAX, setCount } from '../modules/counting.js';
import type { SlashCommand } from './types.js';

export const countingCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('counting')
      .setDescription('Zählkanal')
      .setContexts(0)
      .addSubcommand((s) => s.setName('info').setDescription('Aktuelle Zahl und Rekord anzeigen'))
      .addSubcommand((s) =>
        s
          .setName('set')
          .setDescription('Stand ändern (Server verwalten)')
          .addIntegerOption((o) =>
            o
              .setName('stand')
              .setDescription('Zuletzt gezählte Zahl')
              .setRequired(true)
              .setMinValue(0)
              .setMaxValue(COUNTING_MAX - 1),
          ),
      ),
    module: 'counting',
    async execute(ctx, i) {
      const { channelId } = (await ctx.settings.get(i.guildId)).settings.configs.counting;
      if (!channelId) throw new UserError(t('Der Zählkanal ist noch nicht eingerichtet.'));
      if (i.options.getSubcommand() === 'set') {
        if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild))
          throw new UserError(t('Dafür brauchst du das Recht „Server verwalten“.'));
        const current = i.options.getInteger('stand', true);
        await setCount(ctx, i.guildId, channelId, current);
        return i.reply({
          embeds: [
            okEmbed(
              t('Weiter geht es in {channel} mit **{n}**.', { channel: `<#${channelId}>`, n: current + 1 }),
            ),
          ],
        });
      }
      const s = await ctx.prisma.countingState.findUnique({ where: { guildId: i.guildId } });
      return i.reply({
        embeds: [
          infoEmbed(
            t('Nächste Zahl in {channel}: **{n}** · Rekord: **{record}**', {
              channel: `<#${channelId}>`,
              n: (s?.channelId === channelId ? s.current : 0) + 1,
              record: s?.record ?? 0,
            }),
          ),
        ],
      });
    },
  },
];
