/**
 * Zentrales Entitlement-System.
 *
 * Jedes Feature deklariert, ob es kostenlos ist, welche Stufe es mindestens benötigt und welches
 * numerische Limit pro Stufe gilt. Server-individuelle Overrides (z. B. manuell vergebene
 * Erweiterungen) werden über `GuildEntitlementOverride` in der Datenbank gepflegt und hier verrechnet.
 *
 * WICHTIG: Diese Funktionen werden in API, Bot und Worker verwendet. Das Dashboard nutzt sie nur
 * zur Anzeige – die Durchsetzung erfolgt immer serverseitig.
 */

import { t } from '@nexora/shared';
export const PLAN_TIERS = ['FREE', 'PREMIUM', 'PREMIUM_PLUS'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export const TIER_RANK: Record<PlanTier, number> = { FREE: 0, PREMIUM: 1, PREMIUM_PLUS: 2 };

export interface FeatureDefinition {
  key: string;
  label: string;
  description: string;
  /** Mindeststufe, ab der das Feature überhaupt nutzbar ist. */
  minTier: PlanTier;
  /** Numerische Limits je Stufe (undefined = Feature ohne Limit, nur an/aus). */
  limits?: Record<PlanTier, number>;
  /** Ob ein Plattform-Admin das Limit pro Server individuell erweitern darf. */
  overridable: boolean;
}

const lim = (free: number, premium: number, plus: number): Record<PlanTier, number> => ({
  FREE: free,
  PREMIUM: premium,
  PREMIUM_PLUS: plus,
});

export const FEATURES = {
  'reactionRoles.messages': {
    key: 'reactionRoles.messages',
    label: 'Reaction-Role-Nachrichten',
    description: 'Anzahl der Reaction-Role-Nachrichten pro Server',
    minTier: 'FREE',
    limits: lim(10, 50, 250),
    overridable: true,
  },
  'reactionRoles.rolesPerMessage': {
    key: 'reactionRoles.rolesPerMessage',
    label: 'Rollen pro Reaction-Role-Nachricht',
    description: 'Maximale Optionen pro Nachricht (Discord erlaubt max. 25 Buttons/Select-Optionen)',
    minTier: 'FREE',
    limits: lim(10, 25, 25),
    overridable: false,
  },
  'autoroles.roles': {
    key: 'autoroles.roles',
    label: 'Autorollen',
    description: 'Anzahl automatisch vergebener Rollen',
    minTier: 'FREE',
    limits: lim(3, 10, 25),
    overridable: true,
  },
  'automod.rules': {
    key: 'automod.rules',
    label: 'Automod-Regeln',
    description: 'Anzahl aktiver Automod-Regeln',
    minTier: 'FREE',
    limits: lim(10, 30, 100),
    overridable: true,
  },
  'automod.regexRules': {
    key: 'automod.regexRules',
    label: 'Regex-Regeln',
    description: 'Eigene Regex-Regeln im Automod',
    minTier: 'FREE',
    limits: lim(2, 15, 50),
    overridable: true,
  },
  'autoPurge.channels': {
    key: 'autoPurge.channels',
    label: 'AutoPurge-Kanäle',
    description: 'Kanäle, in denen alte Nachrichten automatisch gelöscht werden',
    minTier: 'PREMIUM',
    limits: lim(0, 10, 50),
    overridable: true,
  },
  'customCommands.count': {
    key: 'customCommands.count',
    label: 'Custom Commands und Tags',
    description: 'Anzahl eigener Befehle und Tags',
    minTier: 'FREE',
    limits: lim(50, 250, 1000),
    overridable: true,
  },
  'triggers.count': {
    key: 'triggers.count',
    label: 'Trigger',
    description: 'Anzahl automatischer Trigger',
    minTier: 'FREE',
    limits: lim(10, 50, 200),
    overridable: true,
  },
  'triggers.actionsPerTrigger': {
    key: 'triggers.actionsPerTrigger',
    label: 'Aktionen pro Trigger',
    description: 'Anzahl der Aktionen, die ein Trigger ausführen darf',
    minTier: 'FREE',
    limits: lim(2, 5, 10),
    overridable: false,
  },
  'sticky.count': {
    key: 'sticky.count',
    label: 'Sticky Messages',
    description: 'Anzahl der Sticky Messages',
    minTier: 'FREE',
    limits: lim(2, 15, 50),
    overridable: true,
  },
  'levels.roleRewards': {
    key: 'levels.roleRewards',
    label: 'Levelrollen',
    description: 'Anzahl der Levelbelohnungen',
    minTier: 'FREE',
    limits: lim(5, 50, 100),
    overridable: true,
  },
  'levels.multipliers': {
    key: 'levels.multipliers',
    label: 'XP-Multiplikatoren',
    description: 'Kanal- und Rollen-Multiplikatoren',
    minTier: 'PREMIUM',
    limits: lim(0, 20, 100),
    overridable: true,
  },
  'tempChannels.generators': {
    key: 'tempChannels.generators',
    label: 'Temp-Channel-Generatoren',
    description: 'Anzahl der Join-to-Create-Kanäle',
    minTier: 'FREE',
    limits: lim(1, 5, 20),
    overridable: true,
  },
  'tickets.categories': {
    key: 'tickets.categories',
    label: 'Ticket-Arten',
    description: 'Auswahlmöglichkeiten beim Öffnen eines Tickets',
    minTier: 'FREE',
    limits: lim(3, 15, 25),
    overridable: true,
  },
  'tickets.transcriptMessages': {
    key: 'tickets.transcriptMessages',
    label: 'Nachrichten im Ticket-Protokoll',
    description: 'So viele der neuesten Nachrichten enthält ein Protokoll',
    minTier: 'FREE',
    limits: lim(500, 2_500, 5_000),
    overridable: false,
  },
  'statChannels.count': {
    key: 'statChannels.count',
    label: 'Statistik-Kanäle',
    description: 'Kanäle, die eine Zahl im Namen anzeigen',
    minTier: 'FREE',
    limits: lim(2, 6, 15),
    overridable: true,
  },
  'giveaways.active': {
    key: 'giveaways.active',
    label: 'Laufende Gewinnspiele',
    description: 'Gewinnspiele, die gleichzeitig laufen',
    minTier: 'FREE',
    limits: lim(2, 15, 50),
    overridable: true,
  },
  'quiz.questions': {
    key: 'quiz.questions',
    label: 'Eigene Quizfragen',
    description: 'Selbst geschriebene Fragen für das Quiz',
    minTier: 'FREE',
    limits: lim(25, 200, 500),
    overridable: true,
  },
  'cards.image': {
    key: 'cards.image',
    label: 'Eigene Kartenbilder',
    description: 'Eigener Hintergrund für Rang- und Willkommenskarten',
    minTier: 'PREMIUM',
    overridable: false,
  },
  'lfg.active': {
    key: 'lfg.active',
    label: 'Offene Mitspielersuchen',
    description: 'Mitspielersuchen, die gleichzeitig offen sind',
    minTier: 'FREE',
    limits: lim(5, 25, 100),
    overridable: true,
  },
  'qotd.questions': {
    key: 'qotd.questions',
    label: 'Eigene Tagesfragen',
    description: 'Selbst geschriebene Fragen für die Frage des Tages',
    minTier: 'FREE',
    limits: lim(30, 300, 1000),
    overridable: true,
  },
  'backups.count': {
    key: 'backups.count',
    label: 'Server-Backups',
    description: 'So viele Backups werden aufbewahrt',
    minTier: 'FREE',
    limits: lim(1, 5, 15),
    overridable: true,
  },
  'backups.auto': {
    key: 'backups.auto',
    label: 'Automatische Backups',
    description: 'Tägliche oder wöchentliche Backups',
    minTier: 'PREMIUM',
    overridable: false,
  },
  'feeds.count': {
    key: 'feeds.count',
    label: 'Feeds',
    description: 'Twitch-, YouTube-, RSS- und Deals-Feeds',
    minTier: 'FREE',
    limits: lim(3, 25, 100),
    overridable: true,
  },
  'scheduled.count': {
    key: 'scheduled.count',
    label: 'Geplante Nachrichten',
    description: 'Wiederkehrende und geplante Nachrichten',
    minTier: 'FREE',
    limits: lim(3, 25, 100),
    overridable: true,
  },
  'reminders.perUser': {
    key: 'reminders.perUser',
    label: 'Erinnerungen pro Benutzer',
    description: 'Offene Erinnerungen pro Benutzer und Server',
    minTier: 'FREE',
    limits: lim(10, 50, 200),
    overridable: false,
  },
  'welcome.configs': {
    key: 'welcome.configs',
    label: 'Welcome-Konfigurationen',
    description: 'Mehrere Begrüßungsnachrichten',
    minTier: 'FREE',
    limits: lim(1, 5, 10),
    overridable: true,
  },
  'logging.channels': {
    key: 'logging.channels',
    label: 'Log-Kanäle',
    description: 'Verteilung der Logs auf mehrere Kanäle',
    minTier: 'FREE',
    limits: lim(3, 10, 25),
    overridable: true,
  },
  'embeds.templates': {
    key: 'embeds.templates',
    label: 'Embed-Vorlagen',
    description: 'Gespeicherte Embed-Vorlagen',
    minTier: 'FREE',
    limits: lim(5, 50, 200),
    overridable: true,
  },
  'stats.retentionDays': {
    key: 'stats.retentionDays',
    label: 'Statistik-Zeitraum',
    description: 'Wie viele Tage Statistiken angezeigt werden',
    minTier: 'FREE',
    limits: lim(7, 90, 365),
    overridable: false,
  },
  'branding.customBot': {
    key: 'branding.customBot',
    label: 'Eigener Bot-Avatar und -Banner',
    description: 'Server-spezifisches Profil (Avatar, Banner, Bio) des Bots',
    minTier: 'PREMIUM_PLUS',
    overridable: false,
  },
  'tagscript.advanced': {
    key: 'tagscript.advanced',
    label: 'Erweiterte TagScript-Limits',
    description: 'Höhere Auswertungsschritte und Ausgabelängen',
    minTier: 'FREE',
    limits: lim(2_000, 10_000, 25_000),
    overridable: false,
  },
} as const satisfies Record<string, FeatureDefinition>;

export type FeatureKey = keyof typeof FEATURES;

export interface EntitlementContext {
  tier: PlanTier;
  /** Individuelle Overrides: featureKey -> absolutes Limit. */
  overrides?: Partial<Record<FeatureKey, number>>;
}

export function hasFeature(ctx: EntitlementContext, feature: FeatureKey): boolean {
  const def: FeatureDefinition = FEATURES[feature];
  if (ctx.overrides?.[feature] !== undefined) return true;
  return TIER_RANK[ctx.tier] >= TIER_RANK[def.minTier];
}

/** Liefert das effektive Limit (0 = nicht verfügbar). Features ohne Limit liefern Infinity, wenn verfügbar. */
export function getLimit(ctx: EntitlementContext, feature: FeatureKey): number {
  const def: FeatureDefinition = FEATURES[feature];
  const override = ctx.overrides?.[feature];
  const base = def.limits ? def.limits[ctx.tier] : hasFeature(ctx, feature) ? Number.POSITIVE_INFINITY : 0;
  if (override !== undefined && def.overridable) return Math.max(base, override);
  return hasFeature(ctx, feature) ? base : 0;
}

export class EntitlementError extends Error {
  readonly code = 'ENTITLEMENT_LIMIT';
  constructor(
    readonly feature: FeatureKey,
    readonly limit: number,
    readonly requiredTier: PlanTier | null,
  ) {
    super(
      limit === 0
        ? t('Die Funktion „{label}“ erfordert {v}.', {
            label: t(FEATURES[feature].label),
            v: requiredTier ?? t('ein höheres Paket'),
          })
        : t('Limit erreicht: {label} (max. {limit}).', { label: t(FEATURES[feature].label), limit }),
    );
  }
}

/** Kleinste Stufe, deren Limit `needed` erlaubt – für Upgrade-Hinweise. */
export function requiredTierFor(feature: FeatureKey, needed: number): PlanTier | null {
  const def: FeatureDefinition = FEATURES[feature];
  for (const tier of PLAN_TIERS) {
    if (TIER_RANK[tier] < TIER_RANK[def.minTier]) continue;
    const l = def.limits ? def.limits[tier] : Number.POSITIVE_INFINITY;
    if (l >= needed) return tier;
  }
  return null;
}

/**
 * Prüft, ob nach dem Hinzufügen von `adding` Einträgen zu `current` das Limit eingehalten wird.
 * Wirft `EntitlementError`, wenn nicht.
 */
export function assertWithinLimit(
  ctx: EntitlementContext,
  feature: FeatureKey,
  current: number,
  adding = 1,
): void {
  const limit = getLimit(ctx, feature);
  if (current + adding > limit) {
    throw new EntitlementError(feature, limit, requiredTierFor(feature, current + adding));
  }
}

export function assertFeature(ctx: EntitlementContext, feature: FeatureKey): void {
  if (!hasFeature(ctx, feature)) {
    throw new EntitlementError(feature, 0, FEATURES[feature].minTier);
  }
}

export const PLAN_DISPLAY: Record<PlanTier, { name: string; monthlyEur: number; yearlyEur: number }> = {
  FREE: { name: 'Free', monthlyEur: 0, yearlyEur: 0 },
  PREMIUM: { name: 'Premium', monthlyEur: 4.99, yearlyEur: 49.99 },
  PREMIUM_PLUS: { name: 'Premium Plus', monthlyEur: 9.99, yearlyEur: 99.99 },
};
