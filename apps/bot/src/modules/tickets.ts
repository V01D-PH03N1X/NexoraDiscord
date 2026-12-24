import { withLocale } from '@nexora/config';
import { nextCounter, type Ticket } from '@nexora/database';
import {
  t,
  CHANNELS,
  getLimit,
  intlLocale,
  type DashboardEvent,
  type ModuleConfig,
  type TicketCategory,
} from '@nexora/shared';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  ModalBuilder,
  OverwriteType,
  PermissionFlagsBits as P,
  SnowflakeUtil,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ColorResolvable,
  type Guild,
  type GuildMember,
  type Message,
  type MessageCreateOptions,
  type ModalSubmitInteraction,
  type OverwriteResolvable,
  type StringSelectMenuInteraction,
  type TextChannel,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed, infoEmbed, okEmbed, truncate } from '../lib/embeds.js';
import { buildMessage } from '../lib/send.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';
import { moduleOffReply } from './module-switch.js';

/** Fehler mit verständlicher Meldung für das Mitglied bzw. das Dashboard. */
export class TicketError extends Error {}

type TicketsConfig = ModuleConfig<'tickets'>;
type TicketInteraction =
  ButtonInteraction<'cached'> | StringSelectMenuInteraction<'cached'> | ModalSubmitInteraction<'cached'>;

/** `tk:open:<Art>`, `tk:menu`, `tk:q:<Art>`, `tk:claim:<Ticket>`, `tk:close:<Ticket>`, `tk:r:<Ticket>` */
export const TICKET_PREFIX = 'tk:';
const SWEEP_MS = 15 * 60_000;
/** Discord nimmt ohne Boost höchstens 10 MB an; darunter bleibt Platz für den Rest der Nachricht. */
const TRANSCRIPT_MAX_BYTES = 8_000_000;
const MEMBER_PERMISSIONS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];

const configOf = (rt: GuildRuntime): TicketsConfig => rt.settings.configs.tickets;
const colorOf = (rt: GuildRuntime) => rt.settings.configs.general.embedColor as ColorResolvable;
const errorCode = (err: unknown) => (err as { code?: number | string }).code;

/** Nach einem Wechsel in einen kleineren Tarif bleiben nur die ersten Arten nutzbar. */
const categoriesOf = (rt: GuildRuntime): TicketCategory[] =>
  configOf(rt).categories.slice(0, getLimit(rt.entitlements, 'tickets.categories'));

const teamRoles = (cfg: TicketsConfig, categoryId: string): string[] => [
  ...new Set([...cfg.supportRoleIds, ...(cfg.categories.find((c) => c.id === categoryId)?.roleIds ?? [])]),
];

/** Zum Team gehört, wer den Server verwalten darf oder eine Teamrolle dieser Ticket-Art hat. */
export function isStaff(member: GuildMember, cfg: TicketsConfig, categoryId: string): boolean {
  return (
    member.permissions.has(P.ManageGuild) || teamRoles(cfg, categoryId).some((r) => member.roles.cache.has(r))
  );
}

function assertStaff(member: GuildMember, cfg: TicketsConfig, ticket: Ticket): void {
  if (!isStaff(member, cfg, ticket.categoryId)) throw new TicketError(t('Das darf nur das Team.'));
}

async function announce(ctx: BotContext, ticket: Pick<Ticket, 'id' | 'guildId'>): Promise<void> {
  const ev: DashboardEvent = { type: 'ticket.updated', guildId: ticket.guildId, ticketId: ticket.id };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev)).catch(() => undefined);
}

/* ------------------------------------------------------------------ Panel */

export function renderPanel(ctx: BotContext, guild: Guild, rt: GuildRuntime, channel: TextChannel) {
  const cfg = configOf(rt);
  const cats = categoriesOf(rt);
  const body: MessageCreateOptions = buildMessage(
    cfg.panelMessage,
    buildTagContext({ guild, user: ctx.client.user!, channel }),
    { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor, allowUserPings: false },
  ) ?? { content: t('Öffne hier ein Ticket.') };
  const components: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];
  if (cfg.panelStyle === 'menu') {
    components.push(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`${TICKET_PREFIX}menu`)
          .setPlaceholder(t('Worum geht es?'))
          .addOptions(
            cats.map((c) => ({
              label: c.name,
              value: c.id,
              ...(c.description && { description: c.description }),
              ...(c.emoji && { emoji: c.emoji }),
            })),
          ),
      ),
    );
  } else {
    for (let i = 0; i < cats.length; i += 5)
      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          cats.slice(i, i + 5).map((c) => {
            const b = new ButtonBuilder()
              .setCustomId(`${TICKET_PREFIX}open:${c.id}`)
              .setLabel(c.name)
              .setStyle(ButtonStyle.Primary);
            return c.emoji ? b.setEmoji(c.emoji) : b;
          }),
        ),
      );
  }
  return { ...body, components };
}

