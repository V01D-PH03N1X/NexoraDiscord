import { EmbedBuilder, type ColorResolvable } from 'discord.js';

export const COLORS = {
  brand: 0x6366f1,
  success: 0x22c55e,
  danger: 0xef4444,
  warning: 0xf59e0b,
  info: 0x3b82f6,
  muted: 0x64748b,
} as const;

export const okEmbed = (text: string) =>
  new EmbedBuilder().setColor(COLORS.success).setDescription(`✅ ${text}`);
export const errEmbed = (text: string) =>
  new EmbedBuilder().setColor(COLORS.danger).setDescription(`❌ ${text}`);
export const infoEmbed = (text: string, color: ColorResolvable = COLORS.brand) =>
  new EmbedBuilder().setColor(color).setDescription(text);

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
