import { DISCORD_API } from '@nexora/discord';
import { ApiError } from './errors.js';
import { t } from '@nexora/shared';

export interface OAuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

export interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}

export interface DiscordPartialGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  approximate_member_count?: number;
}

export const OAUTH_SCOPES = ['identify', 'guilds'];

/** Minimaler Discord-OAuth2-Client (Authorization Code Grant). */
export class DiscordOAuth {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  authorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      response_type: 'code',
      redirect_uri: this.redirectUri,
      scope: OAUTH_SCOPES.join(' '),
      state,
      prompt: 'none',
    });
    return `https://discord.com/oauth2/authorize?${params}`;
  }

  inviteUrl(guildId: string | undefined, permissions: bigint): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      scope: 'bot applications.commands',
      permissions: permissions.toString(),
    });
    if (guildId) {
      params.set('guild_id', guildId);
      params.set('disable_guild_select', 'true');
    }
    return `https://discord.com/oauth2/authorize?${params}`;
  }

  private async tokenRequest(body: Record<string, string>): Promise<OAuthTokens> {
    const res = await this.fetchImpl(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, ...body }),
    });
    if (!res.ok) throw new ApiError(401, 'OAUTH_FAILED', t('Discord-Anmeldung fehlgeschlagen'));
    return (await res.json()) as OAuthTokens;
  }

  exchangeCode(code: string) {
    return this.tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: this.redirectUri });
  }

  refresh(refreshToken: string) {
    return this.tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  async revoke(token: string): Promise<void> {
    await this.fetchImpl(`${DISCORD_API}/oauth2/token/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, token }),
    }).catch(() => undefined);
  }

  private async get<T>(path: string, accessToken: string): Promise<T> {
    const res = await this.fetchImpl(`${DISCORD_API}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 401)
      throw new ApiError(401, 'OAUTH_EXPIRED', t('Discord-Sitzung abgelaufen, bitte neu anmelden'));
    if (res.status === 429) {
      const retry = Number(res.headers.get('retry-after') ?? 1);
      throw new ApiError(
        429,
        'RATE_LIMITED',
        t('Discord-Rate-Limit, bitte in {v}s erneut versuchen', { v: Math.ceil(retry) }),
      );
    }
    if (!res.ok)
      throw new ApiError(502, 'DISCORD_ERROR', t('Discord-API-Fehler ({status})', { status: res.status }));
    return (await res.json()) as T;
  }

  getUser(accessToken: string) {
    return this.get<DiscordUser>('/users/@me', accessToken);
  }

  getUserGuilds(accessToken: string) {
    return this.get<DiscordPartialGuild[]>('/users/@me/guilds?with_counts=true', accessToken);
  }
}
