import { withLocale } from '@nexora/config';
import { activeAutoPurgeRules, matchesAutoPurgeRule, type LogEvent } from '@nexora/shared';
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
import { isStatChannel } from './stat-channels.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, truncate } from '../lib/embeds.js';
import { t } from '@nexora/shared';

interface LogMeta {
  channelId?: string | null;
  roleIds?: string[];
  isBot?: boolean;
}

/** Sendet ein Log-Embed an alle Kanäle, deren Route das Ereignis enthält. */
export async function logEvent(
  ctx: BotContext,
  guild: Guild,
  event: LogEvent,
  embed: EmbedBuilder,
  meta: LogMeta = {},
): Promise<void> {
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
    if (ch?.isTextBased())
      await ch
        .send({ embeds: [embed.setTimestamp()], allowedMentions: { parse: [] } })
        .catch(() => undefined);
  }
}

export const userLine = (u: { id: string; tag?: string } | null | undefined) =>
  u ? `<@${u.id}> · ${u.tag ?? u.id}` : 'Unbekannt';

/** Ermittelt den Auslöser einer Aktion über das Audit-Log (best effort, erfordert „Audit-Log anzeigen“). */
export async function executor(guild: Guild, type: AuditLogEvent, targetId: string): Promise<string | null> {
  const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const entry = logs?.entries.find(
    (e) => (e.target as { id?: string } | null)?.id === targetId && Date.now() - e.createdTimestamp < 10_000,
  );
  return entry?.executorId ?? null;
}

/**
 * AutoPurge löscht laufend Nachrichten. Diese Löschungen werden nicht protokolliert – sonst würde das
 * Protokoll überlaufen und ein selbst bereinigter Log-Kanal sich endlos neu füllen. Löschungen, die die
 * Regel gar nicht vorgenommen hätte (z. B. durch Moderatoren), bleiben im Protokoll.
 */
export async function isAutoPurged(
  ctx: BotContext,
  guildId: string,
  channelId: string,
  messages: (Message | PartialMessage)[],
): Promise<boolean> {
  const rt = await ctx.settings.get(guildId);
  const rule = activeAutoPurgeRules(rt.settings, rt.entitlements).find((r) => r.channelId === channelId);
  if (!rule) return false;
  return messages.every((m) =>
    matchesAutoPurgeRule(
      { id: m.id, pinned: m.pinned, bot: m.author ? Boolean(m.author.bot || m.webhookId) : null },
      rule,
    ),
  );
}

