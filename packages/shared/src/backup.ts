/** Aufbau eines Server-Backups. Enthält bewusst weder Nachrichten noch Mitglieder. */
export interface BackupRole {
  id: string;
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: string;
  position: number;
}

export interface BackupOverwrite {
  roleId: string;
  allow: string;
  deny: string;
}

export interface BackupChannel {
  id: string;
  name: string;
  /** Discord-Kanaltyp */
  type: number;
  parentId: string | null;
  position: number;
  topic?: string | null;
  nsfw?: boolean;
  slowmode?: number;
  bitrate?: number;
  userLimit?: number;
  tags?: { name: string; moderated: boolean }[];
  overwrites: BackupOverwrite[];
}

/** Sammlungen, die ein Backup neben den Modulkonfigurationen sichert. */
export const BACKUP_COLLECTIONS = [
  'automodRule',
  'customCommand',
  'trigger',
  'reactionRole',
  'stickyMessage',
  'scheduledMessage',
  'feed',
] as const;
export type BackupCollection = (typeof BACKUP_COLLECTIONS)[number];

export interface BackupData {
  version: 1;
  roles: BackupRole[];
  channels: BackupChannel[];
  settings: {
    enabled: Record<string, boolean>;
    configs: Record<string, unknown>;
    collections: Partial<Record<BackupCollection, Record<string, unknown>[]>>;
  };
}

export interface BackupPreview {
  roles: string[];
  channels: string[];
  /** Rollen, die ohne ihre Verwaltungsrechte zurückkommen. */
  reducedRoles: string[];
}

export interface BackupRestoreState {
  state: 'running' | 'done' | 'failed';
  done: number;
  total: number;
  startedAt: string;
  finishedAt?: string;
  roles: number;
  channels: number;
  /** Hinweise in verständlicher Sprache, z. B. welche Kanäle fehlen. */
  notes: string[];
}

export type IdMap = Record<string, string>;

/** Ersetzt alte durch neue Discord-IDs, auch innerhalb von Texten wie `<#123>`. */
export function remapIds<T>(value: T, map: IdMap): T {
  if (Object.keys(map).length === 0) return value;
  return JSON.parse(JSON.stringify(value).replace(/\d{17,20}/g, (id) => map[id] ?? id)) as T;
}
