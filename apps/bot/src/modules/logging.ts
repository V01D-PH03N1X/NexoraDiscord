import type { LogEvent } from '@nexora/shared';
import {
  AuditLogEvent,
  ChannelType,
  EmbedBuilder,
  type Client,
  type ReadonlyCollection,
  type Guild,
  type GuildMember,
  type Message,
  type PartialGuildMember,
  type PartialMessage,
  type Snowflake,
  type VoiceState,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, truncate } from '../lib/embeds.js';

interface LogMeta {
  channelId?: string | null;
  roleIds?: string[];
  isBot?: boolean;
}

/** Sendet ein Log-Embed an alle Kanäle, deren Route das Ereignis enthält. */
export async function logEvent(ctx: BotContext, guild: Guild, event: LogEvent, embed: EmbedBuilder, meta: LogMeta = {}): Promise<void> {
  const rt = await ctx.settings.get(guild.id);
  if (!rt.settings.enabled.logging) return;
  const cfg = rt.settings.configs.logging;
  if (meta.isBot && cfg.ignoreBots) return;
  if (meta.channelId && cfg.ignoredChannelIds.includes(meta.channelId)) return;
  if (meta.roleIds?.some((r) => cfg.ignoredRoleIds.includes(r))) return;
  const targets = new Set(cfg.routes.filter((r) => r.events.includes(event)).map((r) => r.channelId));
  for (const id of targets) {
    if (id === meta.channelId) continue; // keine Logs über den Log-Kanal selbst
    const ch = guild.channels.cache.get(id);
    if (ch?.isTextBased()) await ch.send({ embeds: [embed.setTimestamp()], allowedMentions: { parse: [] } }).catch(() => undefined);
  }
}

const userLine = (u: { id: string; tag?: string } | null | undefined) => (u ? `<@${u.id}> · ${u.tag ?? u.id}` : 'Unbekannt');

/** Ermittelt den Auslöser einer Aktion über das Audit-Log (best effort, erfordert „Audit-Log anzeigen“). */
async function executor(guild: Guild, type: AuditLogEvent, targetId: string): Promise<string | null> {
  const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const entry = logs?.entries.find((e) => (e.target as { id?: string } | null)?.id === targetId && Date.now() - e.createdTimestamp < 10_000);
  return entry?.executorId ?? null;
}