export function registerLogging(ctx: BotContext, client: Client): void {
  const run = (fn: () => Promise<void>) =>
    void fn().catch((err) => ctx.logger.debug({ err }, 'Logging fehlgeschlagen'));

  client.on('messageDelete', (m) =>
    run(async () => {
      if (!m.guild || (await isAutoPurged(ctx, m.guild.id, m.channelId, [m]))) return;
      const e = new EmbedBuilder()
        .setColor(COLORS.danger)
        .setTitle(t('Nachricht gelöscht'))
        .addFields({ name: t('Kanal'), value: `<#${m.channelId}>`, inline: true });
      if (m.author) e.addFields({ name: t('Autor'), value: userLine(m.author), inline: true });
      e.setDescription(
        m.partial ? t('*Inhalt nicht im Cache*') : truncate(m.content || t('*(kein Text)*'), 4000),
      );
      if (m.attachments?.size)
        e.addFields({
          name: t('Anhänge'),
          value: m.attachments
            .map((a) => a.name)
            .join(', ')
            .slice(0, 1024),
        });
      await logEvent(ctx, m.guild, 'messageDelete', e, {
        channelId: m.channelId,
        isBot: m.author?.bot,
        roleIds: m.member ? [...m.member.roles.cache.keys()] : [],
      });
    }),
  );

  client.on(
    'messageDeleteBulk',
    (msgs: ReadonlyCollection<Snowflake, Message<true> | PartialMessage<true>>, channel) =>
      run(async () => {
        if (!('guild' in channel) || !channel.guild) return;
        if (await isAutoPurged(ctx, channel.guild.id, channel.id, [...msgs.values()])) return;
        const lines = [...msgs.values()]
          .reverse()
          .map((m) => `[${m.author?.tag ?? '?'}] ${m.content ?? ''}`)
          .join('\n');
        const e = new EmbedBuilder()
          .setColor(COLORS.danger)
          .setTitle(t('{size} Nachrichten gelöscht', { size: msgs.size }))
          .addFields({ name: t('Kanal'), value: `<#${channel.id}>` })
          .setDescription(truncate(lines || '–', 4000));
        await logEvent(ctx, channel.guild, 'messageBulkDelete', e, { channelId: channel.id });
      }),
  );

  client.on('messageUpdate', (oldM, newM) =>
    run(async () => {
      if (!newM.guild || newM.author?.bot) return;
      if (!oldM.partial && oldM.content === newM.content) return;
      const e = new EmbedBuilder()
        .setColor(COLORS.warning)
        .setTitle(t('Nachricht bearbeitet'))
        .setURL(newM.url)
        .addFields(
          { name: t('Autor'), value: userLine(newM.author), inline: true },
          { name: t('Kanal'), value: `<#${newM.channelId}>`, inline: true },
          {
            name: t('Vorher'),
            value: truncate(oldM.partial ? t('*nicht im Cache*') : oldM.content || '–', 1024),
          },
          { name: t('Nachher'), value: truncate(newM.content || '–', 1024) },
        );
      await logEvent(ctx, newM.guild, 'messageEdit', e, {
        channelId: newM.channelId,
        roleIds: newM.member ? [...newM.member.roles.cache.keys()] : [],
      });
    }),
  );

  client.on('guildMemberAdd', (m) =>
    run(async () => {
      const age = Math.floor((Date.now() - m.user.createdTimestamp) / 86_400_000);
      const e = new EmbedBuilder()
        .setColor(COLORS.success)
        .setTitle(t('Mitglied beigetreten'))
        .setThumbnail(m.user.displayAvatarURL())
        .setDescription(
          t('{v}\nAccount erstellt <t:{v2}:R>{v3}', {
            v: userLine(m.user),
            v2: Math.floor(m.user.createdTimestamp / 1000),
            v3: age < 7 ? ' ⚠️ **neuer Account**' : '',
          }),
        )
        .setFooter({ text: t('Mitglied #{memberCount}', { memberCount: m.guild.memberCount }) });
      await logEvent(ctx, m.guild, 'memberJoin', e, { isBot: m.user.bot });
    }),
  );

  client.on('guildMemberRemove', (m: GuildMember | PartialGuildMember) =>
    run(async () => {
      const roles =
        m.roles?.cache
          .filter((r) => r.id !== m.guild.id)
          .map((r) => r.toString())
          .join(' ') ?? '';
      const e = new EmbedBuilder()
        .setColor(COLORS.muted)
        .setTitle(t('Mitglied verlassen'))
        .setDescription(userLine(m.user))
        .addFields({ name: t('Rollen'), value: truncate(roles || '–', 1024) });
      await logEvent(ctx, m.guild, 'memberLeave', e, { isBot: m.user?.bot });
    }),
  );

  client.on('guildBanAdd', (ban) =>
    run(async () => {
      const by = await executor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
      const e = new EmbedBuilder()
        .setColor(COLORS.danger)
        .setTitle(t('Mitglied gebannt'))
        .setDescription(userLine(ban.user))
        .addFields({ name: t('Grund'), value: ban.reason ?? '–' });
      if (by) e.addFields({ name: t('Von'), value: `<@${by}>` });
      await logEvent(ctx, ban.guild, 'memberBan', e);
    }),
  );

  client.on('guildBanRemove', (ban) =>
    run(async () => {
      await logEvent(
        ctx,
        ban.guild,
        'memberUnban',
        new EmbedBuilder()
          .setColor(COLORS.success)
          .setTitle(t('Bann aufgehoben'))
          .setDescription(userLine(ban.user)),
      );
    }),
  );

  client.on('guildMemberUpdate', (oldM, newM) =>
    run(async () => {
      if (!oldM.partial) {
        const added = newM.roles.cache.filter((r) => !oldM.roles.cache.has(r.id));
        const removed = oldM.roles.cache.filter((r) => !newM.roles.cache.has(r.id));
        if (added.size || removed.size) {
          const e = new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Rollen geändert'))
            .setDescription(userLine(newM.user));
          if (added.size)
            e.addFields({ name: t('Hinzugefügt'), value: added.map((r) => r.toString()).join(' ') });
          if (removed.size)
            e.addFields({ name: t('Entfernt'), value: removed.map((r) => r.toString()).join(' ') });
          await logEvent(ctx, newM.guild, 'memberRoleUpdate', e, { isBot: newM.user.bot });
        }
        if (oldM.nickname !== newM.nickname) {
          const e = new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Nickname geändert'))
            .setDescription(userLine(newM.user))
            .addFields(
              { name: t('Vorher'), value: oldM.nickname ?? '–', inline: true },
              { name: t('Nachher'), value: newM.nickname ?? '–', inline: true },
            );
          await logEvent(ctx, newM.guild, 'memberNicknameUpdate', e, { isBot: newM.user.bot });
        }
        if (oldM.avatar !== newM.avatar) {
          const e = new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Server-Avatar geändert'))
            .setDescription(userLine(newM.user))
            .setThumbnail(newM.displayAvatarURL());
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
        // Benutzer-Ereignisse gehören zu keinem Server: pro Server in dessen Sprache protokollieren
        await withLocale(ctx.settings.localeOf(guild.id), () => {
          const e = new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Avatar geändert'))
            .setDescription(userLine(newU))
            .setThumbnail(newU.displayAvatarURL());
          return logEvent(ctx, guild, 'memberAvatarUpdate', e, { isBot: newU.bot });
        });
      }
    }),
  );

  client.on('roleCreate', (r) =>
    run(async () =>
      logEvent(
        ctx,
        r.guild,
        'roleCreate',
        new EmbedBuilder()
          .setColor(COLORS.success)
          .setTitle(t('Rolle erstellt'))
          .setDescription(`${r} (${r.name})`),
      ),
    ),
  );
  client.on('roleDelete', (r) =>
    run(async () =>
      logEvent(
        ctx,
        r.guild,
        'roleDelete',
        new EmbedBuilder().setColor(COLORS.danger).setTitle(t('Rolle gelöscht')).setDescription(r.name),
      ),
    ),
  );
  client.on('roleUpdate', (o, n) =>
    run(async () => {
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(t('Name: {name} → {name2}', { name: o.name, name2: n.name }));
      if (o.color !== n.color)
        changes.push(t('Farbe: #{v} → #{v2}', { v: o.color.toString(16), v2: n.color.toString(16) }));
      if (o.permissions.bitfield !== n.permissions.bitfield) changes.push(t('Berechtigungen geändert'));
      if (o.hoist !== n.hoist) changes.push(t('Separat anzeigen: {v}', { v: n.hoist ? 'ja' : 'nein' }));
      if (o.mentionable !== n.mentionable)
        changes.push(t('Erwähnbar: {v}', { v: n.mentionable ? 'ja' : 'nein' }));
      if (changes.length)
        await logEvent(
          ctx,
          n.guild,
          'roleUpdate',
          new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Rolle bearbeitet'))
            .setDescription(`${n}\n${changes.join('\n')}`),
        );
    }),
  );

  client.on('channelCreate', (c) =>
    run(async () =>
      logEvent(
        ctx,
        c.guild,
        'channelCreate',
        new EmbedBuilder()
          .setColor(COLORS.success)
          .setTitle(t('Kanal erstellt'))
          .setDescription(`${c} (${ChannelType[c.type]})`),
      ),
    ),
  );
  client.on('channelDelete', (c) =>
    run(async () => {
      if (c.isDMBased()) return;
      await logEvent(
        ctx,
        c.guild,
        'channelDelete',
        new EmbedBuilder().setColor(COLORS.danger).setTitle(t('Kanal gelöscht')).setDescription(`#${c.name}`),
      );
    }),
  );
  client.on('channelUpdate', (o, n) =>
    run(async () => {
      if (o.isDMBased() || n.isDMBased() || isStatChannel(n.id)) return;
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(t('Name: {name} → {name2}', { name: o.name, name2: n.name }));
      if ('topic' in o && 'topic' in n && o.topic !== n.topic) changes.push(t('Thema geändert'));
      if ('rateLimitPerUser' in o && 'rateLimitPerUser' in n && o.rateLimitPerUser !== n.rateLimitPerUser)
        changes.push(
          t('Slowmode: {rateLimitPerUser}s → {rateLimitPerUser2}s', {
            rateLimitPerUser: o.rateLimitPerUser,
            rateLimitPerUser2: n.rateLimitPerUser,
          }),
        );
      if (
        o.permissionOverwrites.cache.size !== n.permissionOverwrites.cache.size ||
        o.permissionOverwrites.cache.some(
          (ow, id) =>
            !n.permissionOverwrites.cache.get(id)?.allow.equals(ow.allow) ||
            !n.permissionOverwrites.cache.get(id)?.deny.equals(ow.deny),
        )
      )
        changes.push(t('Berechtigungen geändert'));
      if (changes.length)
        await logEvent(
          ctx,
          n.guild,
          'channelUpdate',
          new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Kanal bearbeitet'))
            .setDescription(`${n}\n${changes.join('\n')}`),
          { channelId: n.id },
        );
    }),
  );

  client.on('voiceStateUpdate', (o: VoiceState, n: VoiceState) =>
    run(async () => {
      const member = n.member ?? o.member;
      if (!member) return;
      const meta = { isBot: member.user.bot, roleIds: [...member.roles.cache.keys()] };
      if (!o.channelId && n.channelId)
        await logEvent(
          ctx,
          n.guild,
          'voiceJoin',
          new EmbedBuilder()
            .setColor(COLORS.success)
            .setTitle(t('Sprachkanal betreten'))
            .setDescription(`${userLine(member.user)} → <#${n.channelId}>`),
          meta,
        );
      else if (o.channelId && !n.channelId)
        await logEvent(
          ctx,
          n.guild,
          'voiceLeave',
          new EmbedBuilder()
            .setColor(COLORS.muted)
            .setTitle(t('Sprachkanal verlassen'))
            .setDescription(`${userLine(member.user)} ← <#${o.channelId}>`),
          meta,
        );
      else if (o.channelId !== n.channelId)
        await logEvent(
          ctx,
          n.guild,
          'voiceMove',
          new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Sprachkanal gewechselt'))
            .setDescription(`${userLine(member.user)}: <#${o.channelId}> → <#${n.channelId}>`),
          meta,
        );
      else {
        const changes: string[] = [];
        if (o.serverMute !== n.serverMute)
          changes.push(n.serverMute ? t('Server-Stumm: an') : t('Server-Stumm: aus'));
        if (o.serverDeaf !== n.serverDeaf)
          changes.push(n.serverDeaf ? t('Server-Taub: an') : t('Server-Taub: aus'));
        if (o.streaming !== n.streaming) changes.push(n.streaming ? t('Streaming: an') : t('Streaming: aus'));
        if (changes.length)
          await logEvent(
            ctx,
            n.guild,
            'voiceStateUpdate',
            new EmbedBuilder()
              .setColor(COLORS.info)
              .setTitle(t('Sprachstatus'))
              .setDescription(`${userLine(member.user)}\n${changes.join('\n')}`),
            meta,
          );
      }
    }),
  );

  client.on('guildUpdate', (o, n) =>
    run(async () => {
      const changes: string[] = [];
      if (o.name !== n.name) changes.push(t('Name: {name} → {name2}', { name: o.name, name2: n.name }));
      if (o.icon !== n.icon) changes.push(t('Icon geändert'));
      if (o.verificationLevel !== n.verificationLevel)
        changes.push(
          t('Verifizierungsstufe: {verificationLevel} → {verificationLevel2}', {
            verificationLevel: o.verificationLevel,
            verificationLevel2: n.verificationLevel,
          }),
        );
      if (o.ownerId !== n.ownerId)
        changes.push(
          t('Eigentümer: <@{ownerId}> → <@{ownerId2}>', { ownerId: o.ownerId, ownerId2: n.ownerId }),
        );
      if (o.vanityURLCode !== n.vanityURLCode) changes.push(t('Vanity-URL geändert'));
      if (changes.length)
        await logEvent(
          ctx,
          n,
          'guildUpdate',
          new EmbedBuilder()
            .setColor(COLORS.info)
            .setTitle(t('Server aktualisiert'))
            .setDescription(changes.join('\n')),
        );
    }),
  );

  client.on('inviteCreate', (inv) =>
    run(async () => {
      if (!inv.guild || !('members' in inv.guild)) return;
      const e = new EmbedBuilder()
        .setColor(COLORS.success)
        .setTitle(t('Einladung erstellt'))
        .setDescription(t('`{code}` für <#{channelId}>', { code: inv.code, channelId: inv.channelId }))
        .addFields(
          { name: t('Von'), value: userLine(inv.inviter), inline: true },
          { name: t('Max. Nutzungen'), value: String(inv.maxUses || '∞'), inline: true },
        );
      await logEvent(ctx, inv.guild, 'inviteCreate', e);
    }),
  );
  client.on('inviteDelete', (inv) =>
    run(async () => {
      if (!inv.guild || !('members' in inv.guild)) return;
      await logEvent(
        ctx,
        inv.guild,
        'inviteDelete',
        new EmbedBuilder()
          .setColor(COLORS.danger)
          .setTitle(t('Einladung gelöscht'))
          .setDescription(`\`${inv.code}\``),
      );
    }),
  );
}
