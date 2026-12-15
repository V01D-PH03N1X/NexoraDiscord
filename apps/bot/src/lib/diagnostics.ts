import { BOT_INVITE_PERMISSIONS } from '@nexora/shared';
import { PermissionsBitField } from 'discord.js';

/** Bits in `application.flags` (Discord API: Application Flags). */
const APP_FLAGS = {
  GATEWAY_GUILD_MEMBERS: 1 << 14,
  GATEWAY_GUILD_MEMBERS_LIMITED: 1 << 15,
  GATEWAY_MESSAGE_CONTENT: 1 << 18,
  GATEWAY_MESSAGE_CONTENT_LIMITED: 1 << 19,
} as const;

/** Sind die privilegierten Intents „Server Members“ und „Message Content“ im Developer Portal aktiv? */
export function privilegedIntents(appFlags: number): { members: boolean; messageContent: boolean } {
  return {
    members: (appFlags & (APP_FLAGS.GATEWAY_GUILD_MEMBERS | APP_FLAGS.GATEWAY_GUILD_MEMBERS_LIMITED)) !== 0,
    messageContent:
      (appFlags & (APP_FLAGS.GATEWAY_MESSAGE_CONTENT | APP_FLAGS.GATEWAY_MESSAGE_CONTENT_LIMITED)) !== 0,
  };
}

/** Server-weite Rechte des Bots aus seinen Rollen (inkl. @everyone, dessen ID der Server-ID entspricht). */
export function memberPermissions(
  guildId: string,
  ownerId: string,
  botId: string,
  memberRoleIds: string[],
  roles: { id: string; permissions: string }[],
): bigint {
  if (ownerId === botId) return PermissionsBitField.All;
  let p = 0n;
  for (const r of roles) if (r.id === guildId || memberRoleIds.includes(r.id)) p |= BigInt(r.permissions);
  if (p & PermissionsBitField.Flags.Administrator) return PermissionsBitField.All;
  return p;
}

/** Fehlende Rechte gegenüber den Rechten aus dem Einladungslink (lesbare Namen). */
export function missingPermissions(have: bigint): string[] {
  const missing = BOT_INVITE_PERMISSIONS & ~have;
  return new PermissionsBitField(missing).toArray();
}

/** Höchste Rollenposition des Bots – Rollen darüber kann er nicht vergeben. */
export function highestRolePosition(
  memberRoleIds: string[],
  roles: { id: string; position: number }[],
): number {
  return roles.filter((r) => memberRoleIds.includes(r.id)).reduce((max, r) => Math.max(max, r.position), 0);
}
