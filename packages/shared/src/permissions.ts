/** Relevante Discord-Permission-Bits (siehe Discord API: Permissions). */
export const Perm = {
  KICK_MEMBERS: 1n << 1n,
  BAN_MEMBERS: 1n << 2n,
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_AUDIT_LOG: 1n << 7n,
  SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n,
  MOVE_MEMBERS: 1n << 24n,
  MANAGE_NICKNAMES: 1n << 27n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  MODERATE_MEMBERS: 1n << 40n,
} as const;

/** Prüft, ob ein Benutzer einen Server über das Dashboard verwalten darf. */
export function canManageGuild(permissions: string | bigint, isOwner = false): boolean {
  if (isOwner) return true;
  const p = typeof permissions === 'bigint' ? permissions : BigInt(permissions);
  return (p & Perm.ADMINISTRATOR) === Perm.ADMINISTRATOR || (p & Perm.MANAGE_GUILD) === Perm.MANAGE_GUILD;
}

/** Berechtigungen, die der Bot beim Einladen anfordert. */
export const BOT_INVITE_PERMISSIONS =
  Perm.KICK_MEMBERS |
  Perm.BAN_MEMBERS |
  Perm.MANAGE_CHANNELS |
  Perm.MANAGE_GUILD |
  Perm.ADD_REACTIONS |
  Perm.VIEW_AUDIT_LOG |
  (1n << 10n) /* VIEW_CHANNEL */ |
  Perm.SEND_MESSAGES |
  Perm.MANAGE_MESSAGES |
  Perm.EMBED_LINKS |
  (1n << 15n) /* ATTACH_FILES */ |
  Perm.READ_MESSAGE_HISTORY |
  Perm.MOVE_MEMBERS |
  Perm.MANAGE_NICKNAMES |
  Perm.MANAGE_ROLES |
  Perm.MANAGE_WEBHOOKS |
  Perm.MODERATE_MEMBERS |
  (1n << 20n) /* CONNECT */ |
  (1n << 35n); /* CREATE_PUBLIC_THREADS */