function panelError(err: unknown): Error {
  if (err instanceof TicketError) return err;
  const code = errorCode(err);
  if (code === 50013 || code === 50001)
    return new TicketError(
      t('Mir fehlen im Ticket-Kanal Rechte: Kanal ansehen, Nachrichten senden und Links einbetten.'),
    );
  if (code === 50035)
    return new TicketError(
      t('Discord hat die Nachricht abgelehnt. Prüfe Emojis, Links und Bilder: {v}', {
        v: truncate((err as Error).message, 300),
      }),
    );
  return err as Error;
}

async function syncPanel(ctx: BotContext, guild: Guild, repost: boolean): Promise<string | null> {
  const rt = await ctx.settings.get(guild.id);
  const cfg = configOf(rt);
  const old = await ctx.prisma.ticketPanel.findUnique({ where: { guildId: guild.id } });
  const removeOld = async () => {
    const ch = old && guild.channels.cache.get(old.channelId);
    if (ch?.isTextBased()) await ch.messages.delete(old!.messageId).catch(() => undefined);
  };
  // Ausgeschaltet: Nachricht stehen lassen, ein Klick erklärt es. So geht beim Umschalten nichts verloren.
  if (!rt.settings.enabled.tickets) {
    if (repost) throw new TicketError(t('Schalte zuerst das Modul „Tickets“ ein.'));
    return null;
  }
  if (!cfg.panelChannelId || categoriesOf(rt).length === 0) {
    if (repost) throw new TicketError(t('Wähle zuerst einen Kanal und lege mindestens eine Ticket-Art an.'));
    if (old) {
      await removeOld();
      await ctx.prisma.ticketPanel.deleteMany({ where: { guildId: guild.id } });
    }
    return null;
  }
  const channel = guild.channels.cache.get(cfg.panelChannelId) as TextChannel | undefined;
  if (!channel?.isTextBased()) throw new TicketError(t('Der Ticket-Kanal wurde nicht gefunden.'));
  const view = renderPanel(ctx, guild, rt, channel);
  if (old && old.channelId === channel.id && !repost) {
    try {
      // Leere Teile ausdrücklich mitschicken, sonst bliebe beim Bearbeiten der alte Text stehen
      const msg = await channel.messages.edit(old.messageId, {
        content: view.content ?? '',
        embeds: view.embeds ?? [],
        components: view.components,
        allowedMentions: { parse: [] },
      });
      return msg.url;
    } catch (err) {
      if (errorCode(err) !== 10008) throw err; // 10008 = Nachricht wurde gelöscht → neu senden
    }
  }
  // Erst senden, dann die alte löschen: Fehlen Rechte, bleibt die bisherige stehen
  const msg = await channel.send(view);
  await ctx.prisma.ticketPanel.upsert({
    where: { guildId: guild.id },
    create: { guildId: guild.id, channelId: channel.id, messageId: msg.id },
    update: { channelId: channel.id, messageId: msg.id },
  });
  await removeOld();
  return msg.url;
}

const panelQueue = new Map<string, Promise<unknown>>();

