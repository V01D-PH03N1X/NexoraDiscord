import { ChannelType, OverwriteType, PermissionFlagsBits, type VoiceState } from 'discord.js';
import { renderTagScript } from '@nexora/shared';
import type { BotContext } from '../lib/context.js';
import { buildTagContext } from '../lib/tag-context.js';

/** Join-to-Create: Beim Betreten eines Lobby-Kanals wird ein eigener Sprachkanal erstellt. */
export async function handleTempChannels(ctx: BotContext, oldState: VoiceState, newState: VoiceState): Promise<void> {
  const guild = newState.guild;
  const rt = await ctx.settings.get(guild.id);

  // Leere temporäre Kanäle aufräumen
  if (oldState.channelId && oldState.channelId !== newState.channelId) {
    const temp = await ctx.prisma.tempChannel.findUnique({ where: { channelId: oldState.channelId } });
    if (temp && oldState.channel && oldState.channel.members.filter((m) => !m.user.bot).size === 0) {
      await oldState.channel.delete('Temporärer Kanal leer').catch(() => undefined);
      if (temp.textChannelId) await guild.channels.delete(temp.textChannelId).catch(() => undefined);
      await ctx.prisma.tempChannel.delete({ where: { channelId: temp.channelId } }).catch(() => undefined);
    }
  }

  if (!rt.settings.enabled.tempChannels || !newState.channelId || newState.channelId === oldState.channelId) return;
  const generator = rt.settings.configs.tempChannels.generators.find((g) => g.lobbyChannelId === newState.channelId);
  const member = newState.member;
  if (!generator || !member) return;

  // Missbrauchsschutz: ein temporärer Kanal pro Benutzer und Generator
  const existing = await ctx.prisma.tempChannel.findFirst({ where: { guildId: guild.id, ownerId: member.id, generatorId: generator.id } });
  if (existing) {
    const ch = guild.channels.cache.get(existing.channelId);
    if (ch?.isVoiceBased()) {
      await member.voice.setChannel(ch).catch(() => undefined);
      return;
    }
    await ctx.prisma.tempChannel.delete({ where: { channelId: existing.channelId } }).catch(() => undefined);
  }

  const name = renderTagScript(generator.nameTemplate, buildTagContext({ guild, user: member.user, member })).output.slice(0, 100) || `${member.displayName}'s Kanal`;
  const parent = generator.categoryId ?? newState.channel?.parentId ?? null;
  const ownerPerms = generator.ownerCanManage ? [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.MuteMembers] : [];
  const voice = await guild.channels.create({
    name,
    type: ChannelType.GuildVoice,
    parent,
    userLimit: generator.userLimit,
    permissionOverwrites: [{ id: member.id, type: OverwriteType.Member, allow: [PermissionFlagsBits.Connect, ...ownerPerms] }],
    reason: `Temporärer Kanal für ${member.user.tag}`,
  });
  let textChannelId: string | null = null;
  if (generator.createTextChannel) {
    const text = await guild.channels.create({
      name: name.toLowerCase().replace(/\s+/g, '-').slice(0, 90),
      type: ChannelType.GuildText,
      parent,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: member.id, type: OverwriteType.Member, allow: [PermissionFlagsBits.ViewChannel, ...(generator.ownerCanManage ? [PermissionFlagsBits.ManageMessages] : [])] },
        { id: ctx.client.user!.id, type: OverwriteType.Member, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels] },
      ],
    });
    textChannelId = text.id;
  }
  await ctx.prisma.tempChannel.create({ data: { channelId: voice.id, guildId: guild.id, ownerId: member.id, generatorId: generator.id, textChannelId } });
  await member.voice.setChannel(voice).catch(async () => {
    await voice.delete().catch(() => undefined);
  });
}

/** Zugriff auf den temporären Textkanal für Mitglieder im Sprachkanal synchron halten. */
export async function syncTempTextAccess(ctx: BotContext, oldState: VoiceState, newState: VoiceState): Promise<void> {
  const member = newState.member;
  if (!member) return;
  for (const [channelId, allow] of [[oldState.channelId, false], [newState.channelId, true]] as const) {
    if (!channelId || oldState.channelId === newState.channelId) continue;
    const temp = await ctx.prisma.tempChannel.findUnique({ where: { channelId } });
    if (!temp?.textChannelId || temp.ownerId === member.id) continue;
    const text = newState.guild.channels.cache.get(temp.textChannelId);
    if (text && 'permissionOverwrites' in text) {
      if (allow) await text.permissionOverwrites.edit(member.id, { ViewChannel: true }).catch(() => undefined);
      else await text.permissionOverwrites.delete(member.id).catch(() => undefined);
    }
  }
}
