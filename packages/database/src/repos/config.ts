import {
  MODULES,
  MODULE_CONFIG_SCHEMAS,
  KILL_SWITCH_PREFIX,
  isConfigurableModule,
  killedModules,
  type ConfigurableModule,
  type ModuleConfig,
  type ModuleConfigs,
  type ModuleKey,
} from '@nexora/shared';
import type { PrismaClient } from '../generated/prisma/client.js';

export interface GuildSettings {
  guildId: string;
  enabled: Record<ModuleKey, boolean>;
  configs: ModuleConfigs;
  /** Per Notschalter (Feature-Flag `disable.<modul>`) abgeschaltete Module – gelten als deaktiviert. */
  platformDisabled: ModuleKey[];
}

/**
 * Lädt alle Modulkonfigurationen eines Servers. Fehlende oder ungültige Einträge werden mit
 * Standardwerten aufgefüllt, damit Bot und API immer mit vollständig typisierten Daten arbeiten.
 */
export async function loadGuildSettings(prisma: PrismaClient, guildId: string): Promise<GuildSettings> {
  const [rows, flags] = await Promise.all([
    prisma.guildModule.findMany({ where: { guildId } }),
    prisma.featureFlag.findMany({ where: { enabled: true, key: { startsWith: KILL_SWITCH_PREFIX } } }),
  ]);
  const byKey = new Map(rows.map((r) => [r.module, r]));
  const enabled = {} as Record<ModuleKey, boolean>;
  for (const m of MODULES) enabled[m.key] = byKey.get(m.key)?.enabled ?? m.defaultEnabled;
  const platformDisabled = killedModules(flags, guildId);
  for (const m of platformDisabled) enabled[m] = false;

  const configs = {} as Record<ConfigurableModule, unknown>;
  for (const key of Object.keys(MODULE_CONFIG_SCHEMAS) as ConfigurableModule[]) {
    const raw = byKey.get(key)?.config ?? {};
    const parsed = MODULE_CONFIG_SCHEMAS[key].safeParse(raw);
    configs[key] = parsed.success ? parsed.data : MODULE_CONFIG_SCHEMAS[key].parse({});
  }
  return { guildId, enabled, configs: configs as ModuleConfigs, platformDisabled };
}

export async function saveModuleConfig<M extends ConfigurableModule>(
  prisma: PrismaClient,
  guildId: string,
  module: M,
  config: ModuleConfig<M>,
  actorId: string,
): Promise<void> {
  const enabledDefault = MODULES.find((m) => m.key === module)?.defaultEnabled ?? false;
  await prisma.guildModule.upsert({
    where: { guildId_module: { guildId, module } },
    create: { guildId, module, enabled: enabledDefault, config: config as object, updatedBy: actorId },
    update: { config: config as object, updatedBy: actorId },
  });
}

export async function setModuleEnabled(
  prisma: PrismaClient,
  guildId: string,
  module: ModuleKey,
  enabled: boolean,
  actorId: string,
): Promise<void> {
  const config = isConfigurableModule(module) ? (MODULE_CONFIG_SCHEMAS[module].parse({}) as object) : {};
  await prisma.guildModule.upsert({
    where: { guildId_module: { guildId, module } },
    create: { guildId, module, enabled, config, updatedBy: actorId },
    update: { enabled, updatedBy: actorId },
  });
}
