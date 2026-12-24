import { t } from '@nexora/shared';
import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { okEmbed } from '../lib/embeds.js';
import { postQuestion } from '../modules/qotd.js';
import type { SlashCommand } from './types.js';

export const qotdCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('qotd')
      .setDescription('Jetzt eine Frage des Tages stellen')
      .setContexts(0)
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
    module: 'qotd',
    async execute(ctx, i) {
      await i.deferReply({ ephemeral: true });
      const { url, threadFailed } = await postQuestion(ctx, i.guild);
      const lines = [
        t('Die [Frage]({url}) ist gestellt.', { url }),
        threadFailed &&
          t('Den Thread konnte ich nicht öffnen. Mir fehlt das Recht „Öffentliche Threads erstellen“.'),
      ].filter(Boolean);
      return i.editReply({ embeds: [okEmbed(lines.join('\n'))] });
    },
  },
];
