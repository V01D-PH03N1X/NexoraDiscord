import { SlashCommandBuilder } from 'discord.js';
import { errEmbed, infoEmbed } from '../lib/embeds.js';
import {
  TicketError,
  assertMayClose,
  claimTicket,
  closeTicket,
  setTicketMember,
  ticketOfChannel,
} from '../modules/tickets.js';
import type { SlashCommand } from './types.js';

const builder = new SlashCommandBuilder()
  .setName('ticket')
  .setDescription('Das Ticket in diesem Kanal bearbeiten')
  .setContexts(0)
  .addSubcommand((s) =>
    s
      .setName('close')
      .setDescription('Ticket schließen und Protokoll ablegen')
      .addStringOption((o) => o.setName('grund').setDescription('Grund').setMaxLength(500)),
  )
  .addSubcommand((s) => s.setName('claim').setDescription('Ticket übernehmen oder wieder abgeben'))
  .addSubcommand((s) =>
    s
      .setName('add')
      .setDescription('Weiteres Mitglied ins Ticket holen')
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
  )
  .addSubcommand((s) =>
    s
      .setName('remove')
      .setDescription('Mitglied wieder aus dem Ticket entfernen')
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
  );

export const ticketCommands: SlashCommand[] = [
  {
    data: builder,
    module: 'tickets',
    async execute(ctx, i) {
      try {
        const ticket = await ticketOfChannel(ctx, i.guildId, i.channelId);
        const sub = i.options.getSubcommand();
        if (sub === 'close') {
          await assertMayClose(ctx, i.member, ticket);
          await i.deferReply({ ephemeral: true });
          return await closeTicket(ctx, i.guild, ticket.id, i.user.id, i.options.getString('grund'));
        }
        const text =
          sub === 'claim'
            ? await claimTicket(ctx, i.member, ticket)
            : await setTicketMember(ctx, i.member, ticket, i.options.getMember('mitglied'), sub === 'add');
        return await i.reply({ embeds: [infoEmbed(text)], allowedMentions: { parse: [] } });
      } catch (err) {
        if (!(err instanceof TicketError)) throw err;
        const embeds = [errEmbed(err.message)];
        return i.deferred ? i.editReply({ embeds }) : i.reply({ embeds, ephemeral: true });
      }
    },
  },
];
