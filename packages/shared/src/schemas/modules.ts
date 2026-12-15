import { z } from 'zod';
import { hexColor, messageTemplateSchema, snowflake, snowflakeList, timezone } from './common.js';

/** Alle konfigurierbaren Module mit Metadaten für Dashboard und Bot. */
export const MODULE_KEYS = [
  'general',
  'moderation',
  'automod',
  'logging',
  'autoroles',
  'welcome',
  'reactionRoles',
  'customCommands',
  'triggers',
  'suggestions',
  'starboard',
  'sticky',
  'levels',
  'tempChannels',
  'feeds',
  'reminders',
  'scheduled',
  'fun',
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const LOG_EVENTS = [
  'messageDelete',
  'messageEdit',
  'messageBulkDelete',
  'memberJoin',
  'memberLeave',
  'memberBan',
  'memberUnban',
  'memberRoleUpdate',
  'memberNicknameUpdate',
  'memberAvatarUpdate',
  'roleCreate',
  'roleDelete',
  'roleUpdate',
  'channelCreate',
  'channelDelete',
  'channelUpdate',
  'voiceJoin',
  'voiceLeave',
  'voiceMove',
  'voiceStateUpdate',
  'guildUpdate',
  'inviteCreate',
  'inviteDelete',
  'moderationAction',
] as const;
export type LogEvent = (typeof LOG_EVENTS)[number];

export const generalConfigSchema = z.object({
  /** Standard-Zeitzone für neue geplante Nachrichten und Datumsangaben im Dashboard. */
  timezone: timezone.default('Europe/Berlin'),
  embedColor: hexColor.default('#6366f1'),
  /** Legacy-Präfix für Custom Commands und Tags (Slash Commands sind primär). */
  prefix: z.string().min(1).max(5).default('!'),
  /** Mitglieder mit diesen Rollen dürfen das Dashboard dieses Servers verwalten (zusätzlich zu „Server verwalten“). */
  managerRoleIds: snowflakeList,
  /** Aufbewahrungsfrist für Moderationsfälle, Statistiken und Audit-Logs in Tagen (0 = unbegrenzt). */
  dataRetentionDays: z.number().int().min(0).max(3650).default(0),
});

export const punishmentActionSchema = z.enum(['warn', 'timeout', 'kick', 'ban', 'tempban', 'softban']);

export const moderationConfigSchema = z.object({
  modlogChannelId: snowflake.nullable().default(null),
  dmOnAction: z.boolean().default(true),
  requireReason: z.boolean().default(false),
  protectedRoleIds: snowflakeList,
  /** Automatische Eskalation nach Warnungen. */
  warnThresholds: z
    .array(
      z.object({
        count: z.number().int().min(1).max(100),
        action: punishmentActionSchema.exclude(['warn']),
        durationSeconds: z.number().int().min(60).max(31536000).optional(),
      }),
    )
    .max(10)
    .default([]),
  /** Wie lange Warnungen für Schwellenwerte zählen (0 = für immer). */
  warnExpiryDays: z.number().int().min(0).max(3650).default(0),
});

export const automodGlobalSchema = z.object({
  raid: z
    .object({
      enabled: z.boolean().default(false),
      joinThreshold: z.number().int().min(3).max(500).default(10),
      windowSeconds: z.number().int().min(5).max(600).default(30),
      action: z.enum(['kick', 'ban', 'timeout', 'alert']).default('alert'),
      alertChannelId: snowflake.nullable().default(null),
    })
    .default({ enabled: false, joinThreshold: 10, windowSeconds: 30, action: 'alert', alertChannelId: null }),
  accountAge: z
    .object({
      enabled: z.boolean().default(false),
      minDays: z.number().int().min(1).max(365).default(7),
      action: z.enum(['kick', 'ban', 'timeout']).default('kick'),
      dmMessage: z.string().max(1000).default('Dein Account ist zu neu, um diesem Server beizutreten.'),
    })
    .default({ enabled: false, minDays: 7, action: 'kick', dmMessage: 'Dein Account ist zu neu, um diesem Server beizutreten.' }),
  /** Eskalation bei wiederholten Automod-Verstößen innerhalb eines Zeitfensters. */
  escalation: z
    .array(
      z.object({
        violations: z.number().int().min(2).max(100),
        windowMinutes: z.number().int().min(1).max(10080),
        action: z.enum(['timeout', 'kick', 'ban', 'tempban']),
        durationSeconds: z.number().int().min(60).max(31536000).optional(),
      }),
    )
    .max(10)
    .default([]),
  exemptChannelIds: snowflakeList,
  exemptRoleIds: snowflakeList,
});

export const loggingConfigSchema = z.object({
  routes: z
    .array(z.object({ channelId: snowflake, events: z.array(z.enum(LOG_EVENTS)).min(1) }))
    .max(25)
    .default([]),
  ignoredChannelIds: snowflakeList,
  ignoredRoleIds: snowflakeList,
  ignoreBots: z.boolean().default(true),
});

export const autorolesConfigSchema = z.object({
  roles: z
    .array(z.object({ roleId: snowflake, delaySeconds: z.number().int().min(0).max(604800).default(0) }))
    .max(25)
    .default([]),
  botRoleIds: snowflakeList,
  skipBots: z.boolean().default(true),
  excludedUserIds: snowflakeList,
  sticky: z
    .object({
      enabled: z.boolean().default(false),
      /** Leer = alle Rollen außer ausgeschlossenen. */
      roleIds: snowflakeList,
      excludedRoleIds: snowflakeList,
    })
    .default({ enabled: false, roleIds: [], excludedRoleIds: [] }),
});

const welcomeMessageSchema = z.object({
  id: z.string().min(1).max(40),
  enabled: z.boolean().default(true),
  channelId: snowflake,
  message: messageTemplateSchema,
});

export const welcomeConfigSchema = z.object({
  messages: z.array(welcomeMessageSchema).max(10).default([]),
  dm: z
    .object({ enabled: z.boolean().default(false), message: messageTemplateSchema.optional() })
    .default({ enabled: false }),
  farewell: z
    .object({
      enabled: z.boolean().default(false),
      channelId: snowflake.nullable().default(null),
      message: messageTemplateSchema.optional(),
    })
    .default({ enabled: false, channelId: null }),
  banAnnouncement: z
    .object({
      enabled: z.boolean().default(false),
      channelId: snowflake.nullable().default(null),
      message: messageTemplateSchema.optional(),
    })
    .default({ enabled: false, channelId: null }),
});

export const starboardConfigSchema = z.object({
  channelId: snowflake.nullable().default(null),
  emoji: z.string().min(1).max(64).default('⭐'),
  threshold: z.number().int().min(1).max(100).default(3),
  allowSelfStar: z.boolean().default(false),
  removeBelowThreshold: z.boolean().default(true),
  ignoredChannelIds: snowflakeList,
  ignoredRoleIds: snowflakeList,
  allowNsfw: z.boolean().default(false),
  color: hexColor.default('#f59e0b'),
});

export const suggestionsConfigSchema = z.object({
  channelId: snowflake.nullable().default(null),
  decisionLogChannelId: snowflake.nullable().default(null),
  allowAnonymous: z.boolean().default(false),
  dmOnDecision: z.boolean().default(true),
  createThread: z.boolean().default(false),
  minVotesForDecision: z.number().int().min(0).max(1000).default(0),
  /** Rollen, die Vorschläge annehmen/ablehnen dürfen (zusätzlich zu Manage Server). */
  reviewerRoleIds: snowflakeList,
});

export const levelsConfigSchema = z.object({
  xpMin: z.number().int().min(1).max(500).default(15),
  xpMax: z.number().int().min(1).max(1000).default(25),
  cooldownSeconds: z.number().int().min(0).max(3600).default(60),
  curve: z
    .object({ base: z.number().int().min(10).max(10000).default(100), factor: z.number().int().min(0).max(1000).default(50) })
    .default({ base: 100, factor: 50 }),
  announce: z
    .object({
      mode: z.enum(['off', 'current', 'channel', 'dm']).default('current'),
      channelId: snowflake.nullable().default(null),
      message: z.string().max(2000).default('GG {user(mention)}, du bist jetzt Level **{level}**! 🎉'),
    })
    .default({ mode: 'current', channelId: null, message: 'GG {user(mention)}, du bist jetzt Level **{level}**! 🎉' }),
  roleRewards: z.array(z.object({ level: z.number().int().min(1).max(1000), roleId: snowflake })).max(100).default([]),
  /** true = alle bisherigen Belohnungen behalten, false = nur höchste Belohnung. */
  stackRewards: z.boolean().default(true),
  ignoredChannelIds: snowflakeList,
  ignoredRoleIds: snowflakeList,
  channelMultipliers: z
    .array(z.object({ channelId: snowflake, multiplier: z.number().min(0).max(10) }))
    .max(100)
    .default([]),
  roleMultipliers: z.array(z.object({ roleId: snowflake, multiplier: z.number().min(0).max(10) })).max(100).default([]),
});

export const tempChannelsConfigSchema = z.object({
  generators: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        lobbyChannelId: snowflake,
        categoryId: snowflake.nullable().default(null),
        nameTemplate: z.string().min(1).max(90).default("{user(name)}'s Kanal"),
        userLimit: z.number().int().min(0).max(99).default(0),
        createTextChannel: z.boolean().default(false),
        ownerCanManage: z.boolean().default(true),
      }),
    )
    .max(20)
    .default([]),
});