export function registerLogging(ctx: BotContext, client: Client): void {
  const run = (fn: () => Promise<void>) => void fn().catch((err) => ctx.logger.debug({ err }, 'Logging fehlgeschlagen'));

  client.on('messageDelete', (m) =>
    run(async () => {
      if (!m.guild) return;
      const e = new EmbedBuilder().setColor(COLORS.danger).setTitle('Nachricht gelöscht').addFields({ name: 'Kanal', value: `<#${m.channelId}>`, inline: true });
      if (m.author) e.addFields({ name: 'Autor', value: userLine(m.author), inline: true });
      e.setDescription(m.partial ? '*Inhalt nicht im Cache*' : truncate(m.content || '*(kein Text)*', 4000));
      if (m.attachments?.size) e.addFields({ name: 'Anhänge', value: m.attachments.map((a) => a.name).join(', ').slice(0, 1024) });
      await logEvent(ctx, m.guild, 'messageDelete', e, { channelId: m.channelId, isBot: m.author?.bot, roleIds: m.member ? [...m.member.roles.cache.keys()] : [] });
    }),
  );

  client.on('messageDeleteBulk', (msgs: ReadonlyCollection<Snowflake, Message<true> | PartialMessage<true>>, channel) =>
    run(async () => {
      if (!('guild' in channel) || !channel.guild) return;
      const lines = [...msgs.values()].reverse().map((m) => `[${m.author?.tag ?? '?'}] ${m.content ?? ''}`).join('\n');
      const e = new EmbedBuilder().setColor(COLORS.danger).setTitle(`${msgs.size} Nachrichten gelöscht`).addFields({ name: 'Kanal', value: `<#${channel.id}>` }).setDescription(truncate(lines || '–', 4000));
      await logEvent(ctx, channel.guild, 'messageBulkDelete', e, { channelId: channel.id });
    }),
  );

  client.on('messageUpdate', (oldM, newM) =>
    run(async () => {
      if (!newM.guild || newM.author?.bot) return;
      if (!oldM.partial && oldM.content === newM.content) return;
      const e = new EmbedBuilder()
        .setColor(COLORS.warning)
        .setTitle('Nachricht bearbeitet')
        .setURL(newM.url)
        .addFields(
          { name: 'Autor', value: userLine(newM.author), inline: true },
          { name: 'Kanal', value: `<#${newM.channelId}>`, inline: true },
          { name: 'Vorher', value: truncate(oldM.partial ? '*nicht im Cache*' : oldM.content || '–', 1024) },
          { name: 'Nachher', value: truncate(newM.content || '–', 1024) },
        );
      await logEvent(ctx, newM.guild, 'messageEdit', e, { channelId: newM.channelId, roleIds: newM.member ? [...newM.member.roles.cache.keys()] : [] });
    }),
  );

  client.on('guildMemberAdd', (m) =>
    run(async () => {
      const age = Math.floor((Date.now() - m.user.createdTimestamp) / 86_400_000);
      const e = new EmbedBuilder()
        .setColor(COLORS.success)
        .setTitle('Mitglied beigetreten')
        .setThumbnail(m.user.displayAvatarURL())
        .setDescription(`${userLine(m.user)}\nAccount erstellt <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>${age < 7 ? ' ⚠️ **neuer Account**' : ''}`)
        .setFooter({ text: `Mitglied #${m.guild.memberCount}` });
      await logEvent(ctx, m.guild, 'memberJoin', e, { isBot: m.user.bot });
    }),
  );

  client.on('guildMemberRemove', (m: GuildMember | PartialGuildMember) =>
    run(async () => {
      const roles = m.roles?.cache.filter((r) => r.id !== m.guild.id).map((r) => r.toString()).join(' ') ?? '';
      const e = new EmbedBuilder().setColor(COLORS.muted).setTitle('Mitglied verlassen').setDescription(userLine(m.user)).addFields({ name: 'Rollen', value: truncate(roles || '–', 1024) });
      await logEvent(ctx, m.guild, 'memberLeave', e, { isBot: m.user?.bot });
    }),
  );

  client.on('guildBanAdd', (ban) =>
    run(async () => {
      const by = await executor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
      const e = new EmbedBuilder().setColor(COLORS.danger).setTitle('Mitglied gebannt').setDescription(userLine(ban.user)).addFields({ name: 'Grund', value: ban.reason ?? '–' });
      if (by) e.addFields({ name: 'Von', value: `<@${by}>` });
      await logEvent(ctx, ban.guild, 'memberBan', e);
    }),
  );

  client.on('guildBanRemove', (ban) =>
    run(async () => {
      await logEvent(ctx, ban.guild, 'memberUnban', new EmbedBuilder().setColor(COLORS.success).setTitle('Bann aufgehoben').setDescription(userLine(ban.user)));
    }),
  );

  client.on('guildMemberUpdate', (oldM, newM) =>
    run(async () => {
      if (!oldM.partial) {
        const added = newM.roles.cache.filter((r) => !oldM.roles.cache.has(r.id));
        const removed = oldM.roles.cache.filter((r) => !newM.roles.cache.has(r.id));
        if (added.size || removed.size) {
          const e = new EmbedBuilder().setColor(COLORS.info).setTitle('Rollen geändert').setDescription(userLine(newM.user));
          if (added.size) e.addFields({ name: 'Hinzugefügt', value: added.map((r) => r.toString()).join(' ') });
          if (removed.size) e.addFields({ name: 'Entfernt', value: removed.map((r) => r.toString()).join(' ') });
          await logEvent(ctx, newM.guild, 'memberRoleUpdate', e, { isBot: newM.user.bot });
        }
        if (oldM.nickname !== newM.nickname) {
          const e = new EmbedBuilder().setColor(COLORS.info).setTitle('Nickname geändert').setDescription(userLine(newM.user)).addFields({ name: 'Vorher', value: oldM.nickname ?? '–', inline: true }, { name: 'Nachher', value: newM.nickname ?? '–', inline: true });
          await logEvent(ctx, newM.guild, 'memberNicknameUpdate', e, { isBot: newM.user.bot });
        }
        if (oldM.avatar !== newM.avatar) {
          const e = new EmbedBuilder().setColor(COLORS.info).setTitle('Server-Avatar geändert').setDescription(userLine(newM.user)).setThumbnail(newM.displayAvatarURL());
          await logEvent(ctx, newM.guild, 'memberAvatarUpdate', e, { isBot: newM.user.bot });
        }
      }
    }),
  );

  client.on('userUpdate', (oldU, newU) =>
    run(async () => {
      if (oldU.partial || oldU.avatar === newU.avatar) return;
      for (const guild of client.guilds.cache.values()) {
        if (!guild.members.cache.has(newU.id)) continue;
        const e = new EmbedBuilder().setColor(COLORS.info).setTitle('Avatar geändert').setDescription(userLine(newU)).setThumbnail(newU.displayAvatarURL());
        await logEvent(ctx, guild, 'memberAvatarUpdate', e, { isBot: newU.bot });
      }
    }),
  );

  client.on('roleCreate', (r) => run(async () => logEvent(ctx, r.guild, 'roleCreate', new EmbedBuilder().setColor(COLORS.success).setTitle('Rolle erstellt').setDescription(`${r} (${r.name})`))));
  client.on('roleDelete', (r) => run(async () => logEvent(ctx, r.guild, 'roleDelete', new EmbedBuilder().setColor(COLORS.danger).setTitle('Rolle gelöscht').setDescription(r.name))));
  client.on('roleUpdate', (o, n) =>
    run(async () => {
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(`Name: ${o.name} → ${n.name}`);
      if (o.color !== n.color) changes.push(`Farbe: #${o.color.toString(16)} → #${n.color.toString(16)}`);
      if (o.permissions.bitfield !== n.permissions.bitfield) changes.push('Berechtigungen geändert');
      if (o.hoist !== n.hoist) changes.push(`Separat anzeigen: ${n.hoist ? 'ja' : 'nein'}`);
      if (o.mentionable !== n.mentionable) changes.push(`Erwähnbar: ${n.mentionable ? 'ja' : 'nein'}`);
      if (changes.length) await logEvent(ctx, n.guild, 'roleUpdate', new EmbedBuilder().setColor(COLORS.info).setTitle('Rolle bearbeitet').setDescription(`${n}\n${changes.join('\n')}`));
    }),
  );

  client.on('channelCreate', (c) => run(async () => logEvent(ctx, c.guild, 'channelCreate', new EmbedBuilder().setColor(COLORS.success).setTitle('Kanal erstellt').setDescription(`${c} (${ChannelType[c.type]})`))));
  client.on('channelDelete', (c) =>
    run(async () => {
      if (c.isDMBased()) return;
      await logEvent(ctx, c.guild, 'channelDelete', new EmbedBuilder().setColor(COLORS.danger).setTitle('Kanal gelöscht').setDescription(`#${c.name}`));
    }),
  );
  client.on('channelUpdate', (o, n) =>
    run(async () => {
      if (o.isDMBased() || n.isDMBased()) return;
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(`Name: ${o.name} → ${n.name}`);
      if ('topic' in o && 'topic' in n && o.topic !== n.topic) changes.push(`Thema geändert`);
      if ('rateLimitPerUser' in o && 'rateLimitPerUser' in n && o.rateLimitPerUser !== n.rateLimitPerUser) changes.push(`Slowmode: ${o.rateLimitPerUser}s → ${n.rateLimitPerUser}s`);
      if (o.permissionOverwrites.cache.size !== n.permissionOverwrites.cache.size || o.permissionOverwrites.cache.some((ow, id) => !n.permissionOverwrites.cache.get(id)?.allow.equals(ow.allow) || !n.permissionOverwrites.cache.get(id)?.deny.equals(ow.deny))) changes.push('Berechtigungen geändert');
      if (changes.length) await logEvent(ctx, n.guild, 'channelUpdate', new EmbedBuilder().setColor(COLORS.info).setTitle('Kanal bearbeitet').setDescription(`${n}\n${changes.join('\n')}`), { channelId: n.id });
    }),
  );

  client.on('voiceStateUpdate', (o: VoiceState, n: VoiceState) =>
    run(async () => {
      const member = n.member ?? o.member;
      if (!member) return;
      const meta = { isBot: member.user.bot, roleIds: [...member.roles.cache.keys()] };
      if (!o.channelId && n.channelId) await logEvent(ctx, n.guild, 'voiceJoin', new EmbedBuilder().setColor(COLORS.success).setTitle('Sprachkanal betreten').setDescription(`${userLine(member.user)} → <#${n.channelId}>`), meta);
      else if (o.channelId && !n.channelId) await logEvent(ctx, n.guild, 'voiceLeave', new EmbedBuilder().setColor(COLORS.muted).setTitle('Sprachkanal verlassen').setDescription(`${userLine(member.user)} ← <#${o.channelId}>`), meta);
      else if (o.channelId !== n.channelId) await logEvent(ctx, n.guild, 'voiceMove', new EmbedBuilder().setColor(COLORS.info).setTitle('Sprachkanal gewechselt').setDescription(`${userLine(member.user)}: <#${o.channelId}> → <#${n.channelId}>`), meta);
      else {
        const changes: string[] = [];
        if (o.serverMute !== n.serverMute) changes.push(`Server-Stumm: ${n.serverMute ? 'an' : 'aus'}`);
        if (o.serverDeaf !== n.serverDeaf) changes.push(`Server-Taub: ${n.serverDeaf ? 'an' : 'aus'}`);
        if (o.streaming !== n.streaming) changes.push(`Streaming: ${n.streaming ? 'an' : 'aus'}`);
        if (changes.length) await logEvent(ctx, n.guild, 'voiceStateUpdate', new EmbedBuilder().setColor(COLORS.info).setTitle('Sprachstatus').setDescription(`${userLine(member.user)}\n${changes.join('\n')}`), meta);
      }
    }),
  );

  client.on('guildUpdate', (o, n) =>
    run(async () => {
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(`Name: ${o.name} → ${n.name}`);
      if (o.icon !== n.icon) changes.push('Icon geändert');
      if (o.verificationLevel !== n.verificationLevel) changes.push(`Verifizierungsstufe: ${o.verificationLevel} → ${n.verificationLevel}`);
      if (o.ownerId !== n.ownerId) changes.push(`Eigentümer: <@${o.ownerId}> → <@${n.ownerId}>`);
      if (o.vanityURLCode !== n.vanityURLCode) changes.push('Vanity-URL geändert');
      if (changes.length) await logEvent(ctx, n, 'guildUpdate', new EmbedBuilder().setColor(COLORS.info).setTitle('Server aktualisiert').setDescription(changes.join('\n')));
    }),
  );

  client.on('inviteCreate', (inv) =>
    run(async () => {
      if (!inv.guild || !('members' in inv.guild)) return;
      const e = new EmbedBuilder().setColor(COLORS.success).setTitle('Einladung erstellt').setDescription(`\`${inv.code}\` für <#${inv.channelId}>`).addFields({ name: 'Von', value: userLine(inv.inviter), inline: true }, { name: 'Max. Nutzungen', value: String(inv.maxUses || '∞'), inline: true });
      await logEvent(ctx, inv.guild, 'inviteCreate', e);
    }),
  );
  client.on('inviteDelete', (inv) =>
    run(async () => {
      if (!inv.guild || !('members' in inv.guild)) return;
      await logEvent(ctx, inv.guild, 'inviteDelete', new EmbedBuilder().setColor(COLORS.danger).setTitle('Einladung gelöscht').setDescription(`\`${inv.code}\``));
    }),
  );
}
