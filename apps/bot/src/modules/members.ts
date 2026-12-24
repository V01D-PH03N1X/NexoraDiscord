import type { DelayedAutoroleJob, MessageTemplate } from '@nexora/shared';
import {
  PermissionFlagsBits,
  type AttachmentBuilder,
  type GuildBan,
  type GuildMember,
  type PartialGuildMember,
} from 'discord.js';
import { cardName, createCard } from '../lib/cards.js';
import type { BotContext } from '../lib/context.js';
import { buildMessage } from '../lib/send.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';
import { cardText, renderTagScript, t } from '@nexora/shared';

function ordinalPosition(member: GuildMember): number {
  return member.guild.memberCount;
}

/** Welcome-Nachrichten (Kanal und DM). */
export async function sendWelcome(ctx: BotContext, rt: GuildRuntime, member: GuildMember): Promise<void> {
  if (!rt.settings.enabled.welcome) return;
  const cfg = rt.settings.configs.welcome;
  const vars = { position: ordinalPosition(member), membercount: member.guild.memberCount };
  const opts = { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor };
  let card: AttachmentBuilder | null = null;
  for (const w of cfg.messages) {
    if (!w.enabled) continue;
    const ch = member.guild.channels.cache.get(w.channelId);
    if (!ch?.isTextBased()) continue;
    const tagCtx = buildTagContext({ guild: member.guild, user: member.user, member, channel: ch, vars });
    const msg = buildMessage(w.message, tagCtx, opts);
    const me = member.guild.members.me;
    // Einmal gezeichnet, auch wenn mehrere Begrüßungen die Karte verwenden
    if (w.card && me && ch.permissionsFor(me).has(PermissionFlagsBits.AttachFiles))
      card ??= await createCard(
        ctx,
        rt,
        'welcome',
        {
          name: cardName(member.user, member),
          headline: cardText(renderTagScript(t(cfg.card.headline), tagCtx).output),
          subline: cardText(renderTagScript(t(cfg.card.subline), tagCtx).output),
        },
        member.user,
        member,
      );
    const files = w.card && card ? [card] : [];
    if (msg || files.length)
      await ch.send({ ...msg, files }).catch((err) => ctx.logger.debug({ err }, 'Welcome fehlgeschlagen'));
  }
  if (cfg.dm.enabled && cfg.dm.message && !member.user.bot) {
    const msg = buildMessage(
      cfg.dm.message,
      buildTagContext({ guild: member.guild, user: member.user, member, vars }),
      opts,
    );
    if (msg) await member.send(msg).catch(() => undefined);
  }
}

export async function sendFarewell(
  ctx: BotContext,
  rt: GuildRuntime,
  member: GuildMember | PartialGuildMember,
): Promise<void> {
  if (!rt.settings.enabled.welcome) return;
  const cfg = rt.settings.configs.welcome.farewell;
  if (!cfg.enabled || !cfg.channelId || !cfg.message) return;
  // Bei einem Bann übernimmt die Bann-Ankündigung, falls aktiviert.
  if (rt.settings.configs.welcome.banAnnouncement.enabled) {
    const banned = await member.guild.bans.fetch(member.id).catch(() => null);
    if (banned) return;
  }
  const ch = member.guild.channels.cache.get(cfg.channelId);
  if (!ch?.isTextBased() || !member.user) return;
  const msg = buildMessage(
    cfg.message,
    buildTagContext({
      guild: member.guild,
      user: member.user,
      member: member.partial ? null : member,
      channel: ch,
    }),
    { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor, allowUserPings: false },
  );
  if (msg) await ch.send(msg).catch(() => undefined);
}

export async function sendBanAnnouncement(ctx: BotContext, rt: GuildRuntime, ban: GuildBan): Promise<void> {
  if (!rt.settings.enabled.welcome) return;
  const cfg = rt.settings.configs.welcome.banAnnouncement;
  if (!cfg.enabled || !cfg.channelId) return;
  const ch = ban.guild.channels.cache.get(cfg.channelId);
  if (!ch?.isTextBased()) return;
  const template: MessageTemplate = cfg.message ?? { content: t('🔨 **{user}** wurde gebannt.') };
  const msg = buildMessage(
    template,
    buildTagContext({ guild: ban.guild, user: ban.user, channel: ch, vars: { reason: ban.reason ?? '' } }),
    { ent: rt.entitlements, allowUserPings: false },
  );
  if (msg) await ch.send(msg).catch(() => undefined);
}

/** Autorollen (sofort oder verzögert über die Queue) und Wiederherstellung von Sticky Roles. */
export async function applyJoinRoles(ctx: BotContext, rt: GuildRuntime, member: GuildMember): Promise<void> {
  if (!rt.settings.enabled.autoroles) return;
  const cfg = rt.settings.configs.autoroles;
  if (cfg.excludedUserIds.includes(member.id)) return;
  const me = member.guild.members.me;
  const assignable = (id: string) => {
    const r = member.guild.roles.cache.get(id);
    return Boolean(r && me && !r.managed && r.comparePositionTo(me.roles.highest) < 0);
  };

  const immediate: string[] = [];
  if (member.user.bot) {
    immediate.push(...cfg.botRoleIds.filter(assignable));
  } else {
    for (const r of cfg.roles) {
      if (!assignable(r.roleId)) continue;
      if (r.delaySeconds > 0) {
        const job: DelayedAutoroleJob = { guildId: member.guild.id, userId: member.id, roleId: r.roleId };
        await ctx.queues.autoroles.add('autorole', job, {
          delay: r.delaySeconds * 1000,
          attempts: 3,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: true,
          removeOnFail: 100,
        });
      } else immediate.push(r.roleId);
    }
  }
  if (cfg.skipBots && member.user.bot && cfg.botRoleIds.length === 0) immediate.length = 0;

  if (cfg.sticky.enabled && !member.user.bot) {
    const snap = await ctx.prisma.stickyRoleSnapshot.findUnique({
      where: { guildId_userId: { guildId: member.guild.id, userId: member.id } },
    });
    if (snap) immediate.push(...snap.roleIds.filter(assignable));
  }
  const unique = [...new Set(immediate)].filter((id) => !member.roles.cache.has(id));
  if (unique.length)
    await member.roles
      .add(unique, t('Autorollen / Sticky Roles'))
      .catch((err) => ctx.logger.debug({ err }, 'Autorollen fehlgeschlagen'));
}

/** Speichert Rollen beim Verlassen für Sticky Roles. */
export async function snapshotRoles(
  ctx: BotContext,
  rt: GuildRuntime,
  member: GuildMember | PartialGuildMember,
): Promise<void> {
  if (!rt.settings.enabled.autoroles) return;
  const cfg = rt.settings.configs.autoroles.sticky;
  if (!cfg.enabled || member.partial || member.user.bot) return;
  const roleIds = member.roles.cache
    .filter((r) => r.id !== member.guild.id && !r.managed)
    .filter(
      (r) => (cfg.roleIds.length === 0 || cfg.roleIds.includes(r.id)) && !cfg.excludedRoleIds.includes(r.id),
    )
    .map((r) => r.id);
  if (roleIds.length === 0) return;
  await ctx.prisma.stickyRoleSnapshot.upsert({
    where: { guildId_userId: { guildId: member.guild.id, userId: member.id } },
    create: { guildId: member.guild.id, userId: member.id, roleIds },
    update: { roleIds },
  });
}
