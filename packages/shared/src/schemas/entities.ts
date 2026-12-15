import { z } from 'zod';
import { embedSchema, messageTemplateSchema, snowflake, snowflakeList, timezone } from './common.js';
import { t } from '@nexora/shared';

/* ----------------------------------------------------------------------------------------------
 * Automod-Regeln
 * -------------------------------------------------------------------------------------------- */
export const AUTOMOD_RULE_TYPES = [
  'spam',
  'duplicates',
  'mentionSpam',
  'massMention',
  'invites',
  'links',
  'badWords',
  'slurs',
  'attachmentSpam',
  'emojiSpam',
  'caps',
  'zalgo',
  'newlines',
  'regex',
] as const;
export type AutomodRuleType = (typeof AUTOMOD_RULE_TYPES)[number];

export const automodActionSchema = z.object({
  type: z.enum(['delete', 'warn', 'timeout', 'kick', 'ban', 'tempban', 'addRole', 'alert']),
  durationSeconds: z.number().int().min(10).max(31536000).optional(),
  roleId: snowflake.optional(),
  channelId: snowflake.optional(),
});
export type AutomodAction = z.infer<typeof automodActionSchema>;

const window = {
  maxCount: z.number().int().min(1).max(100),
  windowSeconds: z.number().int().min(1).max(3600),
};

export const automodConditionsSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('spam'), ...window }),
  z.object({ type: z.literal('duplicates'), ...window }),
  z.object({ type: z.literal('mentionSpam'), maxMentions: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal('massMention') }),
  z.object({
    type: z.literal('invites'),
    allowOwnGuild: z.boolean().default(true),
    allowedInviteCodes: z.array(z.string().max(32)).max(100).default([]),
  }),
  z.object({
    type: z.literal('links'),
    mode: z.enum(['blockAll', 'whitelist', 'blacklist']).default('blacklist'),
    domains: z.array(z.string().min(1).max(253)).max(500).default([]),
  }),
  z.object({
    type: z.literal('badWords'),
    words: z.array(z.string().min(1).max(100)).min(1).max(1000),
    matchMode: z.enum(['contains', 'word']).default('word'),
    normalize: z.boolean().default(true),
  }),
  z.object({ type: z.literal('slurs'), normalize: z.boolean().default(true) }),
  z.object({ type: z.literal('attachmentSpam'), ...window }),
  z.object({ type: z.literal('emojiSpam'), maxEmojis: z.number().int().min(1).max(200) }),
  z.object({
    type: z.literal('caps'),
    minLength: z.number().int().min(1).max(2000).default(10),
    maxPercent: z.number().int().min(10).max(100).default(70),
  }),
  z.object({ type: z.literal('zalgo'), maxCombiningRatio: z.number().min(0.01).max(1).default(0.3) }),
  z.object({ type: z.literal('newlines'), maxLines: z.number().int().min(1).max(200) }),
  z.object({
    type: z.literal('regex'),
    patterns: z.array(z.string().min(1).max(300)).min(1).max(20),
    flags: z
      .string()
      .regex(/^[imsu]*$/)
      .default('i'),
  }),
]);
export type AutomodConditions = z.infer<typeof automodConditionsSchema>;

export const automodRuleInputSchema = z.object({
  name: z.string().min(1).max(64),
  enabled: z.boolean().default(true),
  conditions: automodConditionsSchema,
  actions: z.array(automodActionSchema).min(1).max(5),
  exemptChannelIds: snowflakeList,
  exemptRoleIds: snowflakeList,
  /** Nur in diesen Kanälen anwenden (leer = überall). */
  onlyChannelIds: snowflakeList,
  warnMessage: z.string().max(500).default('{user(mention)}, deine Nachricht wurde entfernt: {rule}.'),
  dmMessage: z.string().max(1000).optional(),
  logToModlog: z.boolean().default(true),
  /** Mindestabstand zwischen zwei Auslösungen gegenüber demselben Benutzer (Rate Limit). */
  cooldownSeconds: z.number().int().min(0).max(3600).default(0),
});
export type AutomodRuleInput = z.infer<typeof automodRuleInputSchema>;

/* ----------------------------------------------------------------------------------------------
 * Reaction Roles
 * -------------------------------------------------------------------------------------------- */
export const reactionRoleModeSchema = z.enum(['normal', 'unique', 'verify', 'reverse', 'binding', 'drop']);
export type ReactionRoleMode = z.infer<typeof reactionRoleModeSchema>;

