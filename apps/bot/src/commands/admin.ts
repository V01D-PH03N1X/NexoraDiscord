import type { MessageTemplate } from '@nexora/shared';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { COLORS, errEmbed, okEmbed } from '../lib/embeds.js';
import { buildMessage } from '../lib/send.js';
import { buildTagContext } from '../lib/tag-context.js';
import { publishReactionRole } from '../modules/reaction-roles.js';
import type { SlashCommand } from './types.js';
import { t } from '@nexora/shared';

export const adminCommands: SlashCommand[] = [
  {
    data: new SlashCommandBuilder()
      .setName('reactionrole')
      .setDescription('Reaction-Role-Nachrichten verwalten')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .setContexts(0)
      .addSubcommand((s) => s.setName('liste').setDescription('Konfigurierte Reaction Roles'))
      .addSubcommand((s) =>
        s
          .setName('veroeffentlichen')
          .setDescription('Nachricht (erneut) posten/aktualisieren')
          .addStringOption((o) =>
            o.setName('name').setDescription('Name').setRequired(true).setAutocomplete(true),
          ),
      ),
    module: 'reactionRoles',
    async autocomplete(ctx, i) {
      const rows = await ctx.prisma.reactionRole.findMany({
        where: { guildId: i.guildId },
        select: { name: true },
        take: 25,
      });
      const q = i.options.getFocused().toLowerCase();
      return i.respond(
        rows.filter((r) => r.name.toLowerCase().includes(q)).map((r) => ({ name: r.name, value: r.name })),
      );
    },
    async execute(ctx, i) {
      if (i.options.getSubcommand() === 'liste') {
        const rows = await ctx.prisma.reactionRole.findMany({ where: { guildId: i.guildId } });
        const lines = rows.map(
          (r) =>
            `**${r.name}** · ${r.type}/${r.mode} · <#${r.channelId}> ${r.messageId ? '✅' : t('⏳ nicht veröffentlicht')}`,
        );
        return i.reply({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.brand)
              .setTitle(t('Reaction Roles'))
              .setDescription(lines.join('\n') || t('Noch keine. Erstelle sie im Dashboard.')),
          ],
          ephemeral: true,
        });
      }
      const rr = await ctx.prisma.reactionRole.findFirst({
        where: { guildId: i.guildId, name: i.options.getString('name', true) },
      });
      if (!rr) return i.reply({ embeds: [errEmbed(t('Nicht gefunden.'))], ephemeral: true });
      await i.deferReply({ ephemeral: true });
      const res = await publishReactionRole(ctx, i.guild, rr.id);
      return i.editReply({ embeds: [okEmbed(t('Veröffentlicht: {url}', { url: res.url }))] });
    },
  },
  {
    data: new SlashCommandBuilder()
      .setName('embed')
      .setDescription('Gespeicherte Embed-Vorlage senden')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .setContexts(0)
      .addStringOption((o) =>
        o.setName('vorlage').setDescription('Name der Vorlage').setRequired(true).setAutocomplete(true),
      )
      .addChannelOption((o) =>
        o
          .setName('kanal')
          .setDescription('Zielkanal')
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
      ),
    async autocomplete(ctx, i) {
      const rows = await ctx.prisma.embedTemplate.findMany({
        where: { guildId: i.guildId },
        select: { name: true },
        take: 25,
      });
      const q = i.options.getFocused().toLowerCase();
      return i.respond(
        rows.filter((r) => r.name.toLowerCase().includes(q)).map((r) => ({ name: r.name, value: r.name })),
      );
    },
    async execute(ctx, i) {
      const tpl = await ctx.prisma.embedTemplate.findFirst({
        where: { guildId: i.guildId, name: i.options.getString('vorlage', true) },
      });
      if (!tpl) return i.reply({ embeds: [errEmbed(t('Vorlage nicht gefunden.'))], ephemeral: true });
      const channel = i.options.getChannel('kanal') ?? i.channel;
      if (!channel?.isTextBased())
        return i.reply({ embeds: [errEmbed(t('Ungültiger Kanal.'))], ephemeral: true });
      const rt = await ctx.settings.get(i.guildId);
      const msg = buildMessage(
        tpl.message as unknown as MessageTemplate,
        buildTagContext({ guild: i.guild, user: i.user, member: i.member, channel }),
        { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor, allowUserPings: false },
      );
      if (!msg) return i.reply({ embeds: [errEmbed(t('Die Vorlage ist leer.'))], ephemeral: true });
      await channel.send(msg);
      return i.reply({ embeds: [okEmbed(t('Gesendet in {channel}.', { channel }))], ephemeral: true });
    },
  },
];