/** Sendet oder aktualisiert die Nachricht zum Öffnen; pro Server nacheinander, sonst entstünden zwei. */
export function publishTicketPanel(ctx: BotContext, guild: Guild, repost: boolean): Promise<string | null> {
  const run = (panelQueue.get(guild.id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => syncPanel(ctx, guild, repost))
    .catch((err: unknown) => {
      throw panelError(err);
    });
  panelQueue.set(guild.id, run);
  const done = () => {
    if (panelQueue.get(guild.id) === run) panelQueue.delete(guild.id);
  };
  run.then(done, done);
  return run;
}

/** Nach einer Änderung im Dashboard. Fehler zeigt der Knopf „Neu senden“ dort an, hier nur im Protokoll. */
export async function refreshTicketPanel(ctx: BotContext, guildId: string): Promise<void> {
  const guild = ctx.client.guilds.cache.get(guildId);
  if (!guild) return; // anderer Shard zuständig
  try {
    const rt = await ctx.settings.get(guildId);
    await withLocale(rt.settings.configs.general.language, () => publishTicketPanel(ctx, guild, false));
  } catch (err) {
    ctx.logger.warn({ err, guildId }, 'Ticket-Nachricht konnte nicht aktualisiert werden');
  }
}

/* ------------------------------------------------------------------ Öffnen */

/** Ob das Mitglied diese Ticket-Art öffnen darf; liefert sie oder wirft eine verständliche Meldung. */
async function checkOpen(
  ctx: BotContext,
  rt: GuildRuntime,
  member: GuildMember,
  categoryId: string,
): Promise<TicketCategory> {
  const cfg = configOf(rt);
  const category = categoriesOf(rt).find((c) => c.id === categoryId);
  if (!category) throw new TicketError(t('Diese Ticket-Art gibt es nicht mehr.'));
  if (cfg.blockedRoleIds.some((r) => member.roles.cache.has(r)))
    throw new TicketError(t('Du kannst auf diesem Server keine Tickets öffnen.'));
  const open = await ctx.prisma.ticket.findMany({
    where: { guildId: member.guild.id, openerId: member.id, status: 'OPEN' },
  });
  if (open.length >= cfg.maxOpenPerUser)
    throw new TicketError(
      t('Du hast schon ein offenes Ticket: {v}', { v: open.map((x) => `<#${x.channelId}>`).join(', ') }),
    );
  return category;
}

export const ticketName = (n: number) => `ticket-${String(n).padStart(4, '0')}`;

export function ticketOverwrites(
  guild: Guild,
  openerId: string,
  roleIds: string[],
  botId: string,
): OverwriteResolvable[] {
  return [
    { id: guild.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
    {
      id: botId,
      type: OverwriteType.Member,
      allow: [...MEMBER_PERMISSIONS, P.ManageChannels],
    },
    { id: openerId, type: OverwriteType.Member, allow: MEMBER_PERMISSIONS },
    // Gelöschte Rollen würden das Anlegen verhindern
    ...roleIds
      .filter((id) => guild.roles.cache.has(id))
      .map((id) => ({ id, type: OverwriteType.Role as const, allow: MEMBER_PERMISSIONS })),
  ];
}

const opening = new Set<string>();

export async function openTicket(
  ctx: BotContext,
  member: GuildMember,
  categoryId: string,
  answer: string | null,
): Promise<TextChannel> {
  const { guild } = member;
  const key = `${guild.id}:${member.id}`;
  // Doppelklick: Ohne Sperre kämen beide an der Höchstzahl vorbei
  if (opening.has(key)) throw new TicketError(t('Dein Ticket wird schon geöffnet.'));
  opening.add(key);
  try {
    const rt = await ctx.settings.get(guild.id);
    const cfg = configOf(rt);
    const category = await checkOpen(ctx, rt, member, categoryId);
    const roles = teamRoles(cfg, category.id).filter((r) => guild.roles.cache.has(r));
    const parent = category.parentId ? guild.channels.cache.get(category.parentId) : null;
    const number = await nextCounter(ctx.prisma, guild.id, 'ticket');
    let channel: TextChannel;
    try {
      channel = await guild.channels.create({
        name: ticketName(number),
        type: ChannelType.GuildText,
        parent: parent?.type === ChannelType.GuildCategory ? parent.id : null,
        topic: truncate(`${category.name} · ${member.user.tag} (${member.id})`, 1024),
        permissionOverwrites: ticketOverwrites(guild, member.id, roles, ctx.client.user!.id),
        reason: t('Ticket von {tag}', { tag: member.user.tag }),
      });
    } catch (err) {
      const code = errorCode(err);
      if (code === 50013 || code === 50001)
        throw new TicketError(
          t('Mir fehlt das Recht „Kanäle verwalten“ oder „Rollen verwalten“. Sag bitte dem Team Bescheid.'),
        );
      if (code === 30013 || code === 50035)
        throw new TicketError(
          t(
            'Es ist kein Platz für weitere Kanäle (Discord erlaubt 50 pro Kategorie). Sag bitte dem Team Bescheid.',
          ),
        );
      throw err;
    }
    try {
      const ticket = await ctx.prisma.ticket.create({
        data: {
          guildId: guild.id,
          number,
          openerId: member.id,
          categoryId: category.id,
          categoryName: category.name,
          channelId: channel.id,
          answer,
        },
      });
      await channel.send(openingMessage(rt, member, channel, category, ticket, roles));
      await announce(ctx, ticket);
    } catch (err) {
      // Kein halbes Ticket zurücklassen
      await ctx.prisma.ticket.deleteMany({ where: { channelId: channel.id } }).catch(() => undefined);
      await channel.delete().catch(() => undefined);
      throw err;
    }
    return channel;
  } finally {
    opening.delete(key);
  }
}

function openingMessage(
  rt: GuildRuntime,
  member: GuildMember,
  channel: TextChannel,
  category: TicketCategory,
  ticket: Ticket,
  roles: string[],
): MessageCreateOptions {
  const cfg = configOf(rt);
  const body = buildMessage(
    cfg.openMessage,
    buildTagContext({ guild: member.guild, user: member.user, member, channel }),
    { ent: rt.entitlements, defaultColor: rt.settings.configs.general.embedColor },
  );
  const ping = cfg.pingSupport ? roles : [];
  const mentions = [`<@${member.id}>`, ...ping.map((r) => `<@&${r}>`)].join(' ');
  const info = new EmbedBuilder()
    .setColor(colorOf(rt))
    .setTitle(`${t('Ticket')} #${ticket.number} · ${category.name}`.slice(0, 256));
  if (ticket.answer)
    info.setDescription(`**${category.question || t('Anliegen')}**\n${ticket.answer}`.slice(0, 4096));
  return {
    content: truncate([mentions, body?.content].filter(Boolean).join('\n'), 2000),
    embeds: [...(body?.embeds ?? []), info],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`${TICKET_PREFIX}close:${ticket.id}`)
          .setLabel(t('Schließen'))
          .setEmoji('🔒')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(`${TICKET_PREFIX}claim:${ticket.id}`)
          .setLabel(t('Übernehmen'))
          .setEmoji('🙋')
          .setStyle(ButtonStyle.Secondary),
      ),
    ],
    allowedMentions: { users: [member.id], roles: ping },
  };
}