export const reactionRoleOptionSchema = z.object({
  roleId: snowflake,
  emoji: z.string().max(64).optional(),
  label: z.string().max(80).optional(),
  description: z.string().max(100).optional(),
  style: z.enum(['primary', 'secondary', 'success', 'danger']).default('secondary'),
});

export const reactionRoleInputSchema = z
  .object({
    name: z.string().min(1).max(64),
    channelId: snowflake,
    type: z.enum(['reaction', 'button', 'select']),
    mode: reactionRoleModeSchema.default('normal'),
    message: messageTemplateSchema,
    options: z.array(reactionRoleOptionSchema).min(1).max(25),
    /** Temporäre Rollen: nach X Sekunden wieder entfernen (0 = dauerhaft). */
    tempDurationSeconds: z.number().int().min(0).max(31536000).default(0),
    /** Bei Select-Menüs: maximale Auswahl. */
    maxSelect: z.number().int().min(1).max(25).default(25),
    requiredRoleIds: snowflakeList,
    blacklistedRoleIds: snowflakeList,
  })
  .superRefine((v, ctx) => {
    if (v.type === 'reaction' && v.options.some((o) => !o.emoji)) {
      ctx.addIssue({
        code: 'custom',
        message: t('Reaktionsrollen benötigen für jede Option ein Emoji'),
        path: ['options'],
      });
    }
    if (v.type !== 'reaction' && v.options.some((o) => !o.label && !o.emoji)) {
      ctx.addIssue({
        code: 'custom',
        message: t('Buttons/Menüoptionen benötigen ein Label oder Emoji'),
        path: ['options'],
      });
    }
    const ids = new Set(v.options.map((o) => o.roleId));
    if (ids.size !== v.options.length)
      ctx.addIssue({ code: 'custom', message: t('Jede Rolle darf nur einmal vorkommen'), path: ['options'] });
  });
export type ReactionRoleInput = z.infer<typeof reactionRoleInputSchema>;

/* ----------------------------------------------------------------------------------------------
 * Custom Commands / Tags
 * -------------------------------------------------------------------------------------------- */
export const commandNameSchema = z
  .string()
  .min(1)
  .max(32)
  .regex(/^[\p{Ll}\p{Lo}\p{N}_-]+$/u, 'Nur Kleinbuchstaben, Zahlen, - und _');

export const customCommandInputSchema = z.object({
  name: commandNameSchema,
  kind: z.enum(['command', 'tag']).default('command'),
  description: z.string().max(100).default(''),
  aliases: z.array(commandNameSchema).max(10).default([]),
  /** TagScript-Vorlage. Mehrere Antworten → zufällige Auswahl. */
  responses: z.array(z.string().min(1).max(4000)).min(1).max(20),
  embed: embedSchema.optional(),
  replyEphemeral: z.boolean().default(false),
  deleteTrigger: z.boolean().default(false),
  cooldownSeconds: z.number().int().min(0).max(86400).default(0),
  allowedRoleIds: snowflakeList,
  deniedRoleIds: snowflakeList,
  allowedChannelIds: snowflakeList,
  deniedChannelIds: snowflakeList,
  enabled: z.boolean().default(true),
});
export type CustomCommandInput = z.infer<typeof customCommandInputSchema>;

/* ----------------------------------------------------------------------------------------------
 * Trigger
 * -------------------------------------------------------------------------------------------- */
export const triggerActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('reply'),
    template: z.string().min(1).max(4000),
    embed: embedSchema.optional(),
  }),
  z.object({
    type: z.literal('sendMessage'),
    channelId: snowflake,
    template: z.string().min(1).max(4000),
    embed: embedSchema.optional(),
  }),
  z.object({ type: z.literal('dm'), template: z.string().min(1).max(2000) }),
  z.object({ type: z.literal('react'), emoji: z.string().min(1).max(64) }),
  z.object({ type: z.literal('addRole'), roleId: snowflake }),
  z.object({ type: z.literal('removeRole'), roleId: snowflake }),
  z.object({ type: z.literal('deleteMessage') }),
]);
export type TriggerAction = z.infer<typeof triggerActionSchema>;

