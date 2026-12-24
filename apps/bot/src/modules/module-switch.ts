import { loadGuildSettings, setModuleEnabled } from '@nexora/database';
import {
  t,
  CHANNELS,
  MODULES,
  type ConfigInvalidateMessage,
  type DashboardEvent,
  type ModuleKey,
} from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  type ButtonInteraction,
  type PermissionsBitField,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { errEmbed, okEmbed } from '../lib/embeds.js';
import type { GuildRuntime } from '../lib/settings-cache.js';

export const MODULE_ON_PREFIX = 'mod:on:';

/** Dashboard-Seiten der Module, die Befehle mitbringen, wenn der Pfad vom Modulnamen abweicht. */
const MODULE_PAGES: Partial<Record<ModuleKey, string>> = {
  tempChannels: 'temp-channels',
  camOnly: 'cam-only',
  autoPurge: 'auto-purge',
  statChannels: 'stat-channels',
  customCommands: 'custom-commands',
  reactionRoles: 'reaction-roles',
};

const nameOf = (module: ModuleKey) => t(MODULES.find((m) => m.key === module)?.name ?? module);

function pageUrl(ctx: BotContext, guildId: string, module: ModuleKey): string | undefined {
  const base = ctx.env.PUBLIC_DASHBOARD_URL?.replace(/\/+$/, '');
  return base && `${base}/servers/${guildId}/${MODULE_PAGES[module] ?? module}`;
}

const platformOffMessage = (module: ModuleKey) =>
  t('Das Modul „{name}“ ist vom Betreiber vorübergehend abgeschaltet.', { name: nameOf(module) });

/** Dieselbe Berechtigung, die auch das Dashboard verlangt („Server verwalten“ oder Administrator). */
const mayManage = (permissions: Readonly<PermissionsBitField>) =>
  permissions.has(PermissionFlagsBits.ManageGuild);

/** Erklärt, welches Modul fehlt und wo man es einschaltet. */
export function moduleOffMessage(ctx: BotContext, rt: GuildRuntime, module: ModuleKey): string {
  if (rt.settings.platformDisabled.includes(module)) return platformOffMessage(module);
  const url = pageUrl(ctx, rt.settings.guildId, module);
  return [
    t('Das Modul „{name}“ ist auf diesem Server ausgeschaltet.', { name: nameOf(module) }),
    url
      ? t('Wer den Server verwaltet, schaltet es [im Dashboard]({url}) oben rechts mit „Modul aktiv“ ein.', {
          url,
        })
      : t('Wer den Server verwaltet, schaltet es im Dashboard oben rechts mit „Modul aktiv“ ein.'),
  ].join('\n');
}

/** Antwort auf einen Befehl eines ausgeschalteten Moduls; Verwalter können es direkt einschalten. */
export function moduleOffReply(
  ctx: BotContext,
  rt: GuildRuntime,
  module: ModuleKey,
  permissions: Readonly<PermissionsBitField>,
) {
  const offer = mayManage(permissions) && !rt.settings.platformDisabled.includes(module);
  return {
    embeds: [errEmbed(moduleOffMessage(ctx, rt, module))],
    components: offer
      ? [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(`${MODULE_ON_PREFIX}${module}`)
              .setLabel(t('Modul einschalten'))
              .setStyle(ButtonStyle.Success),
          ),
        ]
      : [],
    ephemeral: true as const,
  };
}

/** Knopf „Modul einschalten“: prüft die Rechte erneut und wirkt wie der Schalter im Dashboard. */
export async function handleModuleOnButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const module = MODULES.find((m) => m.key === i.customId.slice(MODULE_ON_PREFIX.length))?.key;
  if (!module) return;
  if (!mayManage(i.memberPermissions)) {
    await i.reply({
      embeds: [errEmbed(t('Dafür brauchst du das Recht „Server verwalten“.'))],
      ephemeral: true,
    });
    return;
  }
  await i.deferUpdate();
  // Frisch aus der Datenbank: Der Notschalter des Betreibers hat Vorrang
  const settings = await loadGuildSettings(ctx.prisma, i.guildId);
  if (settings.platformDisabled.includes(module)) {
    await i.editReply({ embeds: [errEmbed(platformOffMessage(module))], components: [] });
    return;
  }
  if (!settings.enabled[module]) {
    await setModuleEnabled(ctx.prisma, i.guildId, module, true, i.user.id);
    await ctx.prisma.auditLog
      .create({ data: { guildId: i.guildId, actorId: i.user.id, action: 'module.enable', target: module } })
      .catch((err: unknown) => ctx.logger.warn({ err }, 'Audit-Log konnte nicht geschrieben werden'));
  }
  ctx.settings.invalidate(i.guildId);
  const change: ConfigInvalidateMessage = { guildId: i.guildId, scope: module };
  const event: DashboardEvent = { type: 'config.updated', guildId: i.guildId, module, by: i.user.id };
  await Promise.all([
    ctx.redis.publish(CHANNELS.configInvalidate, JSON.stringify(change)),
    ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(event)),
  ]).catch((err: unknown) => ctx.logger.warn({ err }, 'Moduländerung konnte nicht gemeldet werden'));
  const url = pageUrl(ctx, i.guildId, module);
  await i.editReply({
    embeds: [
      okEmbed(
        [
          t('Das Modul „{name}“ ist jetzt eingeschaltet. Führe den Befehl einfach noch einmal aus.', {
            name: nameOf(module),
          }),
          ...(url ? [t('Kanäle und weitere Einstellungen findest du [im Dashboard]({url}).', { url })] : []),
        ].join('\n'),
      ),
    ],
    components: [],
  });
}
