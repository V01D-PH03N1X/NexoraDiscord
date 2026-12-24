import { guildIconUrl } from '@nexora/discord';
import { t, MODULES, canManageGuild, type GuildSummaryDTO } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError, parse } from '../lib/errors.js';
import { requireSession } from '../lib/session.js';
import { assertGuildAccess, getUserGuilds, hasManagerRole } from '../lib/users.js';
import { guildInsightRoutes } from './guild/insights.js';
import { guildModuleRoutes } from './guild/modules.js';
import { guildModerationRoutes } from './guild/moderation.js';
import { guildOverviewRoutes } from './guild/overview.js';
import { guildResourceRoutes } from './guild/resources.js';
import { guildActivityRoutes } from './guild/activities.js';
import { guildCardRoutes } from './guild/cards.js';
import { guildCommunityRoutes } from './guild/community.js';
import { guildExtraRoutes } from './guild/extras.js';
import { guildImportRoutes } from './guild/import.js';

export async function guildRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /** Server des Benutzers mit Bot-Status, Premium-Stufe und aktiven Modulen. */
  app.get('/', async (req): Promise<GuildSummaryDTO[]> => {
    const s = requireSession(req);
    const { fresh } = parse(z.object({ fresh: z.coerce.boolean().optional() }), req.query);
    const all = await getUserGuilds(app, s.userId, fresh);
    // Zusätzlich Server, auf denen der Benutzer eine Manager-Rolle besitzt (nur wenn der Bot dort ist und Rollen gesetzt sind)
    const others = all.filter((g) => !canManageGuild(g.permissions, g.owner));
    const withRoles = others.length
      ? await prisma.guildModule.findMany({
          where: { guildId: { in: others.map((g) => g.id) }, module: 'general', guild: { botPresent: true } },
          select: { guildId: true, config: true },
        })
      : [];
    const candidates = new Set(
      withRoles
        .filter((r) => ((r.config as { managerRoleIds?: unknown[] } | null)?.managerRoleIds ?? []).length > 0)
        .map((r) => r.guildId),
    );
    const managerAccess = new Set<string>();
    for (const id of [...candidates].slice(0, 25))
      if (await hasManagerRole(app, id, s.userId)) managerAccess.add(id);
    const guilds = all.filter((g) => canManageGuild(g.permissions, g.owner) || managerAccess.has(g.id));
    const ids = guilds.map((g) => g.id);
    const [known, premiums, modules] = await Promise.all([
      prisma.guild.findMany({ where: { id: { in: ids } } }),
      prisma.guildPremium.findMany({ where: { guildId: { in: ids } } }),
      prisma.guildModule.findMany({
        where: { guildId: { in: ids } },
        select: { guildId: true, module: true, enabled: true },
      }),
    ]);
    const knownMap = new Map(known.map((g) => [g.id, g]));
    const premiumMap = new Map(
      premiums.filter((p) => !p.expiresAt || p.expiresAt > new Date()).map((p) => [p.guildId, p.tier]),
    );
    return guilds
      .map((g) => {
        const db = knownMap.get(g.id);
        const rows = modules.filter((m) => m.guildId === g.id);
        const enabled = MODULES.filter(
          (m) => rows.find((r) => r.module === m.key)?.enabled ?? m.defaultEnabled,
        ).map((m) => m.key);
        return {
          id: g.id,
          name: g.name,
          iconUrl: guildIconUrl(g.id, g.icon),
          botPresent: Boolean(db?.botPresent),
          canManage: true,
          memberCount: db?.memberCount ?? g.approximate_member_count ?? null,
          tier: premiumMap.get(g.id) ?? 'FREE',
          enabledModules: db?.botPresent ? enabled : [],
          configuredModules: rows.length,
        } satisfies GuildSummaryDTO;
      })
      .sort((a, b) => Number(b.botPresent) - Number(a.botPresent) || a.name.localeCompare(b.name));
  });

  /** Alle Routen unter /guilds/:guildId durchlaufen die zentrale Berechtigungsprüfung. */
  await app.register(
    async (scoped) => {
      scoped.addHook('preHandler', async (req) => {
        const s = requireSession(req);
        const { guildId } = req.params as { guildId: string };
        await assertGuildAccess(scoped, s.userId, guildId);
        const guild = await prisma.guild.findUnique({ where: { id: guildId }, select: { botPresent: true } });
        if (!guild?.botPresent) {
          throw new ApiError(
            409,
            'BOT_NOT_IN_GUILD',
            t('Der Bot ist nicht auf diesem Server. Bitte lade ihn zuerst ein.'),
          );
        }
      });
      await scoped.register(guildOverviewRoutes);
      await scoped.register(guildModuleRoutes);
      await scoped.register(guildModerationRoutes);
      await scoped.register(guildResourceRoutes);
      await scoped.register(guildCommunityRoutes);
      await scoped.register(guildActivityRoutes);
      await scoped.register(guildCardRoutes);
      await scoped.register(guildInsightRoutes);
      await scoped.register(guildExtraRoutes);
      await scoped.register(guildImportRoutes);
    },
    { prefix: '/:guildId' },
  );
}