/* ------------------------------------------------------------------ Protokoll */

export interface TranscriptLine {
  at: Date;
  author: string;
  authorId: string;
  text: string;
  attachments: string[];
}

/** Reines Textformat: In Discord direkt lesbar und ohne Skripte, die ein Mitglied einschleusen könnte. */
export function formatTranscript(
  header: string[],
  lines: TranscriptLine[],
  timezone: string,
  maxBytes = TRANSCRIPT_MAX_BYTES,
): string {
  const time = new Intl.DateTimeFormat(intlLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: timezone,
  });
  const blocks = lines.map((l) =>
    [
      `[${time.format(l.at)}] ${l.author} (${l.authorId})`,
      ...(l.text ? l.text.split('\n').map((x) => `  ${x}`) : []),
      ...l.attachments.map((a) => `  📎 ${a}`),
    ].join('\n'),
  );
  let size = 0;
  let first = blocks.length;
  // Von hinten auffüllen: Wird es zu lang, fehlen die ältesten Nachrichten
  while (first > 0) {
    size += Buffer.byteLength(blocks[first - 1]!) + 2;
    if (size > maxBytes) break;
    first--;
  }
  const notes = first > 0 ? [t('Ältere Nachrichten fehlen, das Protokoll wäre sonst zu groß.')] : [];
  return [[...header, ...notes].join('\n'), '-'.repeat(60), ...blocks.slice(first)].join('\n\n');
}

function toLine(m: Message): TranscriptLine {
  const embeds = m.embeds.flatMap((e) => [
    e.title,
    e.description,
    ...e.fields.map((f) => `${f.name}: ${f.value}`),
  ]);
  return {
    at: m.createdAt,
    author: m.author.tag,
    authorId: m.author.id,
    text: [m.cleanContent, ...embeds].filter(Boolean).join('\n'),
    attachments: [
      ...m.attachments.map((a) => `${a.name} ${a.url}`),
      ...m.stickers.map((s) => `${t('Sticker')}: ${s.name}`),
    ],
  };
}

