import type { MessageTemplate } from '@nexora/shared';
import type { Guild, Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { buildMessage } from '../lib/send.js';
import { buildTagContext } from '../lib/tag-context.js';

const counters = new Map<string, number>();
const locks = new Set<string>();

/** Postet die Sticky Message eines Kanals neu (alte wird gelöscht). */
export async function repostSticky(ctx: BotContext, guild: Guild, stickyId: string): Promise<void> {
  const sticky = await ctx.prisma.stickyMessage.findFirst({ where: { id: stickyId, guildId: guild.id } });
  if (!sticky) return;
  if (locks.has(sticky.channelId)) return;
  locks.add(sticky.channelId);
  try {
    const channel = guild.channels.cache.get(sticky.channelId);
    if (!channel?.isTextBased()) return;
    if (sticky.lastMessageId) await channel.messages.delete(sticky.lastMessageId).catch(() => undefined);
    if (!sticky.enabled) {
      await ctx.prisma.stickyMessage.update({ where: { id: sticky.id }, data: { lastMessageId: null } });
      return;
    }
    const rt = await ctx.settings.get(guild.id);
    const msg = buildMessage(
      sticky.message as unknown as MessageTemplate,
      buildTagContext({ guild, user: ctx.client.user!, channel }),
      { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor, allowUserPings: false },
    );
    if (!msg) return;
    const posted = await channel.send(msg);
    await ctx.prisma.stickyMessage.update({ where: { id: sticky.id }, data: { lastMessageId: posted.id } });
  } finally {
    locks.delete(sticky.channelId);
  }
}

/** Nach neuen Nachrichten (gedrosselt) die Sticky Message ans Kanalende verschieben. */
export async function handleStickyMessage(
  ctx: BotContext,
  message: Message<true>,
  enabled: boolean,
  stickyChannels: Set<string>,
): Promise<void> {
  if (!enabled || !stickyChannels.has(message.channelId)) return;
  if (message.author.id === ctx.client.user!.id) return;
  const sticky = await ctx.prisma.stickyMessage.findUnique({
    where: { guildId_channelId: { guildId: message.guildId, channelId: message.channelId } },
  });
  if (!sticky?.enabled) return;
  const n = (counters.get(sticky.id) ?? 0) + 1;
  if (n < sticky.repostAfterMessages) {
    counters.set(sticky.id, n);
    return;
  }
  counters.set(sticky.id, 0);
  await repostSticky(ctx, message.guild, sticky.id);
}
