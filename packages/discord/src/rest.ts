import { REST } from '@discordjs/rest';
import type {
  APIGuild,
  APIGuildMember,
  APIMessage,
  APIRole,
  APIChannel,
  APIEmoji,
  RESTPostAPIChannelMessageJSONBody,
} from 'discord-api-types/v10';
import { Routes } from 'discord-api-types/v10';

/**
 * Schlanker Discord-REST-Client für API und Worker (ohne Gateway-Verbindung).
 * @discordjs/rest übernimmt das Rate-Limit-Handling (Buckets, globale Limits, Retries).
 */
export class DiscordRest {
  readonly rest: REST;

  constructor(token: string) {
    this.rest = new REST({ version: '10', retries: 3, timeout: 15_000 }).setToken(token);
  }

  getGuild(guildId: string) {
    return this.rest.get(Routes.guild(guildId), {
      query: new URLSearchParams({ with_counts: 'true' }),
    }) as Promise<APIGuild & { approximate_member_count?: number }>;
  }
  getChannels(guildId: string) {
    return this.rest.get(Routes.guildChannels(guildId)) as Promise<APIChannel[]>;
  }
  /** Einzelner Kanal, auch Threads und Forenbeiträge (fehlen in `getChannels`). */
  getChannel(channelId: string) {
    return this.rest.get(Routes.channel(channelId)) as Promise<APIChannel>;
  }
  getRoles(guildId: string) {
    return this.rest.get(Routes.guildRoles(guildId)) as Promise<APIRole[]>;
  }
  getEmojis(guildId: string) {
    return this.rest.get(Routes.guildEmojis(guildId)) as Promise<APIEmoji[]>;
  }
  getMember(guildId: string, userId: string) {
    return this.rest.get(Routes.guildMember(guildId, userId)) as Promise<APIGuildMember>;
  }
  sendMessage(channelId: string, body: RESTPostAPIChannelMessageJSONBody) {
    return this.rest.post(Routes.channelMessages(channelId), { body }) as Promise<APIMessage>;
  }
  /** Bis zu 100 Nachrichten (optional vor `before`), neueste zuerst. */
  getMessages(channelId: string, before?: string, limit = 100) {
    return this.rest.get(Routes.channelMessages(channelId), {
      query: new URLSearchParams({ ...(before ? { before } : {}), limit: String(limit) }),
    }) as Promise<APIMessage[]>;
  }
  getMessage(channelId: string, messageId: string) {
    return this.rest.get(Routes.channelMessage(channelId, messageId)) as Promise<APIMessage>;
  }
  /** Mitglieder, deren Name oder Nickname mit `query` beginnt. */
  searchMembers(guildId: string, query: string, limit = 10) {
    return this.rest.get(Routes.guildMembersSearch(guildId), {
      query: new URLSearchParams({ query, limit: String(limit) }),
    }) as Promise<APIGuildMember[]>;
  }
  deleteMessage(channelId: string, messageId: string, reason?: string) {
    return this.rest.delete(Routes.channelMessage(channelId, messageId), { reason });
  }
  /** Löscht bis zu 100 Nachrichten (jünger als 14 Tage) auf einmal; eine einzelne wird direkt gelöscht. */
  async deleteMessages(channelId: string, ids: string[], reason?: string): Promise<void> {
    if (ids.length === 0) return;
    if (ids.length === 1) await this.deleteMessage(channelId, ids[0]!, reason);
    else await this.rest.post(Routes.channelBulkDelete(channelId), { body: { messages: ids }, reason });
  }
  async sendDm(userId: string, body: RESTPostAPIChannelMessageJSONBody) {
    const channel = (await this.rest.post(Routes.userChannels(), { body: { recipient_id: userId } })) as {
      id: string;
    };
    return this.sendMessage(channel.id, body);
  }
  removeBan(guildId: string, userId: string, reason: string) {
    return this.rest.delete(Routes.guildBan(guildId, userId), { reason });
  }
  removeRole(guildId: string, userId: string, roleId: string, reason: string) {
    return this.rest.delete(Routes.guildMemberRole(guildId, userId, roleId), { reason });
  }
  addRole(guildId: string, userId: string, roleId: string, reason: string) {
    return this.rest.put(Routes.guildMemberRole(guildId, userId, roleId), { reason });
  }
  /** Timeout aufheben bzw. setzen (ISO-Zeitpunkt oder null). */
  setTimeout(guildId: string, userId: string, until: string | null, reason: string) {
    return this.rest.patch(Routes.guildMember(guildId, userId), {
      body: { communication_disabled_until: until },
      reason,
    });
  }
  leaveGuild(guildId: string) {
    return this.rest.delete(Routes.userGuild(guildId));
  }
}

export const DISCORD_API = 'https://discord.com/api/v10';
