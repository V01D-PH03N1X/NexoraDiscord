import { t, EntitlementError, cacheKeys } from '@nexora/shared';
import {
  DiscordAPIError,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
  type ChatInputCommandInteraction,
  type Interaction,
} from 'discord.js';
import { COMMAND_MAP } from '../commands/index.js';
import { handleFunButton } from '../commands/fun.js';
import { handleTagModal } from '../commands/community.js';
import type { BotContext } from '../lib/context.js';
import { errEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { incShardMetric } from '../lib/metrics.js';
import { ModerationError } from '../lib/moderation.js';
import { LIST_PREFIX, handleBirthdayListButton } from '../modules/birthday-list.js';
import { GIVEAWAY_PREFIX, handleGiveawayButton } from '../modules/giveaways.js';
import { LFG_PREFIX, handleLfgButton } from '../modules/lfg.js';
import { MODULE_ON_PREFIX, handleModuleOnButton, moduleOffReply } from '../modules/module-switch.js';
import { QUIZ_PREFIX, handleQuizButton } from '../modules/quiz.js';
import { handleRoleButton, handleRoleSelect } from '../modules/reaction-roles.js';
import { handleVote } from '../modules/suggestions.js';
import { TICKET_PREFIX, handleTicketInteraction } from '../modules/tickets.js';
import {
  handleTempVoiceButton,
  handleTempVoiceModal,
  handleTempVoiceSelect,
  handleWaitingRoomButton,
} from '../modules/temp-voice.js';

/** Server-spezifische Befehlsrechte aus dem Dashboard (Command Permissions). */
async function permissionDenied(
  ctx: BotContext,
  i: ChatInputCommandInteraction<'cached'>,
): Promise<string | null> {
  const rt = await ctx.settings.get(i.guildId);
  const cmd = COMMAND_MAP.get(i.commandName);
  if (cmd?.module === 'fun' && rt.settings.configs.fun.disabledCommands.includes(i.commandName))
    return t('Dieser Befehl ist auf diesem Server deaktiviert.');
  const p = rt.commandPermissions.get(i.commandName);
  if (!p) return null;
  if (i.memberPermissions.has(PermissionFlagsBits.Administrator)) return null;
  if (!p.enabled) return t('Dieser Befehl ist auf diesem Server deaktiviert.');
  const channelIds = [i.channelId, i.channel?.isThread() ? i.channel.parentId : null].filter(
    Boolean,
  ) as string[];
  if (p.allowedChannelIds.length && !channelIds.some((c) => p.allowedChannelIds.includes(c)))
    return t('Dieser Befehl ist in diesem Kanal nicht erlaubt.');
  if (channelIds.some((c) => p.deniedChannelIds.includes(c)))
    return t('Dieser Befehl ist in diesem Kanal nicht erlaubt.');
  const roles = i.member.roles.cache;
  if (p.deniedRoleIds.some((r) => roles.has(r))) return t('Du darfst diesen Befehl nicht verwenden.');
  if (p.allowedRoleIds.length && !p.allowedRoleIds.some((r) => roles.has(r)))
    return t('Dir fehlt eine erforderliche Rolle.');
  return null;
}

function userMessage(err: unknown): string | null {
  if (err instanceof ModerationError || err instanceof UserError) return err.message;
  if (err instanceof EntitlementError)
    return t('{message} Upgrade im Dashboard unter „Premium“.', { message: err.message });
  const code = (err as { code?: number }).code;
  if (code === 50013) return t('Mir fehlen die nötigen Berechtigungen für diese Aktion.');
  if (code === 50007) return t('Ich kann diesem Benutzer keine Direktnachricht senden.');
  if (err instanceof Error && /Kanal|Vorschlag|konfiguriert|deaktiviert/.test(err.message))
    return err.message;
  return null;
}

export async function handleInteraction(ctx: BotContext, i: Interaction): Promise<void> {
  if (!i.inCachedGuild()) {
    if (i.isRepliable())
      await i
        .reply({ content: t('Befehle sind nur auf Servern verfügbar.'), ephemeral: true })
        .catch(() => undefined);
    return;
  }
  try {
    if (i.isChatInputCommand()) {
      const maintenance = await ctx.redis.get(cacheKeys.maintenance);
      if (maintenance) {
        await i.reply({ embeds: [errEmbed(maintenance)], ephemeral: true });
        return;
      }
      const cmd = COMMAND_MAP.get(i.commandName);
      if (!cmd) return;
      const rt = await ctx.settings.get(i.guildId);
      if (cmd.module && !rt.settings.enabled[cmd.module]) {
        await i.reply(moduleOffReply(ctx, rt, cmd.module, i.memberPermissions));
        return;
      }
      const denied = await permissionDenied(ctx, i);
      if (denied) {
        await i.reply({ embeds: [errEmbed(denied)], ephemeral: true });
        return;
      }
      ctx.stats.inc(i.guildId, 'commands');
      incShardMetric(ctx.redis, i.guild.shardId, 'commands');
      await cmd.execute(ctx, i);
      return;
    }
    if (i.isAutocomplete()) {
      await COMMAND_MAP.get(i.commandName)?.autocomplete?.(ctx, i);
      return;
    }
    if ((i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) && i.customId.startsWith(TICKET_PREFIX))
      return await handleTicketInteraction(ctx, i);
    if (i.isButton()) {
      if (i.customId.startsWith('rr:')) return await handleRoleButton(ctx, i);
      if (i.customId.startsWith(MODULE_ON_PREFIX)) return await handleModuleOnButton(ctx, i);
      if (i.customId.startsWith(GIVEAWAY_PREFIX)) return await handleGiveawayButton(ctx, i);
      if (i.customId.startsWith(QUIZ_PREFIX)) return await handleQuizButton(ctx, i);
      if (i.customId.startsWith(LFG_PREFIX)) return await handleLfgButton(ctx, i);
      if (i.customId.startsWith('sug:')) return await handleVote(ctx, i);
      if (i.customId.startsWith('fun:')) {
        const rt = await ctx.settings.get(i.guildId);
        if (!rt.settings.enabled.fun) {
          await i.reply(moduleOffReply(ctx, rt, 'fun', i.memberPermissions));
          return;
        }
        return await handleFunButton(ctx, i);
      }
      if (i.customId.startsWith(LIST_PREFIX)) return await handleBirthdayListButton(ctx, i);
      if (i.customId.startsWith('tv:b:')) return await handleTempVoiceButton(ctx, i);
      if (i.customId.startsWith('tv:w:')) return await handleWaitingRoomButton(ctx, i);
      return;
    }
    if (i.isStringSelectMenu() && i.customId.startsWith('rrs:')) return await handleRoleSelect(ctx, i);
    if ((i.isStringSelectMenu() || i.isUserSelectMenu()) && i.customId.startsWith('tv:s:'))
      return await handleTempVoiceSelect(ctx, i);
    if (i.isModalSubmit() && i.customId.startsWith('tv:m:')) return await handleTempVoiceModal(ctx, i);
    if (i.isModalSubmit() && i.customId === 'tag:create') return await handleTagModal(ctx, i);
  } catch (err) {
    // Wir haben nicht geantwortet, Discord kennt aber schon eine Antwort: Es läuft ein zweiter Bot
    if (
      err instanceof DiscordAPIError &&
      err.code === RESTJSONErrorCodes.InteractionHasAlreadyBeenAcknowledged &&
      i.isRepliable() &&
      !i.replied &&
      !i.deferred
    ) {
      ctx.logger.error(
        { guildId: i.guildId },
        'Eine andere Instanz mit demselben Bot-Token hat zuerst geantwortet. Bitte die zweite Instanz beenden.',
      );
      return;
    }
    const msg = userMessage(err);
    if (!msg) {
      ctx.logger.error(
        { err, guildId: i.guildId, interaction: i.isCommand() ? i.commandName : i.type },
        'Interaktion fehlgeschlagen',
      );
      incShardMetric(ctx.redis, i.guild.shardId, 'interaction_errors');
    }
    const embed = errEmbed(msg ?? t('Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.'));
    if (i.isRepliable()) {
      if (i.deferred || i.replied) await i.editReply({ embeds: [embed] }).catch(() => undefined);
      else await i.reply({ embeds: [embed], ephemeral: true }).catch(() => undefined);
    }
  }
}
