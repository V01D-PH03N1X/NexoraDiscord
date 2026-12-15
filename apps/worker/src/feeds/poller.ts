import type { Feed } from '@nexora/database';
import { renderMessage } from '@nexora/discord';
import type { EmbedData } from '@nexora/shared';
import type { APIEmbed, RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';
import { inGuild, type WorkerContext } from '../context.js';
import { workerTagContext } from '../tag.js';
import { diffItems, type FeedItem, type FeedState } from './items.js';
import { fetchFreeGames, fetchRss, fetchTwitchStreams, fetchYouTube } from './sources.js';
import { t } from '@nexora/shared';

const COLORS: Record<string, number> = {
  twitch: 0x9146ff,
  youtube: 0xff0000,
  rss: 0xf97316,
  freeGames: 0x22c55e,
};

function defaultEmbed(feed: Feed, item: FeedItem): APIEmbed {
  const e: APIEmbed = {
    color: COLORS[feed.type],
    title: item.title.slice(0, 256),
    url: item.url,
    description: item.description?.slice(0, 500),
  };
  if (item.imageUrl) e.image = { url: item.imageUrl };
  if (item.author) e.author = { name: item.author.slice(0, 256) };
  if (item.publishedAt) e.timestamp = item.publishedAt.toISOString();
  if (feed.type === 'freeGames') {
    e.fields = [
      { name: t('Wert'), value: item.extra?.worth || 'N/A', inline: true },
      { name: t('Plattformen'), value: (item.extra?.platforms || '–').slice(0, 1024), inline: true },
    ];
    e.footer = { text: t('Quelle: GamerPower.com') };
  }
  if (feed.type === 'twitch')
    e.fields = [
      { name: t('Spiel'), value: item.extra?.game || '–', inline: true },
      { name: t('Zuschauer'), value: item.extra?.viewers || '0', inline: true },
    ];
  return e;
}

async function post(ctx: WorkerContext, feed: Feed, item: FeedItem): Promise<void> {
  return inGuild(ctx, feed.guildId, () => postLocalized(ctx, feed, item));
}

async function postLocalized(ctx: WorkerContext, feed: Feed, item: FeedItem): Promise<void> {
  const tag = await workerTagContext(ctx, feed.guildId);
  const vars = { title: item.title, url: item.url, author: item.author ?? '', game: item.extra?.game ?? '' };
  const rendered = renderMessage(
    { content: feed.message, embed: (feed.embed as EmbedData | null) ?? undefined },
    { ...tag, vars },
    { allowRoleIds: feed.mentionRoleId ? [feed.mentionRoleId] : [], allowUserPings: false },
  );
  const body: RESTPostAPIChannelMessageJSONBody = rendered.body;
  if (!feed.embed) body.embeds = [defaultEmbed(feed, item)];
  const ping = feed.mentionRoleId ? `<@&${feed.mentionRoleId}> ` : '';
  body.content =
    `${ping}${body.content ?? (feed.type === 'twitch' ? t('**{author}** ist jetzt live!', { author: item.author }) : '')}`.trim() ||
    undefined;
  await ctx.discord.sendMessage(feed.channelId, body);
}

async function saveState(
  ctx: WorkerContext,
  feed: Feed,
  state: FeedState,
  error: string | null,
): Promise<void> {
  await ctx.prisma.feed.update({
    where: { id: feed.id },
    data: { state: state as object, lastCheckedAt: new Date(), lastError: error },
  });
}

/**
 * Pollt alle aktiven Feeds. Gleiche Quellen werden nur einmal pro Durchlauf abgerufen
 * (Rücksicht auf API-Limits und Nutzungsbedingungen der Anbieter).
 */
export async function pollFeeds(ctx: WorkerContext): Promise<{ checked: number; posted: number }> {
  const feeds = await ctx.prisma.feed.findMany({ where: { enabled: true } });
  const disabledGuilds = new Set(
    (
      await ctx.prisma.guildModule.findMany({
        where: { module: 'feeds', enabled: false },
        select: { guildId: true },
      })
    ).map((m) => m.guildId),
  );
  const active = feeds.filter((f) => !disabledGuilds.has(f.guildId));
  const cache = new Map<string, Promise<FeedItem[]>>();
  const load = (key: string, fn: () => Promise<FeedItem[]>) => {
    if (!cache.has(key)) cache.set(key, fn());
    return cache.get(key)!;
  };
  let posted = 0;

  // Twitch gesammelt abfragen
  const twitchFeeds = active.filter((f) => f.type === 'twitch');
  let streams = new Map<
    string,
    Awaited<ReturnType<typeof fetchTwitchStreams>> extends Map<string, infer V> ? V : never
  >();
  if (twitchFeeds.length && ctx.env.TWITCH_CLIENT_ID && ctx.env.TWITCH_CLIENT_SECRET) {
    try {
      streams = await fetchTwitchStreams(ctx.redis, ctx.env.TWITCH_CLIENT_ID, ctx.env.TWITCH_CLIENT_SECRET, [
        ...new Set(twitchFeeds.map((f) => f.source)),
      ]);
    } catch (err) {
      ctx.logger.warn({ err }, 'Twitch-Abfrage fehlgeschlagen');
    }
  }

  for (const feed of active) {
    const state = (feed.state ?? {}) as FeedState;
    try {
      if (feed.type === 'twitch') {
        const s = streams.get(feed.source.toLowerCase());
        if (s && (!state.live || state.streamId !== s.id)) {
          await post(ctx, feed, {
            id: s.id,
            title: s.title || `${s.user_name} streamt`,
            url: `https://twitch.tv/${s.user_login}`,
            author: s.user_name,
            imageUrl:
              s.thumbnail_url.replace('{width}', '1280').replace('{height}', '720') + `?t=${Date.now()}`,
            extra: { game: s.game_name, viewers: String(s.viewer_count) },
          });
          posted++;
        }
        await saveState(ctx, feed, { ...state, live: Boolean(s), streamId: s?.id ?? state.streamId }, null);
        continue;
      }
      const items =
        feed.type === 'rss'
          ? await load(`rss:${feed.source}`, () => fetchRss(feed.source))
          : feed.type === 'youtube'
            ? await load(`yt:${feed.source}`, () => fetchYouTube(feed.source))
            : await load(`fg:${feed.source}`, () => fetchFreeGames(feed.source));
      const { fresh, state: next } = diffItems(items, state);
      for (const item of fresh) {
        await post(ctx, feed, item);
        posted++;
      }
      await saveState(ctx, feed, next, null);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      ctx.logger.debug({ err, feed: feed.id }, 'Feed fehlgeschlagen');
      await saveState(ctx, feed, state, message.slice(0, 500)).catch(() => undefined);
    }
  }
  return { checked: active.length, posted };
}
