import { saveModuleConfig, setModuleEnabled } from '@nexora/database';
import {
  MODULE_CONFIG_SCHEMAS,
  MODULE_KEYS,
  assertWithinLimit,
  isConfigurableModule,
  type ConfigurableModule,
  type EntitlementContext,
  type ModuleConfig,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { assertAssignableRoles, assertGuildChannels } from '../../lib/discord-data.js';
import { badRequest, parse } from '../../lib/errors.js';
import { getEntitlements, getSettings, publishConfigChange } from '../../lib/guild-cache.js';

/**
 * Modulspezifische serverseitige Prüfungen: Premium-Limits sowie Zugehörigkeit von Kanälen/Rollen.
 * Wird ausschließlich hier (Backend) durchgesetzt – das Dashboard zeigt die Limits nur an.
 */
async function validateModule(app: FastifyInstance, guildId: string, module: ConfigurableModule, cfg: unknown, ent: EntitlementContext) {
  switch (module) {
    case 'autoroles': {
      const c = cfg as ModuleConfig<'autoroles'>;
      assertWithinLimit(ent, 'autoroles.roles', 0, c.roles.length + c.botRoleIds.length);
      await assertAssignableRoles(app, guildId, [...c.roles.map((r) => r.roleId), ...c.botRoleIds]);
      break;
    }
    case 'welcome': {
      const c = cfg as ModuleConfig<'welcome'>;
      assertWithinLimit(ent, 'welcome.configs', 0, c.messages.length);
      await assertGuildChannels(app, guildId, [...c.messages.map((m) => m.channelId), c.farewell.channelId, c.banAnnouncement.channelId]);
      break;
    }
    case 'logging': {
      const c = cfg as ModuleConfig<'logging'>;
      assertWithinLimit(ent, 'logging.channels', 0, new Set(c.routes.map((r) => r.channelId)).size);
      await assertGuildChannels(app, guildId, c.routes.map((r) => r.channelId));
      break;
    }
    case 'levels': {
      const c = cfg as ModuleConfig<'levels'>;
      assertWithinLimit(ent, 'levels.roleRewards', 0, c.roleRewards.length);
      assertWithinLimit(ent, 'levels.multipliers', 0, c.channelMultipliers.length + c.roleMultipliers.length);
      if (c.xpMin > c.xpMax) throw badRequest('Minimale XP dürfen nicht größer als maximale XP sein');
      await assertAssignableRoles(app, guildId, c.roleRewards.map((r) => r.roleId));
      await assertGuildChannels(app, guildId, [c.announce.channelId]);
      break;
    }
    case 'tempChannels': {
      const c = cfg as ModuleConfig<'tempChannels'>;
      assertWithinLimit(ent, 'tempChannels.generators', 0, c.generators.length);
      await assertGuildChannels(app, guildId, c.generators.flatMap((g) => [g.lobbyChannelId, g.categoryId]));
      break;
    }
    case 'moderation': {
      const c = cfg as ModuleConfig<'moderation'>;
      await assertGuildChannels(app, guildId, [c.modlogChannelId]);
      if (c.warnThresholds.some((t) => (t.action === 'timeout' || t.action === 'tempban') && !t.durationSeconds)) {
        throw badRequest('Timeout und temporärer Bann benötigen eine Dauer');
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
    if (!isConfigurableModule(module)) throw badRequest('Unbekanntes oder nicht konfigurierbares Modul');
    const config = parse(MODULE_CONFIG_SCHEMAS[module], (req.body as { config?: unknown })?.config);
    const ent = await getEntitlements(app, guildId);
    await validateModule(app, guildId, module, config, ent);
    await saveModuleConfig(app.deps.prisma, guildId, module, config as ModuleConfig<typeof module>, req.session!.userId);
    await publishConfigChange(app, guildId, module, req.session!.userId);
    await audit(app, { guildId, actorId: req.session!.userId, action: 'module.config', target: module });
    return { module, config };
  });

  app.patch('/modules/:module/enabled', async (req) => {
    const { guildId, module } = req.params as { guildId: string; module: string };
    const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
    const key = parse(z.enum(MODULE_KEYS), module);
    await setModuleEnabled(app.deps.prisma, guildId, key, enabled, req.session!.userId);
    await publishConfigChange(app, guildId, key, req.session!.userId);
    await audit(app, { guildId, actorId: req.session!.userId, action: enabled ? 'module.enable' : 'module.disable', target: key });
    return { module: key, enabled };
  });
}
