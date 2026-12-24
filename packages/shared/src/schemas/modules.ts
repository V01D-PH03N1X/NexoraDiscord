import { z } from 'zod';
import { CARD_BACKGROUNDS } from '../cards.js';
import { hexColor, messageTemplateSchema, snowflake, snowflakeList, timezone } from './common.js';

/** Alle konfigurierbaren Module mit Metadaten für Dashboard und Bot. */
export const MODULE_KEYS = [
  'general',
  'moderation',
  'automod',
  'autoPurge',
  'logging',
  'autoroles',
  'welcome',
  'reactionRoles',
  'customCommands',
  'triggers',
  'suggestions',
  'tickets',
  'starboard',
  'sticky',
  'levels',
  'tempChannels',
  'camOnly',
  'birthdays',
  'giveaways',
  'counting',
  'quiz',
  'statChannels',
  'lfg',
  'qotd',
  'backups',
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
  'messagePin',
  'memberJoin',
  'memberLeave',
  'memberBan',
  'memberUnban',
  'memberKick',
  'memberTimeout',
  'memberTimeoutRemove',
  'memberRoleUpdate',
  'memberNicknameUpdate',
  'memberAvatarUpdate',
  'roleCreate',
  'roleDelete',
  'roleUpdate',
  'channelCreate',
  'channelDelete',
  'channelUpdate',
  'threadCreate',
  'threadDelete',
  'threadUpdate',
  'voiceJoin',
  'voiceLeave',
  'voiceMove',
  'voiceStateUpdate',
  'guildUpdate',
  'inviteCreate',
  'inviteDelete',
  'emojiUpdate',
  'stickerUpdate',
  'webhookUpdate',
  'botAdd',
  'moderationAction',
] as const;
export type LogEvent = (typeof LOG_EVENTS)[number];

