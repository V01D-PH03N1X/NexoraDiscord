import { saveModuleConfig } from '@nexora/database';
import {
  CARL_LEVEL_CURVE,
  emojiKey,
  guessReactionRoles,
  levelFromXp,
  parseLevelLines,
  parseReactionRoleOverview,
  t,
  totalXpForLevel,
  type CarlLeaderboardEntry,
  type CarlOverviewEntry,
  type CarlReactionMessage,
  type CarlReactionResult,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import {
  assertGuildChannelOrThread,
  assertGuildChannels,
  getGuildChannels,
  getGuildRoles,
} from '../../lib/discord-data.js';
import { badRequest, notFound, parse } from '../../lib/errors.js';
import { getSettings, publishConfigChange } from '../../lib/guild-cache.js';

const snow = z.string().regex(/^\d{17,20}$/);
const MAX_XP = 100_000_000;
/** Jede Namenssuche ist eine Discord-Anfrage. */
const MAX_NAMES = 10;

type DiscordMessage = Awaited<ReturnType<FastifyInstance['deps']['discord']['getMessage']>>;

/** Obergrenze für Discord-Anfragen, wenn Nachrichten ohne Kanalangabe gesucht werden. */
const MAX_LOOKUPS = 200;
/** Diese Routen lösen viele Discord-Anfragen aus. */
const heavy = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

const messageText = (m: DiscordMessage) =>
  [
    m.content,
    ...m.embeds.flatMap((e) => [
      e.title,
      e.description,
      ...(e.fields ?? []).map((f) => `${f.name}\n${f.value}`),
    ]),
  ]
    .filter(Boolean)
    .join('\n');

/** Umzug von Carl-bot: liest nur Daten des eigenen Servers über Discord, nie von Carl-bot selbst. */
export async function guildImportRoutes(app: FastifyInstance) {
  const { prisma, discord, env } = app.deps;

  /** Lädt eine Nachricht; null, wenn sie dort nicht existiert oder der Kanal nicht lesbar ist. */
  async function tryMessage(channelId: string, messageId: string): Promise<DiscordMessage | null> {
    try {
      return await discord.getMessage(channelId, messageId);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 404 || status === 403) return null;
      throw err;
    }
  }

  async function messageFromLink(guildId: string, link: string) {
    const m =
      /^https:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/(\d{17,20})\/(\d{17,20})\/(\d{17,20})\/?$/.exec(
        link.trim(),
      );
    if (!m) throw badRequest(t('Das ist kein gültiger Discord-Nachrichtenlink'));
    if (m[1] !== guildId) throw badRequest(t('Der Link gehört zu einem anderen Server'));
    await assertGuildChannelOrThread(app, guildId, m[2]!);
    const message = await discord.getMessage(m[2]!, m[3]!).catch((err: { status?: number }) => {
      if (err.status === 403)
        throw badRequest(
          t(
            'Der Bot kann diesen Kanal nicht lesen. Gib ihm dort „Kanal ansehen“ und „Nachrichtenverlauf anzeigen“.',
          ),
        );
      if (err.status === 404) return null;
      throw err;
    });
    if (!message) throw notFound(t('Nachricht'));
    return { channelId: m[2]!, message };
  }

  /** Die Übersicht nennt nur Nachrichten-IDs, deshalb wird der Kanal gesucht. */
  async function locate(guildId: string, entries: CarlOverviewEntry[], linkedChannelId: string) {
    const channels = (await getGuildChannels(app, guildId))
      .filter((c) => c.type === 0 || c.type === 5)
      .map((c) => c.id);
    // Die Übersicht kann in einem Thread stehen, der in der Kanalliste fehlt
    if (!channels.includes(linkedChannelId)) channels.unshift(linkedChannelId);
    const found = new Map<string, { channelId: string; message: DiscordMessage }>();
    const tried = new Set<string>();
    let lookups = 0;
    const attempt = async (pairs: [channelId: string, messageId: string][]) => {
      const todo = pairs
        .filter(([c, id]) => channels.includes(c) && !found.has(id) && !tried.has(`${c}:${id}`))
        .slice(0, MAX_LOOKUPS - lookups);
      lookups += todo.length;
      await Promise.all(
        todo.map(async ([channelId, id]) => {
          tried.add(`${channelId}:${id}`);
          const message = await tryMessage(channelId, id);
          if (message) found.set(id, { channelId, message });
        }),
      );
    };
    await attempt(entries.flatMap((e) => (e.channelId ? [[e.channelId, e.messageId]] : [])));
    for (const { messageId } of entries) {
      for (let i = 0; i < channels.length && !found.has(messageId) && lookups < MAX_LOOKUPS; i += 10)
        await attempt(channels.slice(i, i + 10).map((c) => [c, messageId]));
      // Meist liegen alle Nachrichten im selben Kanal
      const hit = found.get(messageId);
      if (hit) await attempt(entries.map((e) => [hit.channelId, e.messageId]));
    }
    return found;
  }

  /**
   * Reaktions-Nachrichten finden: per Link auf die Nachricht selbst, per Link auf die Ausgabe von
   * `/reactionrole show` oder unter den letzten 100 Nachrichten eines Kanals.
   */
  app.post('/import/reaction-messages', heavy, async (req): Promise<CarlReactionResult> => {
    const { guildId } = req.params as { guildId: string };
    const body = parse(
      z.union([z.object({ link: z.string().max(200) }), z.object({ channelId: snow })]),
      req.body,
    );
    let hits: { channelId: string; message: DiscordMessage; overview?: CarlOverviewEntry }[];
    let missing: string[] = [];
    if ('link' in body) {
      const hit = await messageFromLink(guildId, body.link);
      const overview = hit.message.author.bot ? parseReactionRoleOverview(messageText(hit.message)) : [];
      if (overview.length) {
        const found = await locate(guildId, overview, hit.channelId);
        hits = overview.flatMap((o) => {
          const f = found.get(o.messageId);
          return f ? [{ ...f, overview: o }] : [];
        });
        missing = overview.filter((o) => !found.has(o.messageId)).map((o) => o.messageId);
      } else {
        if (!hit.message.reactions?.length) throw badRequest(t('Diese Nachricht hat keine Reaktionen'));
        hits = [hit];
      }
    } else {
      const { channelId } = body;
      await assertGuildChannels(app, guildId, [channelId]);
      const all = await discord.getMessages(channelId).catch(() => {
        throw badRequest(
          t(
            'Der Bot kann diesen Kanal nicht lesen. Gib ihm dort „Kanal ansehen“ und „Nachrichtenverlauf anzeigen“.',
          ),
        );
      });
      // Carl-bot kann als eigener Bot mit anderer ID laufen, daher zählt jeder fremde Bot
      hits = all
        .filter((x) => x.author.bot && x.author.id !== env.DISCORD_CLIENT_ID && x.reactions?.length)
        .map((message) => ({ channelId, message }));
    }
    if (hits.length === 0) return { messages: [], missing };
    const [roles, linked] = await Promise.all([
      getGuildRoles(app, guildId),
      prisma.reactionRole.findMany({
        where: { guildId, messageId: { in: hits.map((h) => h.message.id) } },
        select: { messageId: true },
      }),
    ]);
    const messages = hits.map(({ channelId, message, overview }): CarlReactionMessage => {
      const reactions = (message.reactions ?? []).map((r) => ({
        emoji: r.emoji.id ? `<${r.emoji.animated ? 'a' : ''}:${r.emoji.name}:${r.emoji.id}>` : r.emoji.name!,
        count: r.count,
      }));
      // Emojis aus der Übersicht, deren Reaktion auf der Nachricht fehlt
      for (const o of overview?.options ?? [])
        if (!reactions.some((r) => emojiKey(r.emoji) === emojiKey(o.emoji)))
          reactions.push({ emoji: o.emoji, count: 0 });
      const text = messageText(message);
      const guess = overview
        ? {}
        : guessReactionRoles(
            text,
            reactions.map((r) => r.emoji),
            roles,
          );
      const roleFor = (emoji: string) => {
        if (!overview) return guess[emoji] ?? null;
        const id = overview.options.find((o) => emojiKey(o.emoji) === emojiKey(emoji))?.roleId;
        return id && roles.some((r) => r.id === id) ? id : null;
      };
      const fromBot = Boolean(message.author.bot);
      return {
        channelId,
        messageId: message.id,
        text: fromBot ? text.slice(0, 1000) : null,
        fromBot,
        reactions: reactions.map((r) => ({ ...r, suggestedRoleId: roleFor(r.emoji) })),
        fromOverview: Boolean(overview),
        linked: linked.some((l) => l.messageId === message.id),
      };
    });
    return { messages, missing };
  });

  /** Liest eine Seite von `/level leaderboard`; gibt nur erkannte Werte zurück, nie den Nachrichtentext. */
  app.post('/import/leaderboard', heavy, async (req): Promise<CarlLeaderboardEntry[]> => {
    const { guildId } = req.params as { guildId: string };
    const { link } = parse(z.object({ link: z.string().max(200) }), req.body);
    const { message } = await messageFromLink(guildId, link);
    const entries = message.author.bot
      ? parseLevelLines(messageText(message)).flatMap(({ userId, xp, level }) =>
          userId && (xp !== undefined || level !== undefined) ? [{ userId, xp, level }] : [],
        )
      : [];
    if (entries.length === 0) throw badRequest(t('In dieser Nachricht steht keine Rangliste'));
    return entries;
  });

  /** Benutzernamen in IDs auflösen – nur exakte, eindeutige Treffer. */
  app.post('/import/resolve-members', async (req): Promise<Record<string, string | null>> => {
    const { guildId } = req.params as { guildId: string };
    const { names } = parse(
      z.object({ names: z.array(z.string().min(1).max(100)).max(MAX_NAMES) }),
      req.body,
    );
    const out: Record<string, string | null> = {};
    for (const name of new Set(names)) {
      const found = await discord.searchMembers(guildId, name);
      const same = (v?: string | null) => v?.toLowerCase() === name.toLowerCase();
      // Benutzernamen sind eindeutig und gehen vor; Anzeigenamen können mehrfach vorkommen
      const byUsername = found.filter((m) => same(m.user.username));
      const hits = byUsername.length
        ? byUsername
        : found.filter((m) => same(m.nick) || same(m.user.global_name));
      out[name] = hits.length === 1 ? hits[0]!.user.id : null;
    }
    return out;
  });

  app.post('/import/levels', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const actorId = req.session!.userId;
    const body = parse(
      z.object({
        entries: z
          .array(
            z
              .object({
                userId: snow,
                xp: z.number().int().min(0).max(MAX_XP).optional(),
                level: z.number().int().min(0).max(1000).optional(),
              })
              .refine((e) => (e.xp === undefined) !== (e.level === undefined), 'XP oder Level angeben'),
          )
          .min(1)
          .max(1000),
        /** Kurve übernehmen, damit alle dasselbe Level behalten. */
        adoptCurve: z.boolean(),
        /** true = vorhandene Werte ersetzen, false = der höhere Wert gewinnt. */
        overwrite: z.boolean().default(false),
      }),
      req.body,
    );
    if (new Set(body.entries.map((e) => e.userId)).size !== body.entries.length)
      throw badRequest(t('Ein Mitglied kommt mehrfach vor'));

    const levels = (await getSettings(app, guildId)).configs.levels;
    const curve = body.adoptCurve ? CARL_LEVEL_CURVE : levels.curve;

    // Alle Zeilen neu berechnen: Mit neuer Kurve gäbe es sonst falsche Level-Up-Meldungen
    const rows = await prisma.levelMember.findMany({
      where: { guildId, ...(body.adoptCurve ? {} : { userId: { in: body.entries.map((e) => e.userId) } }) },
      select: { userId: true, xp: true, level: true },
    });
    const known = new Map(rows.map((r) => [r.userId, r]));
    const imported = new Set<string>();
    const create: { guildId: string; userId: string; xp: number; level: number }[] = [];
    const update: { userId: string; xp: number; level: number }[] = [];
    for (const e of body.entries) {
      const xp = Math.min(MAX_XP, e.xp ?? totalXpForLevel(e.level!, curve));
      const old = known.get(e.userId);
      if (old && !body.overwrite && old.xp >= xp) continue;
      imported.add(e.userId);
      const level = levelFromXp(xp, curve).level;
      if (old) update.push({ userId: e.userId, xp, level });
      else create.push({ guildId, userId: e.userId, xp, level });
    }
    const relevel = new Map<number, string[]>();
    for (const r of rows) {
      if (imported.has(r.userId)) continue;
      const level = levelFromXp(r.xp, curve).level;
      if (level !== r.level) relevel.set(level, [...(relevel.get(level) ?? []), r.userId]);
    }
    await prisma.$transaction([
      // Zwischenzeitlich entstandene Zeilen (Bot vergibt parallel XP) nicht überschreiben
      prisma.levelMember.createMany({ data: create, skipDuplicates: true }),
      ...update.map(({ userId, ...data }) =>
        prisma.levelMember.update({ where: { guildId_userId: { guildId, userId } }, data }),
      ),
      ...[...relevel].map(([level, ids]) =>
        prisma.levelMember.updateMany({ where: { guildId, userId: { in: ids } }, data: { level } }),
      ),
    ]);
    // Erst nach den Leveln speichern: Scheitert ein Schritt, gibt es keine falschen Level-Up-Meldungen
    if (body.adoptCurve) {
      await saveModuleConfig(prisma, guildId, 'levels', { ...levels, curve }, actorId);
      await publishConfigChange(app, guildId, 'levels', actorId);
    }
    const result = { imported: imported.size, kept: body.entries.length - imported.size };
    await audit(app, { guildId, actorId, action: 'levels.import', metadata: result });
    return result;
  });
}