async function fetchLines(
  channel: TextChannel,
  limit: number,
): Promise<{ lines: TranscriptLine[]; more: boolean }> {
  const lines: TranscriptLine[] = [];
  let before: string | undefined;
  while (lines.length < limit) {
    const want = Math.min(100, limit - lines.length);
    const batch = await channel.messages.fetch({ limit: want, before, cache: false });
    lines.push(...batch.map(toLine));
    if (batch.size < want) return { lines: lines.reverse(), more: false };
    before = batch.lastKey();
  }
  return { lines: lines.reverse(), more: true };
}

/* ------------------------------------------------------------------ Schließen */

const closing = new Set<string>();

/**
 * Schließt ein Ticket: Protokoll senden, dann Kanal löschen. Lässt sich das Protokoll nicht ablegen,
 * bleibt das Ticket offen, damit das Gespräch nicht verloren geht.
 */
export async function closeTicket(
  ctx: BotContext,
  guild: Guild,
  ticketId: string,
  closedById: string,
  reason: string | null,
): Promise<void> {
  if (closing.has(ticketId)) throw new TicketError(t('Das Ticket wird schon geschlossen.'));
  closing.add(ticketId);
  try {
    const ticket = await ctx.prisma.ticket.findFirst({
      where: { id: ticketId, guildId: guild.id, status: 'OPEN' },
    });
    if (!ticket) throw new TicketError(t('Dieses Ticket ist nicht mehr offen.'));
    const rt = await ctx.settings.get(guild.id);
    const cfg = configOf(rt);
    const channel = guild.channels.cache.get(ticket.channelId) as TextChannel | undefined;
    const markClosed = () =>
      ctx.prisma.ticket.updateMany({
        where: { id: ticket.id, status: 'OPEN' },
        data: { status: 'CLOSED', closedAt: new Date(), closedById, closeReason: reason },
      });
    if (!channel) {
      await markClosed();
      await announce(ctx, ticket);
      return;
    }
    const me = guild.members.me!;
    if (!channel.permissionsFor(me).has([P.ViewChannel, P.ManageChannels, P.ReadMessageHistory]))
      throw new TicketError(
        t(
          'Mir fehlen in diesem Ticket Rechte: Kanal ansehen, Kanal verwalten und Nachrichtenverlauf anzeigen.',
        ),
      );
    const log = cfg.logChannelId ? guild.channels.cache.get(cfg.logChannelId) : null;
    if (
      cfg.logChannelId &&
      !(
        log?.isTextBased() &&
        log.permissionsFor(me).has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles])
      )
    )
      throw new TicketError(
        t(
          'Der Protokollkanal fehlt oder ich darf dort keine Dateien senden. Das Ticket bleibt offen, damit nichts verloren geht.',
        ),
      );

    let transcript: string | null = null;
    let count = 0;
    if (log || cfg.dmTranscript) {
      const { lines, more } = await fetchLines(
        channel,
        getLimit(rt.entitlements, 'tickets.transcriptMessages'),
      );
      count = lines.length;
      transcript = formatTranscript(
        [
          `${guild.name} · ${t('Ticket')} #${ticket.number} · ${ticket.categoryName}`,
          t('Geöffnet von {id}', { id: ticket.openerId }),
          t('Links zu Dateien laufen bei Discord nach einiger Zeit ab.'),
          ...(more ? [t('Enthält nur die neuesten {count} Nachrichten.', { count })] : []),
        ],
        lines,
        rt.settings.configs.general.timezone,
      );
    }
    const file = () =>
      transcript === null
        ? []
        : [
            new AttachmentBuilder(Buffer.from(transcript, 'utf8'), {
              name: `${ticketName(ticket.number)}.txt`,
            }),
          ];
    if (log?.isTextBased())
      await log
        .send({
          embeds: [closedEmbed(ticket, closedById, reason, count)],
          files: file(),
          allowedMentions: { parse: [] },
        })
        .catch((err: unknown) => {
          ctx.logger.warn({ err, guildId: guild.id }, 'Ticket-Protokoll konnte nicht gesendet werden');
          throw new TicketError(
            t(
              'Das Protokoll konnte nicht gesendet werden. Das Ticket bleibt offen, damit nichts verloren geht.',
            ),
          );
        });

    await markClosed();
    if (cfg.dmTranscript) {
      const user = await ctx.client.users.fetch(ticket.openerId).catch(() => null);
      await user
        ?.send({
          content: [
            t('Dein Ticket #{number} auf **{name}** wurde geschlossen.', {
              number: ticket.number,
              name: guild.name,
            }),
            ...(reason ? [t('Grund: {reason}', { reason })] : []),
          ].join('\n'),
          files: file(),
          allowedMentions: { parse: [] },
        })
        .catch(() => undefined); // DMs ausgeschaltet
    }
    await announce(ctx, ticket);
    await channel.delete(t('Ticket geschlossen')).catch((err: unknown) => {
      if (errorCode(err) === 10003) return; // schon gelöscht
      ctx.logger.warn({ err, guildId: guild.id }, 'Ticketkanal konnte nicht gelöscht werden');
      throw new TicketError(
        t('Das Ticket ist geschlossen, aber ich konnte den Kanal nicht löschen. Bitte lösche ihn von Hand.'),
      );
    });
  } finally {
    closing.delete(ticketId);
  }
}

