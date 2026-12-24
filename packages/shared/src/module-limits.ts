import { assertFeature, assertWithinLimit, type EntitlementContext } from './entitlements.js';
import type { ConfigurableModule, ModuleConfig } from './schemas/index.js';

/**
 * Tarifgrenzen einer Modulkonfiguration. Gilt für jeden Weg, auf dem eine Konfiguration gespeichert
 * wird (API und Wiederherstellen eines Backups). Wirft `EntitlementError`.
 */
export function assertModuleLimits(ent: EntitlementContext, module: ConfigurableModule, cfg: unknown): void {
  switch (module) {
    case 'autoroles': {
      const c = cfg as ModuleConfig<'autoroles'>;
      return assertWithinLimit(ent, 'autoroles.roles', 0, c.roles.length + c.botRoleIds.length);
    }
    case 'welcome':
      return assertWithinLimit(ent, 'welcome.configs', 0, (cfg as ModuleConfig<'welcome'>).messages.length);
    case 'logging': {
      const { routes } = cfg as ModuleConfig<'logging'>;
      return assertWithinLimit(ent, 'logging.channels', 0, new Set(routes.map((r) => r.channelId)).size);
    }
    case 'levels': {
      const c = cfg as ModuleConfig<'levels'>;
      assertWithinLimit(ent, 'levels.roleRewards', 0, c.roleRewards.length);
      return assertWithinLimit(
        ent,
        'levels.multipliers',
        0,
        c.channelMultipliers.length + c.roleMultipliers.length,
      );
    }
    case 'tempChannels': {
      const { generators } = cfg as ModuleConfig<'tempChannels'>;
      return assertWithinLimit(ent, 'tempChannels.generators', 0, generators.length);
    }
    case 'autoPurge':
      return assertWithinLimit(ent, 'autoPurge.channels', 0, (cfg as ModuleConfig<'autoPurge'>).rules.length);
    case 'tickets':
      return assertWithinLimit(
        ent,
        'tickets.categories',
        0,
        (cfg as ModuleConfig<'tickets'>).categories.length,
      );
    case 'quiz':
      return assertWithinLimit(ent, 'quiz.questions', 0, (cfg as ModuleConfig<'quiz'>).questions.length);
    case 'qotd':
      return assertWithinLimit(ent, 'qotd.questions', 0, (cfg as ModuleConfig<'qotd'>).questions.length);
    case 'statChannels':
      return assertWithinLimit(
        ent,
        'statChannels.count',
        0,
        (cfg as ModuleConfig<'statChannels'>).counters.length,
      );
    case 'backups':
      if ((cfg as ModuleConfig<'backups'>).interval !== 'off') assertFeature(ent, 'backups.auto');
      return;
    default:
      return;
  }
}