export const funConfigSchema = z.object({
  disabledCommands: z.array(z.string().max(32)).max(50).default([]),
});

export const MODULE_CONFIG_SCHEMAS = {
  general: generalConfigSchema,
  moderation: moderationConfigSchema,
  automod: automodGlobalSchema,
  logging: loggingConfigSchema,
  autoroles: autorolesConfigSchema,
  welcome: welcomeConfigSchema,
  starboard: starboardConfigSchema,
  suggestions: suggestionsConfigSchema,
  levels: levelsConfigSchema,
  tempChannels: tempChannelsConfigSchema,
  fun: funConfigSchema,
} as const;

export type ConfigurableModule = keyof typeof MODULE_CONFIG_SCHEMAS;
export type ModuleConfig<M extends ConfigurableModule> = z.infer<(typeof MODULE_CONFIG_SCHEMAS)[M]>;
export type ModuleConfigs = { [M in ConfigurableModule]: ModuleConfig<M> };

export function isConfigurableModule(key: string): key is ConfigurableModule {
  return Object.hasOwn(MODULE_CONFIG_SCHEMAS, key);
}

export function defaultModuleConfig<M extends ConfigurableModule>(module: M): ModuleConfig<M> {
  return MODULE_CONFIG_SCHEMAS[module].parse({}) as ModuleConfig<M>;
}

