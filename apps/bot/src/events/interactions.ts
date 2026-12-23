import { t, EntitlementError, MODULES, cacheKeys, type ModuleKey } from '@nexora/shared';
import { PermissionFlagsBits, type ChatInputCommandInteraction, type Interaction } from 'discord.js';
import { COMMAND_MAP } from '../commands/index.js';
import { handleFunButton } from '../commands/fun.js';
import { handleTagModal } from '../commands/community.js';
import type { BotContext } from '../lib/context.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { errEmbed } from '../lib/embeds.js';
import { incShardMetric } from '../lib/metrics.js';
import { ModerationError } from '../lib/moderation.js';
import { LIST_PREFIX, handleBirthdayListButton } from '../modules/birthday-list.js';
import { handleRoleButton, handleRoleSelect } from '../modules/reaction-roles.js';
import { handleVote } from '../modules/suggestions.js';
import {
  handleTempVoiceButton,
  handleTempVoiceModal,
  handleTempVoiceSelect,
  handleWaitingRoomButton,
} from '../modules/temp-voice.js';

/** Dashboard-Seiten der Module, die Befehle mitbringen, wenn der Pfad vom Modulnamen abweicht. */
const MODULE_PAGES: Partial<Record<ModuleKey, string>> = {
  tempChannels: 'temp-channels',
  camOnly: 'cam-only',
  autoPurge: 'auto-purge',
  customCommands: 'custom-commands',
  reactionRoles: 'reaction-roles',
};

/** Erklärt, welches Modul fehlt und wo man es einschaltet. */
export function moduleOffMessage(ctx: BotContext, rt: GuildRuntime, module: ModuleKey): string {
  const name = t(MODULES.find((m) => m.key === module)?.name ?? module);
  if (rt.settings.platformDisabled.includes(module))
    return t('Das Modul „{name}“ ist vom Betreiber vorübergehend abgeschaltet.', { name });
  const base = ctx.env.PUBLIC_DASHBOARD_URL?.replace(/\/+$/, '');
  const url = base && `${base}/servers/${rt.settings.guildId}/${MODULE_PAGES[module] ?? module}`;
  return [
    t('Das Modul „{name}“ ist auf diesem Server ausgeschaltet.', { name }),
    url
      ? t('Wer den Server verwaltet, schaltet es [im Dashboard]({url}) oben rechts mit „Modul aktiv“ ein.', {
          url,
        })
      : t('Wer den Server verwaltet, schaltet es im Dashboard oben rechts mit „Modul aktiv“ ein.'),
  ].join('\n');
}

/** Server-spezifische Befehlsrechte aus dem Dashboard (Command Permissions). */
async function permissionDenied(
  ctx: BotContext,
  i: ChatInputCommandInteraction<'cached'>,
): Promise<string | null> {
  const rt = await ctx.settings.get(i.guildId);
  const cmd = COMMAND_MAP.get(i.commandName);
  if (cmd?.module && !rt.settings.enabled[cmd.module]) return moduleOffMessage(ctx, rt, cmd.module);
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
  if (err instanceof ModerationError) return err.message;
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
    if (i.isButton()) {
      if (i.customId.startsWith('rr:')) return await handleRoleButton(ctx, i);
      if (i.customId.startsWith('sug:')) return await handleVote(ctx, i);
      if (i.customId.startsWith('fun:')) {
        const rt = await ctx.settings.get(i.guildId);
        if (!rt.settings.enabled.fun) {
          await i.reply({
            embeds: [errEmbed(moduleOffMessage(ctx, rt, 'fun'))],
            ephemeral: true,
          });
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
