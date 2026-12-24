import type { PlanTier } from './entitlements.js';
import type { ModuleKey } from './schemas/modules.js';

/** DTOs zwischen API und Dashboard. */
export interface MeDTO {
  id: string;
  username: string;
  globalName: string | null;
  avatarUrl: string;
  isPlatformAdmin: boolean;
  csrfToken: string;
  /** Globale Ankündigung der Plattform-Administration (z. B. geplante Wartung). */
  announcement: string | null;
}

export interface GuildSummaryDTO {
  id: string;
  name: string;
  iconUrl: string | null;
  botPresent: boolean;
  canManage: boolean;
  memberCount: number | null;
  tier: PlanTier;
  enabledModules: ModuleKey[];
  configuredModules: number;
}

export interface GuildChannelDTO {
  id: string;
  name: string;
  type: number;
  parentId: string | null;
  position: number;
}

export interface GuildRoleDTO {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
  /** Rolle liegt unter der höchsten Bot-Rolle und kann vergeben werden. */
  assignable: boolean;
}

/** Mitglied für Auswahl und Vorschau von Erwähnungen. */
export interface GuildMemberDTO {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

export interface GuildMetaDTO {
  guild: GuildSummaryDTO;
  channels: GuildChannelDTO[];
  roles: GuildRoleDTO[];
  emojis: { id: string; name: string; animated: boolean }[];
  entitlements: { tier: PlanTier; limits: Record<string, number>; features: Record<string, boolean> };
  /** Für diesen Server aktive Feature-Flags (schrittweise Freischaltung neuer Funktionen). */
  flags: string[];
}

export interface CaseDTO {
  id: string;
  caseNumber: number;
  type: string;
  userId: string;
  userTag: string | null;
  moderatorId: string;
  reason: string | null;
  durationSeconds: number | null;
  expiresAt: string | null;
  active: boolean;
  automod: boolean;
  createdAt: string;
}

/** Auswertung der Server-Statistiken: nur Summen, keine Personen und keine Nachrichteninhalte. */
export interface InsightsDTO {
  /** Tatsächlicher Zeitraum in Tagen, begrenzt durch den Tarif. */
  days: number;
  maxDays: number;
  timezone: string;
  daily: {
    day: string;
    messages: number;
    voiceMinutes: number;
    joins: number;
    leaves: number;
    /** null = an diesem Tag nicht erfasst */
    memberCount: number | null;
  }[];
  /** Leere `channelId` = alle inzwischen gelöschten Kanäle zusammen. */
  channels: { channelId: string; messages: number; voiceMinutes: number }[];
  /** Nachrichten je Wochentag (0 = Montag) und Stunde in der Zeitzone des Servers. */
  hours: number[][];
}
export const INSIGHT_DAYS = [7, 30, 90, 365] as const;

export interface OverviewDTO {
  memberCount: number;
  botOnline: boolean;
  tier: PlanTier;
  daily: {
    day: string;
    messages: number;
    joins: number;
    leaves: number;
    modActions: number;
    automodHits: number;
    commands: number;
  }[];
  totals: {
    cases: number;
    activePunishments: number;
    automodRules: number;
    customCommands: number;
    reactionRoles: number;
  };
  recentCases: CaseDTO[];
  enabledModules: ModuleKey[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiErrorBody {
  error: string;
  message: string;
  code?: string;
  details?: unknown;
}