function closedEmbed(ticket: Ticket, closedById: string, reason: string | null, count: number): EmbedBuilder {
  const field = (name: string, value: string) => ({ name, value, inline: true });
  return new EmbedBuilder()
    .setColor(COLORS.muted)
    .setTitle(`${t('Ticket')} #${ticket.number} · ${ticket.categoryName}`.slice(0, 256))
    .addFields(
      field(t('Mitglied'), `<@${ticket.openerId}>`),
      field(t('Bearbeitet von'), ticket.claimedById ? `<@${ticket.claimedById}>` : '–'),
      field(t('Geschlossen von'), `<@${closedById}>`),
      field(t('Geöffnet'), `<t:${Math.floor(ticket.createdAt.getTime() / 1000)}:f>`),
      field(t('Nachrichten'), String(count)),
      ...(reason ? [{ name: t('Grund'), value: truncate(reason, 1024) }] : []),
    )
    .setTimestamp();
}

/* ------------------------------------------------------------------ Aktionen für Knöpfe und /ticket */

export async function ticketOfChannel(ctx: BotContext, guildId: string, channelId: string): Promise<Ticket> {
  const ticket = await ctx.prisma.ticket.findFirst({ where: { guildId, channelId, status: 'OPEN' } });
  if (!ticket) throw new TicketError(t('Das geht nur in einem offenen Ticket.'));
  return ticket;
}

async function ticketById(ctx: BotContext, guildId: string, id: string): Promise<Ticket> {
  const ticket = await ctx.prisma.ticket.findFirst({ where: { id, guildId, status: 'OPEN' } });
  if (!ticket) throw new TicketError(t('Dieses Ticket ist nicht mehr offen.'));
  return ticket;
}

export async function assertMayClose(ctx: BotContext, member: GuildMember, ticket: Ticket): Promise<void> {
  const cfg = configOf(await ctx.settings.get(member.guild.id));
  if (isStaff(member, cfg, ticket.categoryId)) return;
  if (ticket.openerId !== member.id || !cfg.allowUserClose)
    throw new TicketError(t('Dieses Ticket kann nur das Team schließen.'));
}

/** Übernimmt ein Ticket oder gibt es wieder ab, wenn es einem schon gehört. */
export async function claimTicket(ctx: BotContext, member: GuildMember, ticket: Ticket): Promise<string> {
  assertStaff(member, configOf(await ctx.settings.get(member.guild.id)), ticket);
  const release = ticket.claimedById === member.id;
  // Nur ändern, wenn seit dem Lesen niemand schneller war
  const { count } = await ctx.prisma.ticket.updateMany({
    where: { id: ticket.id, status: 'OPEN', claimedById: release ? member.id : null },
    data: { claimedById: release ? null : member.id },
  });
  if (count === 0) {
    const now = await ticketById(ctx, member.guild.id, ticket.id);
    throw new TicketError(
      t('{user} kümmert sich schon um dieses Ticket.', {
        user: `<@${now.claimedById ?? ticket.claimedById}>`,
      }),
    );
  }
  await announce(ctx, ticket);
  return release
    ? t('{user} hat das Ticket abgegeben.', { user: `<@${member.id}>` })
    : t('{user} kümmert sich um dieses Ticket.', { user: `<@${member.id}>` });
}

