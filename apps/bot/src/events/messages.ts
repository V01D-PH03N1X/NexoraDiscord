import { cacheKeys } from '@nexora/shared';
import type { Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { handleAutomod } from '../modules/automod.js';
import { handleCounting } from '../modules/counting.js';
import { runCustomCommand } from '../modules/custom-commands.js';
import { handleXp } from '../modules/levels.js';
import { handleStickyMessage } from '../modules/sticky.js';
import { runTriggers } from '../modules/triggers.js';

/** Zentrale Nachrichtenverarbeitung. Reihenfolge: Automod → Zählkanal → Custom Commands → Trigger → XP → Sticky. */
export async function handleMessage(ctx: BotContext, message: Message): Promise<void> {
  if (!message.inGuild() || message.author.bot || message.system || message.webhookId) return;
  // Threads zählen zum Kanal, in dem sie liegen
  ctx.stats.message(
    message.guildId,
    message.channel.isThread() ? (message.channel.parentId ?? message.channelId) : message.channelId,
  );
  const rt = await ctx.settings.get(message.guildId);

  if (await handleAutomod(ctx, rt, message)) return;
  if (await handleCounting(ctx, rt, message)) return;

  const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (!member) return;

  // Custom Commands/Tags per Präfix (Slash Commands sind primär, Präfix für Kompatibilität)
  const prefix = rt.settings.configs.general.prefix;
  if (rt.settings.enabled.customCommands && message.content.startsWith(prefix) && rt.commands.size > 0) {
    if (await ctx.redis.get(cacheKeys.maintenance)) return;
    const [rawName, ...args] = message.content.slice(prefix.length).trim().split(/\s+/);
    const cmd = rawName ? rt.commands.get(rawName.toLowerCase()) : undefined;
    if (cmd) {
      ctx.stats.inc(message.guildId, 'commands');
      const targetUser = message.mentions.users.first();
      const out = await runCustomCommand(ctx, rt, cmd, {
        guild: message.guild,
        channel: message.channel,
        user: message.author,
        member,
        args,
        target: targetUser ? { user: targetUser, member: message.mentions.members?.first() ?? null } : null,
      });
      if (out.error) {
        await message
          .reply({ content: out.error, allowedMentions: { repliedUser: false } })
          .catch(() => undefined);
        return;
      }
      for (const e of out.reactions) await message.react(e).catch(() => undefined);
      if (out.message) {
        if (out.dm) await message.author.send(out.message).catch(() => undefined);
        else {
          const target = out.redirectChannelId
            ? message.guild.channels.cache.get(out.redirectChannelId)
            : message.channel;
          if (target?.isTextBased()) await target.send(out.message).catch(() => undefined);
        }
      }
      if (out.deleteTrigger && message.deletable) await message.delete().catch(() => undefined);
      return;
    }
  }

  await runTriggers(ctx, rt, 'message', message.guild, member, message);
  if (rt.settings.enabled.levels)
    await handleXp(ctx, rt, message).catch((err) => ctx.logger.debug({ err }, 'XP fehlgeschlagen'));
  await handleStickyMessage(ctx, message, rt.settings.enabled.sticky, rt.stickyChannels).catch(
    () => undefined,
  );
}
