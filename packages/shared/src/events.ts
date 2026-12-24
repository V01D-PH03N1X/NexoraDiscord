import type { GiveawayInput } from './schemas/modules.js';

/**
 * Redis-Pub/Sub-Kanäle und Nachrichtentypen für die Synchronisation zwischen API, Bot und Worker.
 */
export const CHANNELS = {
  /** Konfiguration eines Servers wurde geändert -> Bot verwirft seinen Cache. */
  configInvalidate: 'nexora:config:invalidate',
  /** Befehl an den Bot (z. B. Reaction-Role-Nachricht posten). Wird vom Shard mit der Guild verarbeitet. */
  botCommand: 'nexora:bot:command',
  /** Live-Events für das Dashboard (WebSocket-Fan-out). */
  dashboardEvent: 'nexora:dashboard:event',
} as const;

export interface ConfigInvalidateMessage {
  guildId: string;
  /** Betroffenes Modul oder '*' für alle. */
  scope: string;
}

export type BotCommandMessage =
  | { type: 'reactionRole.publish'; guildId: string; reactionRoleId: string; requestId: string }
  | { type: 'reactionRole.delete'; guildId: string; channelId: string; messageId: string; requestId: string }
  | { type: 'sticky.refresh'; guildId: string; stickyId: string; requestId: string }
  | { type: 'commands.sync'; guildId: string; requestId: string }
  | { type: 'branding.apply'; guildId: string; requestId: string }
  | { type: 'message.send'; guildId: string; channelId: string; payload: unknown; requestId: string }
  | {
      type: 'suggestion.decide';
      guildId: string;
      suggestionId: string;
      status: 'APPROVED' | 'DENIED' | 'CONSIDERED' | 'IMPLEMENTED';
      reason: string | null;
      moderatorId: string;
      requestId: string;
    }
  | { type: 'embed.send'; guildId: string; channelId: string; message: unknown; requestId: string }
  | { type: 'ticket.panel'; guildId: string; requestId: string }
  | {
      type: 'ticket.close';
      guildId: string;
      ticketId: string;
      moderatorId: string;
      reason: string | null;
      requestId: string;
    }
  | { type: 'statChannels.sync'; guildId: string; requestId: string }
  | { type: 'giveaway.start'; guildId: string; hostId: string; input: GiveawayInput; requestId: string }
  | {
      type: 'giveaway.end' | 'giveaway.reroll' | 'giveaway.cancel';
      guildId: string;
      giveawayId: string;
      requestId: string;
    }
  | { type: 'lfg.close'; guildId: string; lfgId: string; requestId: string }
  | { type: 'qotd.post'; guildId: string; requestId: string }
  | { type: 'backup.create'; guildId: string; actorId: string; name: string; requestId: string }
  | {
      /** `authorize` prüft nur, ob die Person auf dem Server Administrator ist. */
      type: 'backup.preview' | 'backup.authorize';
      guildId: string;
      actorId: string;
      backupId: string;
      requestId: string;
    }
  | {
      type: 'backup.restore';
      guildId: string;
      actorId: string;
      backupId: string;
      /** Auch die Moduleinstellungen auf den Stand des Backups setzen. */
      settings: boolean;
      requestId: string;
    }
  | { type: 'tempVoice.sendInterface'; guildId: string; channelId: string; requestId: string }
  | { type: 'tempVoice.delete'; guildId: string; channelId: string; requestId: string };

export interface BotCommandResult {
  requestId: string;
  ok: boolean;
  error?: string;
  data?: unknown;
}

export const botCommandResultKey = (requestId: string) => `nexora:bot:result:${requestId}`;

export type DashboardEvent =
  | { type: 'case.created'; guildId: string; caseId: number }
  | { type: 'config.updated'; guildId: string; module: string; by: string }
  | { type: 'stats.tick'; guildId: string }
  | { type: 'suggestion.updated'; guildId: string; suggestionId: string }
  | { type: 'giveaway.updated'; guildId: string; giveawayId: string }
  | { type: 'lfg.updated'; guildId: string; lfgId: string }
  | { type: 'backup.updated'; guildId: string; backupId: string }
  | { type: 'ticket.updated'; guildId: string; ticketId: string };

export const QUEUES = {
  punishments: 'punishments',
  reminders: 'reminders',
  scheduled: 'scheduled-messages',
  feeds: 'feeds',
  maintenance: 'maintenance',
  autoPurge: 'auto-purge',
  autoroles: 'delayed-autoroles',
} as const;

export type PunishmentJob =
  | { kind: 'unban'; guildId: string; userId: string; caseId: number }
  | { kind: 'removeRole'; guildId: string; userId: string; roleId: string; reason: string };

export interface ReminderJob {
  reminderId: string;
}
export interface ScheduledMessageJob {
  scheduledId: string;
}
export interface DelayedAutoroleJob {
  guildId: string;
  userId: string;
  roleId: string;
}

/** Redis-Cache-Schlüssel */
export const cacheKeys = {
  guildConfig: (guildId: string) => `nexora:cfg:${guildId}`,
  guildEntitlements: (guildId: string) => `nexora:ent:${guildId}`,
  userGuilds: (userId: string) => `nexora:user-guilds:${userId}`,
  botGuild: (guildId: string) => `nexora:bot-guild:${guildId}`,
  botGuildIndex: 'nexora:bot-guilds',
  shardStatus: 'nexora:shards',
  session: (sid: string) => `nexora:sess:${sid}`,
  automodHistory: (guildId: string, userId: string) => `nexora:am:hist:${guildId}:${userId}`,
  automodViolations: (guildId: string, userId: string) => `nexora:am:viol:${guildId}:${userId}`,
  joinWindow: (guildId: string) => `nexora:am:joins:${guildId}`,
  xpCooldown: (guildId: string, userId: string) => `nexora:xp:cd:${guildId}:${userId}`,
  commandCooldown: (guildId: string, key: string, userId: string) => `nexora:cd:${guildId}:${key}:${userId}`,
  statsCounter: (guildId: string, day: string) => `nexora:stats:${guildId}:${day}`,
  /** Fortschritt und letztes Ergebnis von AutoPurge pro Kanal. */
  autoPurgeState: (channelId: string) => `nexora:autopurge:state:${channelId}`,
  autoPurgeStatus: (channelId: string) => `nexora:autopurge:status:${channelId}`,
  autoPurgeBackoff: (channelId: string) => `nexora:autopurge:backoff:${channelId}`,
  rpsGame: (messageId: string) => `nexora:fun:rps:${messageId}`,
  maintenance: 'nexora:maintenance',
};
