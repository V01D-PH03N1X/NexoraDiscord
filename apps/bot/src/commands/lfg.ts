import { LFG_MAX_SLOTS, LFG_MIN_SLOTS, t } from '@nexora/shared';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, messageLink } from 'discord.js';
import { infoEmbed, okEmbed, truncate } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { LFG_PREFIX, startSearch } from '../modules/lfg.js';
import type { SlashCommand } from './types.js';

export const lfgCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('lfg')
      .setDescription('Mitspieler für ein Spiel suchen')
      .setContexts(0)
      .addStringOption((o) =>
        o
          .setName('spiel')
          .setDescription('Was möchtest du spielen?')
          .setRequired(true)
          .setMaxLength(60)
          .setAutocomplete(true),
      )
      .addIntegerOption((o) =>
        o
          .setName('plaetze')
          .setDescription('Größe der Gruppe, dich eingeschlossen')
          .setRequired(true)
          .setMinValue(LFG_MIN_SLOTS)
          .setMaxValue(LFG_MAX_SLOTS),
      )
      .addStringOption((o) =>
        o.setName('text').setDescription('Weitere Angaben, z. B. Modus oder Rang').setMaxLength(300),
      )
      .addBooleanOption((o) =>
        o.setName('sprachkanal').setDescription('Eigenen Sprachkanal anlegen (Standard: ja)'),
      ),
    module: 'lfg',
    async execute(ctx, i) {
      if (!i.channel) throw new UserError(t('Hier kann ich keine Suche starten.'));
      await i.deferReply({ ephemeral: true });
      const res = await startSearch(ctx, i.member, i.channel, {
        game: i.options.getString('spiel', true),
        slots: i.options.getInteger('plaetze', true),
        note: i.options.getString('text'),
        voice: i.options.getBoolean('sprachkanal') ?? true,
      });
      if (res.existing) {
        const { id, channelId, messageId } = res.existing;
        const url = messageId ? messageLink(channelId, messageId, i.guildId) : null;
        return i.editReply({
          embeds: [
            infoEmbed(
              url
                ? t('Du hast schon eine [offene Suche]({url}).', { url })
                : t('Du hast schon eine offene Suche.'),
            ),
          ],
          components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder()
                .setCustomId(`${LFG_PREFIX}close:${id}`)
                .setLabel(t('Alte Suche beenden'))
                .setStyle(ButtonStyle.Danger),
            ),
          ],
        });
      }
      const lines = [
        t('Deine [Suche]({url}) ist online.', { url: res.url }),
        res.voiceChannelId && t('Euer Sprachkanal: {channel}', { channel: `<#${res.voiceChannelId}>` }),
        res.voiceFailed &&
          t('Den Sprachkanal konnte ich nicht anlegen. Mir fehlt vielleicht das Recht „Kanäle verwalten“.'),
      ].filter(Boolean);
      return i.editReply({ embeds: [okEmbed(lines.join('\n'))] });
    },
    async autocomplete(ctx, i) {
      const { games } = (await ctx.settings.get(i.guildId)).settings.configs.lfg;
      const typed = i.options.getFocused();
      const hits = games.filter((g) => g.toLowerCase().includes(typed.toLowerCase())).slice(0, 25);
      return i.respond(hits.map((g) => ({ name: truncate(g, 100), value: g })));
    },
  },
];