export const generalConfigSchema = z.object({
  /** Sprache der Bot-Antworten, Protokolle und Standardtexte auf diesem Server. */
  language: z.enum(['de', 'en']).default('de'),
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
    .default({
      enabled: false,
      minDays: 7,
      action: 'kick',
      dmMessage: 'Dein Account ist zu neu, um diesem Server beizutreten.',
    }),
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

/** Aussehen einer Bildkarte. Das eigene Bild (`image`) liegt in einer eigenen Tabelle. */
const cardDesign = {
  background: z.enum(CARD_BACKGROUNDS).default('aurora'),
  /** null = Farbe der Vorlage */
  accent: hexColor.nullable().default(null),
};

const welcomeMessageSchema = z.object({
  id: z.string().min(1).max(40),
  enabled: z.boolean().default(true),
  channelId: snowflake,
  message: messageTemplateSchema,
  /** Willkommenskarte als Bild anhängen. */
  card: z.boolean().default(false),
});

export const welcomeConfigSchema = z.object({
  messages: z.array(welcomeMessageSchema).max(10).default([]),
  card: z
    .object({
      ...cardDesign,
      headline: z.string().max(120).default('Willkommen'),
      subline: z.string().max(200).default('Du bist Mitglied Nr. {membercount}'),
    })
    .prefault({}),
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
  /** Antwort auf /rank als Bild. */
  card: z.object({ enabled: z.boolean().default(true), ...cardDesign }).prefault({}),
  xpMin: z.number().int().min(1).max(500).default(15),
  xpMax: z.number().int().min(1).max(1000).default(25),
  cooldownSeconds: z.number().int().min(0).max(3600).default(60),
  curve: z
    .object({
      base: z.number().int().min(10).max(10000).default(100),
      factor: z.number().int().min(0).max(1000).default(50),
    })
    .default({ base: 100, factor: 50 }),
  announce: z
    .object({
      mode: z.enum(['off', 'current', 'channel', 'dm']).default('current'),
      channelId: snowflake.nullable().default(null),
      message: z.string().max(2000).default('GG {user(mention)}, du bist jetzt Level **{level}**! 🎉'),
    })
    .default({
      mode: 'current',
      channelId: null,
      message: 'GG {user(mention)}, du bist jetzt Level **{level}**! 🎉',
    }),
  roleRewards: z
    .array(z.object({ level: z.number().int().min(1).max(1000), roleId: snowflake }))
    .max(100)
    .default([]),
  /** true = alle bisherigen Belohnungen behalten, false = nur höchste Belohnung. */
  stackRewards: z.boolean().default(true),
  ignoredChannelIds: snowflakeList,
  ignoredRoleIds: snowflakeList,
  channelMultipliers: z
    .array(z.object({ channelId: snowflake, multiplier: z.number().min(0).max(10) }))
    .max(100)
    .default([]),
  roleMultipliers: z
    .array(z.object({ roleId: snowflake, multiplier: z.number().min(0).max(10) }))
    .max(100)
    .default([]),
});

export const TEMP_VOICE_PRIVACY = ['open', 'locked', 'hidden'] as const;
export type TempVoicePrivacy = (typeof TEMP_VOICE_PRIVACY)[number];

export const tempChannelGeneratorSchema = z.object({
  id: z.string().min(1).max(40),
  lobbyChannelId: snowflake,
  categoryId: snowflake.nullable().default(null),
  nameTemplate: z.string().min(1).max(90).default("{user(name)}'s Kanal"),
  userLimit: z.number().int().min(0).max(99).default(0),
  /** Bitrate in kbit/s; null = Server-Standard. Wird auf das Maximum des Servers begrenzt. */
  bitrate: z.number().int().min(8).max(384).nullable().default(null),
  /** Sichtbarkeit neuer Kanäle: offen, gesperrt (nur Vertraute verbinden) oder versteckt. */
  privacy: z.enum(TEMP_VOICE_PRIVACY).default('open'),
  /** Steuerungs-Interface mit Buttons in den Chat des Sprachkanals senden. */
  sendInterface: z.boolean().default(true),
  createTextChannel: z.boolean().default(false),
  /** Besitzer erhält zusätzlich Discord-Rechte (Kanal verwalten, verschieben, stummschalten). */
  ownerCanManage: z.boolean().default(false),
});

export const tempChannelsConfigSchema = z.object({
  generators: z.array(tempChannelGeneratorSchema).max(20).default([]),
  /** Kanal für das zentrale Steuerungs-Interface (wird über das Dashboard gesendet). */
  interfaceChannelId: snowflake.nullable().default(null),
  /** Verlässt der Besitzer den Kanal, geht er automatisch an das nächste Mitglied über. */
  transferOnOwnerLeave: z.boolean().default(false),
  /** Name, Limit, Privatsphäre, Region und Listen pro Mitglied speichern und wiederverwenden. */
  rememberSettings: z.boolean().default(true),
  /** Besitzer dürfen einen Warteraum aktivieren: Wer ihn betritt, bittet um Einlass. */
  allowWaitingRoom: z.boolean().default(true),
  /** Wörter, die in Kanalnamen nicht erlaubt sind (Groß-/Kleinschreibung egal). */
  blockedNameWords: z.array(z.string().trim().min(1).max(50)).max(100).default([]),
  /** Rollen, die jeden temporären Kanal verwalten dürfen (zusätzlich zu „Kanäle verwalten“). */
  managerRoleIds: snowflakeList,
});

/** So viele Knöpfe bzw. Menüeinträge erlaubt Discord in einer Nachricht. */
export const TICKET_CATEGORY_MAX = 25;
export const TICKET_PANEL_STYLES = ['buttons', 'menu'] as const;

export const ticketCategorySchema = z.object({
  id: z.string().regex(/^[\w-]{1,36}$/),
  name: z.string().trim().min(1, 'Jede Ticket-Art braucht einen Namen').max(80),
  emoji: z.string().max(64).default(''),
  /** Zweite Zeile im Auswahlmenü. */
  description: z.string().max(100).default(''),
  /** Discord-Kategorie, in der die Ticketkanäle entstehen (null = ohne Kategorie). */
  parentId: snowflake.nullable().default(null),
  /** Zusätzlich zu den allgemeinen Teamrollen, z. B. eigene Rolle für Beschwerden. */
  roleIds: z.array(snowflake).max(10).default([]),
  /** Wird vor dem Öffnen in einem Fenster gefragt (leer = sofort öffnen). Discord erlaubt 45 Zeichen. */
  question: z.string().trim().max(45).default(''),
});
export type TicketCategory = z.infer<typeof ticketCategorySchema>;

export const ticketsConfigSchema = z.object({
  /** Kanal, in dem die Nachricht zum Öffnen steht. */
  panelChannelId: snowflake.nullable().default(null),
  panelMessage: messageTemplateSchema.default({
    content: '',
    embed: {
      title: 'Brauchst du Hilfe?',
      description: 'Öffne ein Ticket. Nur du und das Team können es lesen.',
      timestamp: false,
      fields: [],
    },
  }),
  panelStyle: z.enum(TICKET_PANEL_STYLES).default('buttons'),
  categories: z
    .array(ticketCategorySchema)
    .max(TICKET_CATEGORY_MAX)
    .refine((c) => new Set(c.map((x) => x.id)).size === c.length, 'Jede Ticket-Art braucht eine eigene ID')
    .default([]),
  /** Rollen, die jedes Ticket sehen und bearbeiten. */
  supportRoleIds: z.array(snowflake).max(10).default([]),
  /** Wer eine dieser Rollen hat, kann keine Tickets öffnen. */
  blockedRoleIds: snowflakeList,
  /** Erste Nachricht im Ticket. */
  openMessage: messageTemplateSchema.default({
    content: 'Hallo {user(mention)}, beschreibe dein Anliegen. Das Team meldet sich so bald wie möglich.',
  }),
  pingSupport: z.boolean().default(true),
  maxOpenPerUser: z.number().int().min(1).max(10).default(1),
  /** Mitglieder dürfen ihr eigenes Ticket schließen. */
  allowUserClose: z.boolean().default(true),
  /** Kanal für Gesprächsprotokolle (null = kein Protokoll). */
  logChannelId: snowflake.nullable().default(null),
  /** Protokoll beim Schließen auch per Direktnachricht an das Mitglied. */
  dmTranscript: z.boolean().default(false),
  /** Nach so vielen Stunden ohne Nachricht automatisch schließen (0 = nie). */
  autoCloseHours: z.number().int().min(0).max(720).default(0),
});

export const birthdaysConfigSchema = z.object({
  channelId: snowflake.nullable().default(null),
  message: messageTemplateSchema.default({
    content: '🎂 Alles Gute zum Geburtstag, {user(mention)}!{if({age}!=): Du wirst heute **{age}**.|}',
  }),
  /** Blätterbare Liste aller Geburtstage, die im selben Kanal immer ganz unten steht. */
  listEnabled: z.boolean().default(false),
  /** Rolle, die Geburtstagskinder für 24 Stunden erhalten. */
  roleId: snowflake.nullable().default(null),
  /** Uhrzeit (0–23) der Gratulation in der Zeitzone des Mitglieds bzw. des Servers. */
  announceHour: z.number().int().min(0).max(23).default(9),
  /** Persönliche Zeitzone der Mitglieder verwenden (sonst nur die Server-Zeitzone). */
  useMemberTimezone: z.boolean().default(true),
  /** Mitglieder dürfen ihr Geburtsjahr angeben; das Alter wird als {age} verfügbar. */
  allowYear: z.boolean().default(true),
  /** Mitglied in der Gratulation erwähnen (Ping). */
  pingMember: z.boolean().default(true),
  /** Nur Mitglieder mit einer dieser Rollen dürfen einen Geburtstag eintragen (leer = alle). */
  allowedRoleIds: snowflakeList,
});

/**
 * AutoPurge löscht über Discords Sammel-Löschung, die nur Nachrichten unter 14 Tagen erfasst.
 * Das Höchstalter liegt mit Abstand darunter, damit jede Nachricht rechtzeitig erreicht wird.
 */
export const AUTO_PURGE_MAX_AGE_SECONDS = 13 * 86_400;
export const AUTO_PURGE_AUTHORS = ['all', 'users', 'bots'] as const;

export const autoPurgeConfigSchema = z.object({
  rules: z
    .array(
      z.object({
        channelId: snowflake,
        enabled: z.boolean().default(true),
        /** Nachrichten, die älter sind, werden gelöscht. */
        maxAgeSeconds: z
          .number()
          .int()
          .min(60, 'Mindestens 1 Minute')
          .max(AUTO_PURGE_MAX_AGE_SECONDS, 'Höchstens 13 Tage')
          .default(86_400),
        /** Wessen Nachrichten gelöscht werden. */
        authors: z.enum(AUTO_PURGE_AUTHORS).default('all'),
        keepPinned: z.boolean().default(true),
      }),
    )
    .max(250)
    .refine(
      (r) => new Set(r.map((x) => x.channelId)).size === r.length,
      'Jeder Kanal darf nur einmal vorkommen',
    )
    .default([]),
});
export type AutoPurgeRule = z.infer<typeof autoPurgeConfigSchema>['rules'][number];

export const camOnlyConfigSchema = z.object({
  /** Sprachkanäle, in denen die Kamera an sein muss. */
  channelIds: z.array(snowflake).max(50).default([]),
  /** Wie lange die Kamera am Stück aus sein darf, bevor das Mitglied getrennt wird. */
  graceSeconds: z
    .number()
    .int()
    .min(30, 'Mindestens 30 Sekunden')
    .max(3600, 'Höchstens 1 Stunde')
    .default(300),
  /** Vor dem Trennen im Chat des Sprachkanals erinnern. */
  warn: z.boolean().default(true),
  /** Nach dem Trennen per Direktnachricht erklären, warum. */
  dmOnDisconnect: z.boolean().default(true),
  exemptRoleIds: snowflakeList,
});

export const giveawaysConfigSchema = z.object({
  /** Dürfen Gewinnspiele starten und beenden, auch ohne „Server verwalten“. */
  managerRoleIds: z.array(snowflake).max(10).default([]),
  /** Gewinner zusätzlich per Direktnachricht benachrichtigen. */
  dmWinners: z.boolean().default(true),
});

export const GIVEAWAY_MIN_SECONDS = 60;
export const GIVEAWAY_MAX_SECONDS = 60 * 86_400;
/** Ein Gewinnspiel starten; Dashboard und `/giveaway` schicken dieselben Angaben an den Bot. */
export const giveawayInputSchema = z.object({
  channelId: snowflake,
  prize: z.string().trim().min(1, 'Gib an, was es zu gewinnen gibt').max(200),
  description: z.string().trim().max(1000).default(''),
  winnerCount: z.number().int().min(1).max(20).default(1),
  durationSeconds: z
    .number()
    .int()
    .min(GIVEAWAY_MIN_SECONDS, 'Mindestens 1 Minute')
    .max(GIVEAWAY_MAX_SECONDS, 'Höchstens 60 Tage'),
  requiredRoleId: snowflake.nullable().default(null),
  minLevel: z.number().int().min(0).max(500).default(0),
});
export type GiveawayInput = z.infer<typeof giveawayInputSchema>;

export const countingConfigSchema = z.object({
  channelId: snowflake.nullable().default(null),
  /** Bei einer falschen Zahl wieder bei 1 anfangen. */
  resetOnMistake: z.boolean().default(true),
  /** Dieselbe Person darf mehrmals hintereinander zählen. */
  allowSameUser: z.boolean().default(false),
  /** Nachrichten löschen, die keine Zahl sind. */
  numbersOnly: z.boolean().default(false),
});

export const quizQuestionSchema = z
  .object({
    question: z.string().trim().min(1, 'Jede Frage braucht einen Text').max(250),
    /** Discord erlaubt 80 Zeichen auf einem Knopf. */
    answers: z.array(z.string().trim().min(1, 'Fülle alle Antworten aus').max(80)).min(2).max(4),
    /** Position der richtigen Antwort; angezeigt wird gemischt. */
    correct: z.number().int().min(0).max(3),
  })
  .refine((q) => q.correct < q.answers.length, 'Wähle eine richtige Antwort');
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const quizConfigSchema = z.object({
  answerSeconds: z.number().int().min(10).max(60).default(20),
  /** Mitgelieferte Fragen verwenden. */
  useBuiltin: z.boolean().default(true),
  questions: z.array(quizQuestionSchema).max(500).default([]),
  /** Leer = in jedem Kanal. */
  channelIds: snowflakeList,
});

export const STAT_COUNTER_TYPES = [
  'members',
  'humans',
  'bots',
  'online',
  'role',
  'voice',
  'boosts',
  'channels',
  'roles',
] as const;
export type StatCounterType = (typeof STAT_COUNTER_TYPES)[number];

export const statChannelsConfigSchema = z.object({
  /** Discord-Kategorie für die Kanäle (null = ganz oben ohne Kategorie). */
  parentId: snowflake.nullable().default(null),
  counters: z
    .array(
      z
        .object({
          id: z.string().regex(/^[\w-]{1,36}$/),
          type: z.enum(STAT_COUNTER_TYPES),
          /** Nur für `role`: Mitglieder mit dieser Rolle zählen. */
          roleId: snowflake.nullable().default(null),
          name: z
            .string()
            .trim()
            .max(80)
            .refine((n) => n.includes('{count}'), 'Der Name muss {count} enthalten'),
        })
        .refine((c) => c.type !== 'role' || c.roleId !== null, 'Wähle eine Rolle zum Zählen'),
    )
    .max(25)
    .refine((c) => new Set(c.map((x) => x.id)).size === c.length, 'Jeder Zähler braucht eine eigene ID')
    .default([]),
});
export type StatCounter = z.infer<typeof statChannelsConfigSchema>['counters'][number];

export const LFG_MIN_SLOTS = 2;
export const LFG_MAX_SLOTS = 20;
export const lfgConfigSchema = z.object({
  /** null = Suchen erscheinen dort, wo der Befehl benutzt wird. */
  channelId: snowflake.nullable().default(null),
  /** Vorschläge beim Tippen; andere Spiele sind trotzdem möglich. */
  games: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  /** Rolle, die bei neuen Suchen erwähnt wird. */
  pingRoleId: snowflake.nullable().default(null),
  createVoice: z.boolean().default(true),
  /** null = Kategorie des Textkanals */
  voiceCategoryId: snowflake.nullable().default(null),
  /** Nur wer beigetreten ist, darf in den Sprachkanal. */
  playersOnly: z.boolean().default(false),
  /** So lange bleibt eine Suche offen. */
  expireMinutes: z.number().int().min(15).max(1440).default(120),
});

export const qotdConfigSchema = z.object({
  channelId: snowflake.nullable().default(null),
  /** Uhrzeit in der Zeitzone des Servers. */
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Gib eine Uhrzeit wie 12:00 an')
    .default('12:00'),
  /** Mitgelieferte Fragen verwenden. */
  useBuiltin: z.boolean().default(true),
  questions: z.array(z.string().trim().min(1).max(300)).max(1000).default([]),
  /** Zu jeder Frage einen Thread für die Antworten öffnen. */
  createThread: z.boolean().default(true),
  pingRoleId: snowflake.nullable().default(null),
});

export const BACKUP_INTERVALS = ['off', 'daily', 'weekly'] as const;
export const backupsConfigSchema = z.object({
  interval: z.enum(BACKUP_INTERVALS).default('off'),
});

/** Alle Befehle des Fun-Moduls (Dashboard, API-Befehlsrechte und Bot nutzen dieselbe Liste). */
export const FUN_COMMANDS = [
  '8ball',
  'roll',
  'coinflip',
  'choose',
  'poll',
  'rps',
  'tictactoe',
  'slots',
  'ship',
  'rate',
  'hug',
  'pat',
  'highfive',
  'boop',
  'slap',
  'joke',
  'compliment',
  'fortune',
  'truthordare',
  'wouldyourather',
  'mock',
  'reverse',
] as const;

/** Slash Commands, die nur bei eingeschaltetem Modul antworten (ein Test gleicht sie mit dem Bot ab). */
export const MODULE_COMMANDS: Partial<Record<ModuleKey, readonly string[]>> = {
  moderation: [
    'ban',
    'tempban',
    'softban',
    'kick',
    'timeout',
    'untimeout',
    'warn',
    'unban',
    'unwarn',
    'clearwarnings',
    'warnings',
    'case',
    'reason',
    'note',
    'purge',
    'slowmode',
    'lock',
    'unlock',
    'nick',
  ],
  reactionRoles: ['reactionrole'],
  suggestions: ['suggest', 'suggestion'],
  tickets: ['ticket'],
  levels: ['rank', 'leaderboard'],
  tempChannels: ['voice'],
  birthdays: ['birthday'],
  giveaways: ['giveaway'],
  counting: ['counting'],
  quiz: ['quiz'],
  lfg: ['lfg'],
  qotd: ['qotd'],
  customCommands: ['tag'],
  reminders: ['remind'],
  fun: FUN_COMMANDS,
};

/** Modul, zu dem ein Slash Command gehört; `undefined` bei Befehlen, die immer antworten. */
export const moduleOfCommand = (command: string): ModuleKey | undefined =>
  (Object.keys(MODULE_COMMANDS) as ModuleKey[]).find((m) => MODULE_COMMANDS[m]!.includes(command));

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
  tickets: ticketsConfigSchema,
  levels: levelsConfigSchema,
  tempChannels: tempChannelsConfigSchema,
  autoPurge: autoPurgeConfigSchema,
  camOnly: camOnlyConfigSchema,
  birthdays: birthdaysConfigSchema,
  giveaways: giveawaysConfigSchema,
  counting: countingConfigSchema,
  quiz: quizConfigSchema,
  statChannels: statChannelsConfigSchema,
  lfg: lfgConfigSchema,
  qotd: qotdConfigSchema,
  backups: backupsConfigSchema,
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
  {
    key: 'general',
    name: 'Allgemein',
    category: 'Allgemein',
    description: 'Sprache, Zeitzone, Farben',
    defaultEnabled: true,
  },
  {
    key: 'moderation',
    name: 'Moderation',
    category: 'Moderation',
    description: 'Fälle, Warnungen, Strafen, Modlog',
    defaultEnabled: true,
  },
  {
    key: 'automod',
    name: 'Automod',
    category: 'Moderation',
    description: 'Regelbasierte Automoderation',
    defaultEnabled: false,
  },
  {
    key: 'autoPurge',
    name: 'AutoPurge',
    category: 'Moderation',
    description: 'Alte Nachrichten automatisch löschen (Premium)',
    defaultEnabled: false,
  },
  {
    key: 'logging',
    name: 'Logging',
    category: 'Moderation',
    description: 'Server-Ereignisse protokollieren',
    defaultEnabled: false,
  },
  {
    key: 'autoroles',
    name: 'Autorollen',
    category: 'Rollen',
    description: 'Rollen beim Beitritt, Sticky Roles',
    defaultEnabled: false,
  },
  {
    key: 'reactionRoles',
    name: 'Reaction Roles',
    category: 'Rollen',
    description: 'Rollen per Reaktion, Button oder Menü',
    defaultEnabled: true,
  },
  {
    key: 'welcome',
    name: 'Welcome & Farewell',
    category: 'Community',
    description: 'Begrüßung und Abschied',
    defaultEnabled: false,
  },
  {
    key: 'suggestions',
    name: 'Suggestions',
    category: 'Community',
    description: 'Vorschläge mit Abstimmung',
    defaultEnabled: false,
  },
  {
    key: 'tickets',
    name: 'Tickets',
    category: 'Community',
    description: 'Private Kanäle für Fragen an das Team',
    defaultEnabled: false,
  },
  {
    key: 'starboard',
    name: 'Starboard',
    category: 'Community',
    description: 'Beliebte Nachrichten hervorheben',
    defaultEnabled: false,
  },
  {
    key: 'sticky',
    name: 'Sticky Messages',
    category: 'Community',
    description: 'Nachrichten am Kanalende halten',
    defaultEnabled: false,
  },
  {
    key: 'levels',
    name: 'Levels & XP',
    category: 'Community',
    description: 'XP, Level, Belohnungen',
    defaultEnabled: false,
  },
  {
    key: 'tempChannels',
    name: 'Temp Voice',
    category: 'Community',
    description: 'Join-to-Create-Sprachkanäle mit Steuerungs-Interface',
    defaultEnabled: false,
  },
  {
    key: 'camOnly',
    name: 'CamOnly-Kanäle',
    category: 'Community',
    description: 'Sprachkanäle mit Kamerapflicht',
    defaultEnabled: false,
  },
  {
    key: 'birthdays',
    name: 'Geburtstage',
    category: 'Community',
    description: 'Gratulationen und Geburtstagsrolle',
    defaultEnabled: false,
  },
  {
    key: 'giveaways',
    name: 'Gewinnspiele',
    category: 'Community',
    description: 'Teilnahme per Knopf und automatische Auslosung',
    defaultEnabled: false,
  },
  {
    key: 'counting',
    name: 'Zählkanal',
    category: 'Community',
    description: 'Gemeinsam so weit zählen wie möglich',
    defaultEnabled: false,
  },
  {
    key: 'quiz',
    name: 'Quiz',
    category: 'Community',
    description: 'Fragerunden mit Punkten und Bestenliste',
    defaultEnabled: false,
  },
  {
    key: 'statChannels',
    name: 'Statistik-Kanäle',
    category: 'Community',
    description: 'Mitgliederzahl und mehr als Kanalname',
    defaultEnabled: false,
  },
  {
    key: 'lfg',
    name: 'Mitspielersuche',
    category: 'Community',
    description: 'Mitspieler finden, auf Wunsch mit eigenem Sprachkanal',
    defaultEnabled: false,
  },
  {
    key: 'qotd',
    name: 'Frage des Tages',
    category: 'Community',
    description: 'Jeden Tag eine neue Frage zum Mitreden',
    defaultEnabled: false,
  },
  {
    key: 'customCommands',
    name: 'Custom Commands',
    category: 'Automatisierung',
    description: 'Eigene Befehle und Tags mit TagScript',
    defaultEnabled: true,
  },
  {
    key: 'triggers',
    name: 'Trigger',
    category: 'Automatisierung',
    description: 'Automatische Reaktionen auf Ereignisse',
    defaultEnabled: false,
  },
  {
    key: 'reminders',
    name: 'Reminders',
    category: 'Automatisierung',
    description: 'Erinnerungen für Benutzer',
    defaultEnabled: true,
  },
  {
    key: 'backups',
    name: 'Server-Backup',
    category: 'Automatisierung',
    description: 'Rollen, Kanäle und Einstellungen sichern',
    defaultEnabled: true,
  },
  {
    key: 'scheduled',
    name: 'Geplante Nachrichten',
    category: 'Automatisierung',
    description: 'Cron-basierte Ankündigungen',
    defaultEnabled: false,
  },
  {
    key: 'feeds',
    name: 'Feeds',
    category: 'Benachrichtigungen',
    description: 'Twitch, YouTube, RSS, Gaming Deals',
    defaultEnabled: false,
  },
  {
    key: 'fun',
    name: 'Fun',
    category: 'Community',
    description: 'Spiele, Würfel, Umfragen, Witze …',
    defaultEnabled: true,
  },
];