export interface ModuleMeta {
  key: ModuleKey;
  name: string;
  category: 'Allgemein' | 'Moderation' | 'Rollen' | 'Community' | 'Automatisierung' | 'Benachrichtigungen';
  description: string;
  defaultEnabled: boolean;
}

export const MODULES: ModuleMeta[] = [
  { key: 'general', name: 'Allgemein', category: 'Allgemein', description: 'Sprache, Zeitzone, Farben', defaultEnabled: true },
  { key: 'moderation', name: 'Moderation', category: 'Moderation', description: 'Fälle, Warnungen, Strafen, Modlog', defaultEnabled: true },
  { key: 'automod', name: 'Automod', category: 'Moderation', description: 'Regelbasierte Automoderation', defaultEnabled: false },
  { key: 'logging', name: 'Logging', category: 'Moderation', description: 'Server-Ereignisse protokollieren', defaultEnabled: false },
  { key: 'autoroles', name: 'Autorollen', category: 'Rollen', description: 'Rollen beim Beitritt, Sticky Roles', defaultEnabled: false },
  { key: 'reactionRoles', name: 'Reaction Roles', category: 'Rollen', description: 'Rollen per Reaktion, Button oder Menü', defaultEnabled: true },
  { key: 'welcome', name: 'Welcome & Farewell', category: 'Community', description: 'Begrüßung und Abschied', defaultEnabled: false },
  { key: 'suggestions', name: 'Suggestions', category: 'Community', description: 'Vorschläge mit Abstimmung', defaultEnabled: false },
  { key: 'starboard', name: 'Starboard', category: 'Community', description: 'Beliebte Nachrichten hervorheben', defaultEnabled: false },
  { key: 'sticky', name: 'Sticky Messages', category: 'Community', description: 'Nachrichten am Kanalende halten', defaultEnabled: false },
  { key: 'levels', name: 'Levels & XP', category: 'Community', description: 'XP, Level, Belohnungen', defaultEnabled: false },
  { key: 'tempChannels', name: 'Temp Channels', category: 'Community', description: 'Join-to-Create-Sprachkanäle', defaultEnabled: false },
  { key: 'customCommands', name: 'Custom Commands', category: 'Automatisierung', description: 'Eigene Befehle und Tags mit TagScript', defaultEnabled: true },
  { key: 'triggers', name: 'Trigger', category: 'Automatisierung', description: 'Automatische Reaktionen auf Ereignisse', defaultEnabled: false },
  { key: 'reminders', name: 'Reminders', category: 'Automatisierung', description: 'Erinnerungen für Benutzer', defaultEnabled: true },
  { key: 'scheduled', name: 'Geplante Nachrichten', category: 'Automatisierung', description: 'Cron-basierte Ankündigungen', defaultEnabled: false },
  { key: 'feeds', name: 'Feeds', category: 'Benachrichtigungen', description: 'Twitch, YouTube, RSS, Gaming Deals', defaultEnabled: false },
  { key: 'fun', name: 'Fun', category: 'Community', description: '8ball, Würfel, Umfragen …', defaultEnabled: true },
];