export const triggerInputSchema = z
  .object({
    name: z.string().min(1).max(64),
    event: z.enum(['message', 'join', 'leave']),
    matchType: z.enum(['keyword', 'exact', 'startsWith', 'regex', 'any']).default('keyword'),
    pattern: z.string().max(300).default(''),
    caseSensitive: z.boolean().default(false),
    actions: z.array(triggerActionSchema).min(1).max(10),
    priority: z.number().int().min(0).max(100).default(50),
    /** Weitere Trigger nach diesem überspringen. */
    stopProcessing: z.boolean().default(false),
    cooldownSeconds: z.number().int().min(0).max(86400).default(0),
    allowedRoleIds: snowflakeList,
    ignoredRoleIds: snowflakeList,
    allowedChannelIds: snowflakeList,
    ignoredChannelIds: snowflakeList,
    enabled: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.event === 'message' && v.matchType !== 'any' && !v.pattern) {
      ctx.addIssue({ code: 'custom', message: t('Muster erforderlich'), path: ['pattern'] });
    }
    if (v.matchType === 'regex') {
      try {
        new RegExp(v.pattern);
      } catch {
        ctx.addIssue({ code: 'custom', message: t('Ungültiger regulärer Ausdruck'), path: ['pattern'] });
      }
    }
  });
export type TriggerInput = z.infer<typeof triggerInputSchema>;

/* ----------------------------------------------------------------------------------------------
 * Sticky Messages, Feeds, Reminder, geplante Nachrichten, Embed-Vorlagen
 * -------------------------------------------------------------------------------------------- */
export const stickyInputSchema = z.object({
  channelId: snowflake,
  message: messageTemplateSchema,
  enabled: z.boolean().default(true),
  /** Mindestanzahl neuer Nachrichten, bevor neu gepostet wird (Rate-Limit-Schutz). */
  repostAfterMessages: z.number().int().min(1).max(50).default(1),
});
export type StickyInput = z.infer<typeof stickyInputSchema>;

export const FEED_TYPES = ['twitch', 'youtube', 'rss', 'freeGames'] as const;
export const feedInputSchema = z
  .object({
    type: z.enum(FEED_TYPES),
    /** twitch: Login-Name; youtube: Channel-ID (UC…); rss: URL; freeGames: Plattform-Filter. */
    source: z.string().min(1).max(500),
    channelId: snowflake,
    mentionRoleId: snowflake.nullable().default(null),
    message: z.string().max(2000).default(''),
    embed: embedSchema.optional(),
    enabled: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'rss' && !/^https?:\/\/\S+$/.test(v.source))
      ctx.addIssue({ code: 'custom', message: t('Gültige RSS-URL erforderlich'), path: ['source'] });
    if (v.type === 'youtube' && !/^UC[\w-]{22}$/.test(v.source))
      ctx.addIssue({ code: 'custom', message: t('YouTube-Channel-ID (UC…) erforderlich'), path: ['source'] });
    if (v.type === 'twitch' && !/^\w{3,25}$/.test(v.source))
      ctx.addIssue({ code: 'custom', message: t('Twitch-Login erforderlich'), path: ['source'] });
    if (v.type === 'freeGames' && !['all', 'steam', 'epic-games-store', 'gog', 'pc'].includes(v.source)) {
      ctx.addIssue({
        code: 'custom',
        message: t('Plattform: all, pc, steam, epic-games-store oder gog'),
        path: ['source'],
      });
    }
  });
export type FeedInput = z.infer<typeof feedInputSchema>;

export const scheduledMessageInputSchema = z
  .object({
    name: z.string().min(1).max(64),
    channelId: snowflake,
    message: messageTemplateSchema,
    /** Entweder cron (wiederkehrend) oder runAt (einmalig). */
    cron: z.string().max(100).nullable().default(null),
    runAt: z.coerce.date().nullable().default(null),
    timezone: timezone.default('Europe/Berlin'),
    mentionRoleId: snowflake.nullable().default(null),
    enabled: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.cron) !== Boolean(v.runAt), 'Entweder Cron-Ausdruck oder Zeitpunkt angeben');
export type ScheduledMessageInput = z.infer<typeof scheduledMessageInputSchema>;

export const reminderInputSchema = z.object({
  content: z.string().min(1).max(1500),
  remindAt: z.coerce.date(),
  channelId: snowflake.nullable().default(null),
  /** Wiederholung in Sekunden (0 = einmalig, min. 1 h). */
  repeatSeconds: z
    .number()
    .int()
    .refine((n) => n === 0 || n >= 3600, 'Mindestens 1 Stunde')
    .default(0),
  mentionRoleId: snowflake.nullable().default(null),
});
export type ReminderInput = z.infer<typeof reminderInputSchema>;

export const embedTemplateInputSchema = z.object({
  name: z.string().min(1).max(64),
  message: messageTemplateSchema,
});
