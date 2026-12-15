import { EmbedBuilder, type Message, type MessageReaction, type PartialMessageReaction } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { truncate } from '../lib/embeds.js';
import { t } from '@nexora/shared';

function emojiMatches(configured: string, reaction: MessageReaction | PartialMessageReaction): boolean {
  const custom = /<a?:\w+:(\d+)>/.exec(configured);
  return custom ? reaction.emoji.id === custom[1] : reaction.emoji.name === configured;
}

function starEmbed(message: Message<true>, color: string | undefined): EmbedBuilder {
  const e = new EmbedBuilder()
    .setColor(color ? Number.parseInt(color.slice(1), 16) : 0xf59e0b)
    .setAuthor({ name: message.author.tag, iconURL: message.author.displayAvatarURL() })
    .setDescription(truncate(message.content || '​', 4000))
    .addFields({ name: t('Original'), value: t('[Zur Nachricht]({url})', { url: message.url }) })
    .setTimestamp(message.createdAt)
    .setFooter({ text: `#${'name' in message.channel ? message.channel.name : ''}` });
  const image = message.attachments.find((a) => a.contentType?.startsWith('image/'));
  if (image) e.setImage(image.url);
  return e;
}

/** Aktualisiert das Starboard nach Hinzufügen/Entfernen einer Reaktion. */
export async function handleStarboard(
  ctx: BotContext,
  reaction: MessageReaction | PartialMessageReaction,
): Promise<void> {
  const guildId = reaction.message.guildId;
  if (!guildId) return;
  const rt = await ctx.settings.get(guildId);
  const cfg = rt.settings.configs.starboard;
  if (!rt.settings.enabled.starboard || !cfg.channelId || !emojiMatches(cfg.emoji, reaction)) return;
  if (reaction.partial) reaction = await reaction.fetch();
  const message = (
    reaction.message.partial ? await reaction.message.fetch() : reaction.message
  ) as Message<true>;
  if (message.channelId === cfg.channelId) return;
  const channelIds = [message.channelId, message.channel.isThread() ? message.channel.parentId : null].filter(
    Boolean,
  ) as string[];
  if (channelIds.some((c) => cfg.ignoredChannelIds.includes(c))) return;
  if (!cfg.allowNsfw && 'nsfw' in message.channel && message.channel.nsfw) return;
  const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (member && cfg.ignoredRoleIds.some((r) => member.roles.cache.has(r))) return;

  const users = await reaction.users.fetch();
  const stars = users.filter((u) => !u.bot && (cfg.allowSelfStar || u.id !== message.author.id)).size;
  const board = message.guild.channels.cache.get(cfg.channelId);
  if (!board?.isTextBased()) return;

  const entry = await ctx.prisma.starboardEntry.findUnique({
    where: { guildId_sourceMessageId: { guildId, sourceMessageId: message.id } },
  });
  const header = `${cfg.emoji} **${stars}** · ${message.channel}`;

  if (stars >= cfg.threshold) {
    if (entry?.starboardMessageId) {
      await board.messages
        .edit(entry.starboardMessageId, { content: header, embeds: [starEmbed(message, cfg.color)] })
        .catch(() => undefined);
      await ctx.prisma.starboardEntry.update({
        where: { guildId_sourceMessageId: { guildId, sourceMessageId: message.id } },
        data: { stars },
      });
    } else {
      const posted = await board.send({
        content: header,
        embeds: [starEmbed(message, cfg.color)],
        allowedMentions: { parse: [] },
      });
      await ctx.prisma.starboardEntry.upsert({
        where: { guildId_sourceMessageId: { guildId, sourceMessageId: message.id } },
        create: {
          guildId,
          sourceMessageId: message.id,
          sourceChannelId: message.channelId,
          starboardMessageId: posted.id,
          authorId: message.author.id,
          stars,
        },
        update: { starboardMessageId: posted.id, stars },
      });
    }
  } else if (entry?.starboardMessageId) {
    if (cfg.removeBelowThreshold) {
      await board.messages.delete(entry.starboardMessageId).catch(() => undefined);
      await ctx.prisma.starboardEntry.update({
        where: { guildId_sourceMessageId: { guildId, sourceMessageId: message.id } },
        data: { starboardMessageId: null, stars },
      });
    } else {
      await board.messages.edit(entry.starboardMessageId, { content: header }).catch(() => undefined);
      await ctx.prisma.starboardEntry.update({
        where: { guildId_sourceMessageId: { guildId, sourceMessageId: message.id } },
        data: { stars },
      });
    }
  }
}