/** Holt ein weiteres Mitglied ins Ticket oder entfernt es wieder. */
export async function setTicketMember(
  ctx: BotContext,
  actor: GuildMember,
  ticket: Ticket,
  target: GuildMember | null,
  add: boolean,
): Promise<string> {
  const cfg = configOf(await ctx.settings.get(actor.guild.id));
  assertStaff(actor, cfg, ticket);
  if (!target) throw new TicketError(t('Dieses Mitglied ist nicht auf dem Server.'));
  if (!add && (target.id === ticket.openerId || target.id === ctx.client.user!.id))
    throw new TicketError(t('Dieses Mitglied kann nicht entfernt werden.'));
  if (!add && isStaff(target, cfg, ticket.categoryId))
    throw new TicketError(t('Dieses Mitglied gehört zum Team und sieht das Ticket über seine Rolle.'));
  const channel = actor.guild.channels.cache.get(ticket.channelId) as TextChannel | undefined;
  if (!channel) throw new TicketError(t('Dieses Ticket ist nicht mehr offen.'));
  const user = `<@${target.id}>`;
  if (!add) {
    await channel.permissionOverwrites.delete(target.id);
    return t('{user} wurde aus dem Ticket entfernt.', { user });
  }
  await channel.permissionOverwrites.edit(target.id, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true,
    EmbedLinks: true,
  });
  return t('{user} ist jetzt im Ticket.', { user });
}

/* ------------------------------------------------------------------ Interaktionen */

async function startOpening(
  ctx: BotContext,
  i: ButtonInteraction<'cached'> | StringSelectMenuInteraction<'cached'>,
  categoryId: string,
): Promise<void> {
  const rt = await ctx.settings.get(i.guildId);
  if (!rt.settings.enabled.tickets) {
    await i.reply(moduleOffReply(ctx, rt, 'tickets', i.memberPermissions));
    return;
  }
  const category = await checkOpen(ctx, rt, i.member, categoryId);
  if (category.question) {
    await i.showModal(
      new ModalBuilder()
        .setCustomId(`${TICKET_PREFIX}q:${category.id}`)
        .setTitle(truncate(category.name, 45))
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId('answer')
              .setLabel(category.question)
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
              .setMaxLength(1500),
          ),
        ),
    );
    return;
  }
  await finishOpening(ctx, i, categoryId, null);
}

async function finishOpening(
  ctx: BotContext,
  i: TicketInteraction,
  categoryId: string,
  answer: string | null,
): Promise<void> {
  await i.deferReply({ ephemeral: true });
  const channel = await openTicket(ctx, i.member, categoryId, answer);
  await i.editReply({
    embeds: [okEmbed(t('Dein Ticket ist offen: {channel}', { channel: `<#${channel.id}>` }))],
  });
}

async function handle(ctx: BotContext, i: TicketInteraction): Promise<void> {
  const [, action, id = ''] = i.customId.split(':');
  if (i.isStringSelectMenu()) {
    try {
      await startOpening(ctx, i, i.values[0]!);
    } finally {
      // Auswahl zurücksetzen, sonst lässt sich derselbe Eintrag nicht noch einmal wählen
      await i.message.edit({ components: i.message.components }).catch(() => undefined);
    }
    return;
  }
  if (i.isModalSubmit()) {
    const text = (field: string) => i.fields.getTextInputValue(field).trim() || null;
    if (action === 'q') {
      const rt = await ctx.settings.get(i.guildId);
      if (!rt.settings.enabled.tickets) {
        await i.reply(moduleOffReply(ctx, rt, 'tickets', i.memberPermissions));
        return;
      }
      return finishOpening(ctx, i, id, text('answer'));
    }
    if (action === 'r') {
      const ticket = await ticketById(ctx, i.guildId, id);
      await assertMayClose(ctx, i.member, ticket);
      await i.deferReply({ ephemeral: true });
      return closeTicket(ctx, i.guild, ticket.id, i.user.id, text('reason'));
    }
    return;
  }
  if (action === 'open') return startOpening(ctx, i, id);
  if (action === 'claim') {
    const text = await claimTicket(ctx, i.member, await ticketById(ctx, i.guildId, id));
    await i.reply({ embeds: [infoEmbed(text)], allowedMentions: { parse: [] } });
    return;
  }
  if (action === 'close') {
    await assertMayClose(ctx, i.member, await ticketById(ctx, i.guildId, id));
    // Das Fenster ist zugleich die Rückfrage
    await i.showModal(
      new ModalBuilder()
        .setCustomId(`${TICKET_PREFIX}r:${id}`)
        .setTitle(t('Ticket schließen?'))
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId('reason')
              .setLabel(t('Grund (optional)'))
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(false)
              .setMaxLength(500),
          ),
        ),
    );
  }
}

