import { saveModuleConfig, setModuleEnabled } from '@nexora/database';
import {
  t,
  MODULE_CONFIG_SCHEMAS,
  MODULE_KEYS,
  assertModuleLimits,
  isConfigurableModule,
  type ConfigurableModule,
  type EntitlementContext,
  type ModuleConfig,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import {
  assertAssignableRoles,
  assertChannelTypes,
  assertGuildChannels,
  getGuildRoles,
} from '../../lib/discord-data.js';
import { ApiError, badRequest, parse } from '../../lib/errors.js';
import { getEntitlements, getSettings, publishConfigChange } from '../../lib/guild-cache.js';

/** Eine Rolle zum Erwähnen muss zum Server gehören; @everyone (ID des Servers) ist ausgeschlossen. */
async function assertPingRole(app: FastifyInstance, guildId: string, roleId: string | null) {
  if (!roleId) return;
  if (roleId === guildId || !(await getGuildRoles(app, guildId)).some((r) => r.id === roleId))
    throw new ApiError(400, 'INVALID_ROLE', t('Rolle {id} existiert nicht', { id: roleId }));
}

/**
 * Modulspezifische serverseitige Prüfungen: Premium-Limits sowie Zugehörigkeit von Kanälen/Rollen.
 * Wird ausschließlich hier (Backend) durchgesetzt – das Dashboard zeigt die Limits nur an.
 */
async function validateModule(
  app: FastifyInstance,
  guildId: string,
  module: ConfigurableModule,
  cfg: unknown,
  ent: EntitlementContext,
) {
  assertModuleLimits(ent, module, cfg);
  switch (module) {
    case 'autoroles': {
      const c = cfg as ModuleConfig<'autoroles'>;
      await assertAssignableRoles(app, guildId, [...c.roles.map((r) => r.roleId), ...c.botRoleIds]);
      break;
    }
    case 'welcome': {
      const c = cfg as ModuleConfig<'welcome'>;
      await assertGuildChannels(app, guildId, [
        ...c.messages.map((m) => m.channelId),
        c.farewell.channelId,
        c.banAnnouncement.channelId,
      ]);
      break;
    }
    case 'logging': {
      const c = cfg as ModuleConfig<'logging'>;
      await assertGuildChannels(
        app,
        guildId,
        c.routes.map((r) => r.channelId),
      );
      break;
    }
    case 'levels': {
      const c = cfg as ModuleConfig<'levels'>;
      if (c.xpMin > c.xpMax) throw badRequest(t('Minimale XP dürfen nicht größer als maximale XP sein'));
      await assertAssignableRoles(
        app,
        guildId,
        c.roleRewards.map((r) => r.roleId),
      );
      await assertGuildChannels(app, guildId, [c.announce.channelId]);
      break;
    }
    case 'tempChannels': {
      const c = cfg as ModuleConfig<'tempChannels'>;
      await assertGuildChannels(app, guildId, [
        ...c.generators.flatMap((g) => [g.lobbyChannelId, g.categoryId]),
        c.interfaceChannelId,
      ]);
      const lobbies = c.generators.map((g) => g.lobbyChannelId);
      if (new Set(lobbies).size !== lobbies.length)
        throw badRequest(t('Jeder Lobby-Kanal darf nur einem Generator zugeordnet sein'));
      break;
    }
    case 'autoPurge': {
      const c = cfg as ModuleConfig<'autoPurge'>;
      // Text-, Sprach- (Chat) und Ankündigungskanäle; Foren enthalten selbst keine Nachrichten
      await assertChannelTypes(
        app,
        guildId,
        c.rules.map((r) => r.channelId),
        [0, 2, 5],
      );
      break;
    }
    case 'camOnly':
      // Nur normale Sprachkanäle: In Stage-Kanälen können Zuhörer keine Kamera einschalten
      await assertChannelTypes(app, guildId, (cfg as ModuleConfig<'camOnly'>).channelIds, [2]);
      break;
    case 'tickets': {
      const c = cfg as ModuleConfig<'tickets'>;
      const ids = (list: (string | null)[]) => list.filter((x): x is string => x !== null);
      await assertChannelTypes(app, guildId, ids([c.panelChannelId, c.logChannelId]), [0, 5]);
      await assertChannelTypes(app, guildId, ids(c.categories.map((x) => x.parentId)), [4]);
      if (c.panelChannelId && c.categories.length === 0)
        throw badRequest(t('Lege mindestens eine Ticket-Art an'));
      break;
    }
    case 'counting':
      await assertChannelTypes(
        app,
        guildId,
        [(cfg as ModuleConfig<'counting'>).channelId].filter((x): x is string => x !== null),
        [0],
      );
      break;
    case 'quiz': {
      const c = cfg as ModuleConfig<'quiz'>;
      await assertGuildChannels(app, guildId, c.channelIds);
      break;
    }
    case 'lfg': {
      const c = cfg as ModuleConfig<'lfg'>;
      if (c.channelId) await assertChannelTypes(app, guildId, [c.channelId], [0, 5]);
      if (c.voiceCategoryId) await assertChannelTypes(app, guildId, [c.voiceCategoryId], [4]);
      await assertPingRole(app, guildId, c.pingRoleId);
      break;
    }
    case 'qotd': {
      const c = cfg as ModuleConfig<'qotd'>;
      if (c.channelId) await assertChannelTypes(app, guildId, [c.channelId], [0, 5]);
      await assertPingRole(app, guildId, c.pingRoleId);
      break;
    }
    case 'statChannels': {
      const c = cfg as ModuleConfig<'statChannels'>;
      if (c.parentId) await assertChannelTypes(app, guildId, [c.parentId], [4]);
      break;
    }
    case 'birthdays': {
      const c = cfg as ModuleConfig<'birthdays'>;
      await assertGuildChannels(app, guildId, [c.channelId]);
      if (c.listEnabled && !c.channelId) throw badRequest(t('Wähle einen Kanal für die Geburtstagsliste'));
      if (c.roleId) await assertAssignableRoles(app, guildId, [c.roleId]);
      break;
    }
    case 'moderation': {
      const c = cfg as ModuleConfig<'moderation'>;
      await assertGuildChannels(app, guildId, [c.modlogChannelId]);
      if (
        c.warnThresholds.some(
          (item) => (item.action === 'timeout' || item.action === 'tempban') && !item.durationSeconds,
        )
      ) {
        throw badRequest(t('Timeout und temporärer Bann benötigen eine Dauer'));
      }
      break;
    }
    case 'starboard':
      await assertGuildChannels(app, guildId, [(cfg as ModuleConfig<'starboard'>).channelId]);
      break;
    case 'suggestions': {
      const c = cfg as ModuleConfig<'suggestions'>;
      await assertGuildChannels(app, guildId, [c.channelId, c.decisionLogChannelId]);
      break;
    }
    case 'automod': {
      const c = cfg as ModuleConfig<'automod'>;
      await assertGuildChannels(app, guildId, [c.raid.alertChannelId]);
      break;
    }
    default:
      break;
  }
}

export async function guildModuleRoutes(app: FastifyInstance) {
  app.get('/modules', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return getSettings(app, guildId);
  });

  app.put('/modules/:module', async (req) => {
    const { guildId, module } = req.params as { guildId: string; module: string };
    if (!isConfigurableModule(module)) throw badRequest(t('Unbekanntes oder nicht konfigurierbares Modul'));
    const config = parse(MODULE_CONFIG_SCHEMAS[module], (req.body as { config?: unknown })?.config);
    const ent = await getEntitlements(app, guildId);
    await validateModule(app, guildId, module, config, ent);
    await saveModuleConfig(
      app.deps.prisma,
      guildId,
      module,
      config as ModuleConfig<typeof module>,
      req.session!.userId,
    );
    await publishConfigChange(app, guildId, module, req.session!.userId);
    await audit(app, { guildId, actorId: req.session!.userId, action: 'module.config', target: module });
    return { module, config };
  });

  app.patch('/modules/:module/enabled', async (req) => {
    const { guildId, module } = req.params as { guildId: string; module: string };
    const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
    const key = parse(z.enum(MODULE_KEYS), module);
    if (enabled && (await getSettings(app, guildId)).platformDisabled.includes(key)) {
      throw new ApiError(
        423,
        'MODULE_DISABLED_BY_PLATFORM',
        t('Dieses Modul ist vom Betreiber vorübergehend deaktiviert.'),
      );
    }
    await setModuleEnabled(app.deps.prisma, guildId, key, enabled, req.session!.userId);
    await publishConfigChange(app, guildId, key, req.session!.userId);
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: enabled ? 'module.enable' : 'module.disable',
      target: key,
    });
    return { module: key, enabled };
  });
}
