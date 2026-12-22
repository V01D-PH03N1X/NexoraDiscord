import { getLimit, type EntitlementContext } from './entitlements.js';
import type { AutoPurgeRule } from './schemas/modules.js';

const DISCORD_EPOCH = 1_420_070_400_000n;
/** Discords Sammel-Löschung akzeptiert nur Nachrichten unter 14 Tagen (1 h Sicherheitsabstand). */
export const BULK_DELETE_MAX_AGE_MS = 14 * 86_400_000 - 3_600_000;

/** Kleinste Discord-ID, die zu diesem Zeitpunkt vergeben werden konnte. */
export const snowflakeAt = (ms: number): string =>
  String((BigInt(Math.max(Math.floor(ms), Number(DISCORD_EPOCH))) - DISCORD_EPOCH) << 22n);
export const snowflakeTime = (id: string): number => Number((BigInt(id) >> 22n) + DISCORD_EPOCH);

/** Systemnachrichten, die Discord nicht löschen lässt (Anruf, Kanalname geändert, Thread-Startnachricht …). */
const UNDELETABLE_TYPES = new Set([1, 2, 3, 4, 5, 21]);

/**
 * Regeln, die wirklich laufen: Modul an und innerhalb des Premium-Limits.
 * Läuft Premium ab, liefert die Funktion nichts mehr – die gespeicherten Regeln bleiben erhalten.
 */
export function activeAutoPurgeRules(
  settings: { enabled: { autoPurge: boolean }; configs: { autoPurge: { rules: AutoPurgeRule[] } } },
  ent: EntitlementContext,
): AutoPurgeRule[] {
  if (!settings.enabled.autoPurge) return [];
  return settings.configs.autoPurge.rules
    .slice(0, getLimit(ent, 'autoPurge.channels'))
    .filter((r) => r.enabled);
}

export interface PurgeCandidate {
  id: string;
  pinned: boolean;
  type: number;
  webhook_id?: string;
  author: { bot?: boolean };
  components?: unknown[];
}

type RuleFilter = Pick<AutoPurgeRule, 'maxAgeSeconds' | 'authors' | 'keepPinned'>;

/**
 * Würde die Regel diese Nachricht löschen? `bot`/`pinned` sind `null`, wenn sie nicht bekannt sind
 * (Nachricht nicht im Cache) – dann entscheidet nur das Alter.
 */
export function matchesAutoPurgeRule(
  m: { id: string; bot: boolean | null; pinned: boolean | null },
  rule: RuleFilter,
  now = Date.now(),
): boolean {
  const age = now - snowflakeTime(m.id);
  if (age < rule.maxAgeSeconds * 1000 || age >= BULK_DELETE_MAX_AGE_MS) return false;
  if (rule.keepPinned && m.pinned) return false;
  return rule.authors === 'all' || m.bot === null || (rule.authors === 'bots') === m.bot;
}

/** Dauerhaft gepostetes Temp-Voice-Bedienfeld – erkennbar an seinen Buttons, da seine ID nicht gespeichert wird. */
const isTempVoicePanel = (m: PurgeCandidate) =>
  Boolean(m.components?.length) && JSON.stringify(m.components).includes('"tv:b:');

/** Wählt aus einer Seite von Nachrichten die aus, die eine Regel löschen darf. */
export function selectPurgeTargets(
  messages: PurgeCandidate[],
  rule: RuleFilter,
  protectedIds: ReadonlySet<string>,
  now = Date.now(),
): string[] {
  return messages
    .filter(
      (m) =>
        matchesAutoPurgeRule(
          { id: m.id, pinned: m.pinned, bot: Boolean(m.author.bot || m.webhook_id) },
          rule,
          now,
        ) &&
        !protectedIds.has(m.id) &&
        !UNDELETABLE_TYPES.has(m.type) &&
        !isTempVoicePanel(m),
    )
    .map((m) => m.id);
}

/** Letztes Ergebnis einer Regel für die Anzeige im Dashboard. */
export interface AutoPurgeStatus {
  at: number;
  deleted: number;
  error: 'permissions' | 'failed' | null;
}
