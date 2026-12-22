import Parser from 'rss-parser';
import type { Redis } from 'ioredis';
import type { FeedItem } from './items.js';
import { t } from '@nexora/shared';

const parser = new Parser({ timeout: 15_000, headers: { 'User-Agent': 'YukoraBot/1.0 (+feed reader)' } });

export async function fetchRss(url: string): Promise<FeedItem[]> {
  const feed = await parser.parseURL(url);
  return (feed.items ?? []).slice(0, 30).map((it) => ({
    id: it.guid ?? it.id ?? it.link ?? it.title ?? '',
    title: it.title ?? t('Ohne Titel'),
    url: it.link ?? url,
    description: (it.contentSnippet ?? '').slice(0, 300),
    author: it.creator ?? it.author ?? feed.title,
    publishedAt: it.isoDate ? new Date(it.isoDate) : undefined,
    imageUrl: it.enclosure?.url,
  }));
}

/** YouTube: öffentlicher RSS-Feed pro Kanal (kein API-Key und kein Kontingent nötig). */
export async function fetchYouTube(channelId: string): Promise<FeedItem[]> {
  const items = await fetchRss(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
  );
  return items.map((i) => {
    const videoId = /v=([\w-]{11})/.exec(i.url)?.[1] ?? i.id.replace('yt:video:', '');
    return { ...i, id: videoId, imageUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` };
  });
}

/** Twitch Helix mit App-Access-Token (Client Credentials), im Redis gecacht. */
async function twitchToken(redis: Redis, clientId: string, secret: string): Promise<string> {
  const cached = await redis.get('nexora:twitch:token');
  if (cached) return cached;
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      grant_type: 'client_credentials',
    }),
  });
  if (!res.ok) throw new Error(t('Twitch-Token fehlgeschlagen ({status})', { status: res.status }));
  const data = (await res.json()) as { access_token: string; expires_in: number };
  await redis.set('nexora:twitch:token', data.access_token, 'EX', Math.max(60, data.expires_in - 300));
  return data.access_token;
}

export interface TwitchStream {
  id: string;
  user_login: string;
  user_name: string;
  title: string;
  game_name: string;
  viewer_count: number;
  thumbnail_url: string;
}

/** Fragt bis zu 100 Logins in einem Request ab (schont das Rate-Limit). */
export async function fetchTwitchStreams(
  redis: Redis,
  clientId: string,
  secret: string,
  logins: string[],
): Promise<Map<string, TwitchStream>> {
  const result = new Map<string, TwitchStream>();
  const token = await twitchToken(redis, clientId, secret);
  for (let i = 0; i < logins.length; i += 100) {
    const params = new URLSearchParams();
    for (const l of logins.slice(i, i + 100)) params.append('user_login', l.toLowerCase());
    const res = await fetch(`https://api.twitch.tv/helix/streams?${params}`, {
      headers: { 'Client-Id': clientId, Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) await redis.del('nexora:twitch:token');
    if (!res.ok) throw new Error(t('Twitch-API-Fehler ({status})', { status: res.status }));
    const data = (await res.json()) as { data: TwitchStream[] };
    for (const s of data.data) result.set(s.user_login.toLowerCase(), s);
  }
  return result;
}

interface GamerPowerGiveaway {
  id: number;
  title: string;
  worth: string;
  thumbnail: string;
  image: string;
  description: string;
  open_giveaway_url: string;
  platforms: string;
  end_date: string;
  type: string;
}

/** Kostenlose Spiele über die öffentliche GamerPower-API (Namensnennung erforderlich). */
export async function fetchFreeGames(platform: string): Promise<FeedItem[]> {
  const params = new URLSearchParams({ type: 'game', 'sort-by': 'date' });
  if (platform !== 'all') params.set('platform', platform);
  const res = await fetch(`https://www.gamerpower.com/api/giveaways?${params}`, {
    headers: { 'User-Agent': 'YukoraBot/1.0' },
  });
  if (res.status === 201) return []; // API: keine aktiven Giveaways
  if (!res.ok) throw new Error(t('GamerPower-API-Fehler ({status})', { status: res.status }));
  const data = (await res.json()) as GamerPowerGiveaway[];
  return data.slice(0, 30).map((g) => ({
    id: String(g.id),
    title: g.title,
    url: g.open_giveaway_url,
    description: g.description.slice(0, 300),
    imageUrl: g.image || g.thumbnail,
    extra: { worth: g.worth, platforms: g.platforms, endDate: g.end_date },
  }));
}
