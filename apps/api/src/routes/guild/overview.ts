import { guildIconUrl } from '@nexora/discord';
import {
  getLimit,
  hasFeature,
  FEATURES,
  cacheKeys,
  type FeatureKey,
  type GuildMetaDTO,
  type OverviewDTO,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { getGuildChannels, getGuildEmojis, getGuildRoles, refreshGuildData } from '../../lib/discord-data.js';
import { getEntitlements, getSettings } from '../../lib/guild-cache.js';
import { toCaseDTO } from './moderation.js';

export async function guildOverviewRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /** Stammdaten für das Dashboard: Kanäle, Rollen, Emojis, Limits. */
  app.get('/meta', async (req): Promise<GuildMetaDTO> => {
    const { guildId } = req.params as { guildId: string };
    if ((req.query as { fresh?: string }).fresh === 'true') await refreshGuildData(app, guildId);
    const [guild, channels, roles, emojis, ent, settings, flags] = await Promise.all([
      prisma.guild.findUniqueOrThrow({ where: { id: guildId } }),
      getGuildChannels(app, guildId),
      getGuildRoles(app, guildId),
      getGuildEmojis(app, guildId),
      getEntitlements(app, guildId),
      getSettings(app, guildId),
      prisma.featureFlag.findMany({ where: { enabled: true } }),
    ]);
    const limits: Record<string, number> = {};
    const features: Record<string, boolean> = {};
    for (const key of Object.keys(FEATURES) as FeatureKey[]) {
      const l = getLimit(ent, key);
      limits[key] = Number.isFinite(l) ? l : -1;
      features[key] = hasFeature(ent, key);
    }
    return {
      guild: {
        id: guild.id,
        name: guild.name,
        iconUrl: guildIconUrl(guild.id, guild.icon),
        botPresent: guild.botPresent,
        canManage: true,
        memberCount: guild.memberCount,
        tier: ent.tier,
        enabledModules: Object.entries(settings.enabled)
          .filter(([, v]) => v)
          .map(([k]) => k) as GuildMetaDTO['guild']['enabledModules'],
        configuredModules: 0,
      },
      channels,
      roles,
      emojis,
      entitlements: { tier: ent.tier, limits, features },
      flags: flags.filter((f) => f.guildIds.length === 0 || f.guildIds.includes(guildId)).map((f) => f.key),
    };
  });

  /** Startseite: Statistiken ausschließlich aus echten Daten. */
  app.get('/overview', async (req): Promise<OverviewDTO> => {
    const { guildId } = req.params as { guildId: string };
    const ent = await getEntitlements(app, guildId);
    const days = Math.min(getLimit(ent, 'stats.retentionDays'), 90);
    const since = new Date(Date.now() - days * 86_400_000);
    const [guild, daily, cases, active, rules, commands, rr, recent, settings, shardRaw] = await Promise.all([
      prisma.guild.findUniqueOrThrow({ where: { id: guildId } }),
      prisma.guildDailyStats.findMany({ where: { guildId, day: { gte: since } }, orderBy: { day: 'asc' } }),
      prisma.modCase.count({ where: { guildId } }),
      prisma.modCase.count({ where: { guildId, active: true, type: { in: ['TEMPBAN', 'TIMEOUT'] } } }),
      prisma.automodRule.count({ where: { guildId, enabled: true } }),
      prisma.customCommand.count({ where: { guildId } }),
      prisma.reactionRole.count({ where: { guildId } }),
      prisma.modCase.findMany({ where: { guildId }, orderBy: { createdAt: 'desc' }, take: 8 }),
      getSettings(app, guildId),
      app.deps.redis.hgetall(cacheKeys.shardStatus),
    ]);
    const shards = Object.values(shardRaw).map((v) => JSON.parse(v) as { status: string; updatedAt: number });
    const botOnline = shards.some((s) => s.status === 'ready' && Date.now() - s.updatedAt < 120_000);
    return {
      memberCount: guild.memberCount,
      botOnline,
      tier: ent.tier,
      daily: daily.map((d) => ({
        day: d.day.toISOString().slice(0, 10),
        messages: d.messages,
        joins: d.joins,
        leaves: d.leaves,
        modActions: d.modActions,
        automodHits: d.automodHits,
        commands: d.commands,
      })),
      totals: {
        cases,
        activePunishments: active,
        automodRules: rules,
        customCommands: commands,
        reactionRoles: rr,
      },
      recentCases: recent.map(toCaseDTO),
      enabledModules: Object.entries(settings.enabled)
        .filter(([, v]) => v)
        .map(([k]) => k) as OverviewDTO['enabledModules'],
    };
  });
}
