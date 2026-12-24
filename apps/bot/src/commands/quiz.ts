import { t } from '@nexora/shared';
import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { COLORS, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { startQuiz, stopQuiz } from '../modules/quiz.js';
import type { SlashCommand } from './types.js';

export const quizCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('quiz')
      .setDescription('Quizfragen für alle im Kanal')
      .setContexts(0)
      .addSubcommand((s) =>
        s
          .setName('start')
          .setDescription('Quiz starten')
          .addIntegerOption((o) =>
            o
              .setName('anzahl')
              .setDescription('Anzahl der Fragen (Standard: 1)')
              .setMinValue(1)
              .setMaxValue(10),
          ),
      )
      .addSubcommand((s) => s.setName('stop').setDescription('Laufendes Quiz beenden'))
      .addSubcommand((s) => s.setName('top').setDescription('Bestenliste anzeigen')),
    module: 'quiz',
    async execute(ctx, i) {
      const sub = i.options.getSubcommand();
      if (sub === 'top') {
        const rows = await ctx.prisma.quizScore.findMany({
          where: { guildId: i.guildId },
          orderBy: [{ points: 'desc' }, { correct: 'desc' }],
          take: 10,
        });
        return i.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.brand)
              .setTitle(t('🧠 Quiz-Bestenliste'))
              .setDescription(
                rows
                  .map((r, n) =>
                    t('**{rank}.** <@{user}> · {points} Punkte · {correct} richtig', {
                      rank: n + 1,
                      user: r.userId,
                      points: r.points,
                      correct: r.correct,
                    }),
                  )
                  .join('\n') || t('Noch keine Einträge.'),
              ),
          ],
          allowedMentions: { parse: [] },
        });
      }
      if (!i.channel) throw new UserError(t('Diesen Kanal kann ich nicht sehen.'));
      if (sub === 'stop') {
        await stopQuiz(
          ctx,
          i.channelId,
          i.user.id,
          i.memberPermissions.has(PermissionFlagsBits.ManageMessages),
        );
        return i.reply({ embeds: [okEmbed(t('Das Quiz endet nach dieser Frage.'))] });
      }
      const rt = await ctx.settings.get(i.guildId);
      await startQuiz(ctx, rt, i.channel, i.user.id, i.options.getInteger('anzahl') ?? 1);
      return i.reply({ embeds: [okEmbed(t('Los geht es!'))], ephemeral: true });
    },
  },
];
