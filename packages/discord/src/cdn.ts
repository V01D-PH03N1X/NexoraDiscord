const CDN = 'https://cdn.discordapp.com';

export function userAvatarUrl(userId: string, avatar: string | null | undefined, size = 128): string {
  if (!avatar) {
    const index = Number((BigInt(userId) >> 22n) % 6n);
    return `${CDN}/embed/avatars/${index}.png`;
  }
  const ext = avatar.startsWith('a_') ? 'gif' : 'png';
  return `${CDN}/avatars/${userId}/${avatar}.${ext}?size=${size}`;
}

export function guildIconUrl(guildId: string, icon: string | null | undefined, size = 128): string | null {
  if (!icon) return null;
  const ext = icon.startsWith('a_') ? 'gif' : 'png';
  return `${CDN}/icons/${guildId}/${icon}.${ext}?size=${size}`;
}

/** Zeitpunkt der Erstellung einer Snowflake. */
export function snowflakeDate(id: string): Date {
  return new Date(Number((BigInt(id) >> 22n) + 1420070400000n));
}