export async function handleTicketInteraction(ctx: BotContext, i: TicketInteraction): Promise<void> {
  try {
    await handle(ctx, i);
  } catch (err) {
    if (!(err instanceof TicketError)) throw err;
    const embeds = [errEmbed(err.message)];
    if (i.deferred || i.replied) await i.editReply({ embeds });
    else await i.reply({ embeds, ephemeral: true });
  }
}

/* ------------------------------------------------------------------ Aufräumen */

export async function handleTicketChannelDeleted(
  ctx: BotContext,
  guildId: string,
  channelId: string,
): Promise<void> {
  const ticket = await ctx.prisma.ticket.findFirst({ where: { guildId, channelId, status: 'OPEN' } });
  if (!ticket) return;
  await ctx.prisma.ticket.updateMany({
    where: { id: ticket.id, status: 'OPEN' },
    data: { status: 'CLOSED', closedAt: new Date() },
  });
  await announce(ctx, ticket);
}

/** Schließt verwaiste Tickets (Kanal gelöscht, während der Bot aus war) und solche ohne neue Nachrichten. */
export async function sweepTickets(ctx: BotContext, now = Date.now()): Promise<void> {
  const guildIds = ctx.client.guilds.cache.filter((g) => g.available).map((g) => g.id);
  if (guildIds.length === 0) return;
  const rows = await ctx.prisma.ticket.findMany({ where: { guildId: { in: guildIds }, status: 'OPEN' } });
  for (const row of rows) {
    const guild = ctx.client.guilds.cache.get(row.guildId);
    if (!guild) continue;
    try {
      const channel = guild.channels.cache.get(row.channelId) as TextChannel | undefined;
      if (!channel) {
        // Gerade erst angelegt? Dann kennt der Zwischenspeicher den Kanal vielleicht noch nicht
        if (now - row.createdAt.getTime() > 60_000)
          await handleTicketChannelDeleted(ctx, guild.id, row.channelId);
        continue;
      }
      const rt = await ctx.settings.get(guild.id);
      const hours = configOf(rt).autoCloseHours;
      if (!rt.settings.enabled.tickets || hours === 0) continue;
      const last = channel.lastMessageId
        ? SnowflakeUtil.timestampFrom(channel.lastMessageId)
        : row.createdAt.getTime();
      if (now - last < hours * 3_600_000) continue;
      await withLocale(rt.settings.configs.general.language, () =>
        closeTicket(
          ctx,
          guild,
          row.id,
          ctx.client.user!.id,
          t('Keine neue Nachricht seit {hours} Stunden.', { hours }),
        ),
      );
    } catch (err) {
      ctx.logger.warn(
        { err, guildId: row.guildId, ticket: row.number },
        'Ticket konnte nicht geschlossen werden',
      );
    }
  }
}

export function startTickets(ctx: BotContext): void {
  const run = () =>
    void sweepTickets(ctx).catch((err) => ctx.logger.warn({ err }, 'Ticket-Durchlauf fehlgeschlagen'));
  run();
  setInterval(run, SWEEP_MS).unref();
}

/**
 * Schließen aus dem Dashboard: Lange Protokolle brauchen mehr Zeit, als die API wartet. Fehler, die
 * schnell feststehen, kommen zurück; danach läuft das Schließen im Hintergrund weiter.
 */
export async function closeFromDashboard(
  ctx: BotContext,
  guild: Guild,
  ticketId: string,
  moderatorId: string,
  reason: string | null,
): Promise<void> {
  const work = closeTicket(ctx, guild, ticketId, moderatorId, reason);
  let waiting = true;
  work.catch((err: unknown) => {
    if (!waiting)
      ctx.logger.warn({ err, guildId: guild.id, ticketId }, 'Ticket konnte nicht geschlossen werden');
  });
  await Promise.race([work, new Promise<void>((r) => setTimeout(r, 8_000).unref())]);
  waiting = false;
}
