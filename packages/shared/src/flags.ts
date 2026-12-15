import { MODULE_KEYS, type ModuleKey } from './schemas/modules.js';

/**
 * Feature-Flags (Admin-Bereich → Konfiguration). Bekannte Muster:
 *
 * - `disable.<modul>` – Notschalter: schaltet ein Modul plattformweit (keine Server-IDs) oder nur für
 *   die angegebenen Server ab, ohne Deployment. Bot, Worker und API behandeln es als deaktiviert,
 *   das Dashboard zeigt einen Hinweis und verhindert das Einschalten.
 *   Beispiel: `disable.tempchannels`, `disable.automod`.
 */
export const KILL_SWITCH_PREFIX = 'disable.';

export interface FlagLike {
  key: string;
  enabled: boolean;
  guildIds: string[];
}

export const killSwitchKey = (module: ModuleKey) => `${KILL_SWITCH_PREFIX}${module.toLowerCase()}`;

/** Flag gilt für diesen Server (aktiv und global oder Server in der Liste). */
export function flagAppliesTo(flag: FlagLike, guildId: string): boolean {
  return flag.enabled && (flag.guildIds.length === 0 || flag.guildIds.includes(guildId));
}

/** Module, die per Notschalter für diesen Server abgeschaltet sind. */
export function killedModules(flags: FlagLike[], guildId: string): ModuleKey[] {
  const active = new Set(
    flags.filter((f) => f.key.startsWith(KILL_SWITCH_PREFIX) && flagAppliesTo(f, guildId)).map((f) => f.key),
  );
  return MODULE_KEYS.filter((m) => active.has(killSwitchKey(m)));
}
