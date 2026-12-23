import { withLocale } from '@nexora/config';
import { formatBirthday, t, upcomingBirthdays } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  Events,
  MessageFlags,
  type ButtonInteraction,
  type Client,
  type ColorResolvable,
  type Guild,
  type Message,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { errEmbed } from '../lib/embeds.js';
import type { GuildRuntime } from '../lib/settings-cache.js';

/** Buttons der Liste: `bday:prev:<Seite>` und `bday:next:<Seite>` (Zielseite, ab 0). */
export const LIST_PREFIX = 'bday:';
export const LIST_PAGE_SIZE = 15;
/** So lange nach einer neuen Nachricht wartet die Liste, bevor sie wieder nach unten rückt. */
export const REPOST_DELAY_MS = 8_000;
const SWEEP_MS = 5 * 60_000;
/** Danach springt eine umgeblätterte Liste beim nächsten Durchlauf auf die erste Seite zurück. */
const PAGE_RESET_MS = 2 * 60_000;

export interface ListEntry {
  userId: string;
  month: number;
  day: number;
  daysUntil: number;
}

/** Zeile wie „**5. März** – @Kim (in 3 Tagen)“. Das Geburtsjahr wird nie gezeigt. */
export function birthdayLine(b: ListEntry): string {
  const when =
    b.daysUntil === 0
      ? t('🎉 heute')
      : b.daysUntil === 1
        ? t('(morgen)')
        : `(${t('in {days} Tagen', { days: b.daysUntil })})`;
  return `**${formatBirthday(b.month, b.day)}** – <@${b.userId}> ${when}`;
}

export function renderList(entries: ListEntry[], wanted: number, color: ColorResolvable) {
  const pages = Math.max(1, Math.ceil(entries.length / LIST_PAGE_SIZE));
  const page = Math.min(Math.max(0, wanted), pages - 1);
  const lines = entries.slice(page * LIST_PAGE_SIZE, (page + 1) * LIST_PAGE_SIZE).map(birthdayLine);
  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(t('🎂 Geburtstage'))
    .setDescription(lines.join('\n') || t('Noch keine Geburtstage eingetragen.'))
    .setFooter({
      text: `${t('{count} eingetragen', { count: entries.length })} · ${t('Eintragen mit /birthday set')}`,
    });
  // Immer mit Buttons: daran erkennt der Bot seine Liste, auch wenn es nur eine Seite gibt
  const button = (id: string, label: string, disabled: boolean) =>
    new ButtonBuilder()
      .setCustomId(`${LIST_PREFIX}${id}`)
      .setLabel(label)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    button(`prev:${page - 1}`, `◀ ${t('Zurück')}`, page === 0),
    button('page', `${page + 1} / ${pages}`, true),
    button(`next:${page + 1}`, `${t('Weiter')} ▶`, page >= pages - 1),
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] as never[] } };
}

/** Ist das die Liste selbst? Bewusst ohne Datenbank, denn das Ereignis kann vor dem Speichern eintreffen. */
export function isListMessage(message: Pick<Message, 'components'>): boolean {
  return JSON.stringify(message.components.map((c) => c.toJSON())).includes(`"${LIST_PREFIX}page"`);
}

interface ListState {
  messageId: string;
  /** Inhalt der ersten Seite, um unnötige Bearbeitungen zu vermeiden */
  signature: string;
  /** Zeitpunkt des letzten Umblätterns; null = erste Seite */
  pagedAt: number | null;
}
const states = new Map<string, ListState>();
const queue = new Map<string, Promise<void>>();
const reposts = new Map<string, NodeJS.Timeout>();

const isActive = (rt: GuildRuntime) =>
  rt.settings.enabled.birthdays &&
  rt.settings.configs.birthdays.listEnabled &&
  Boolean(rt.settings.configs.birthdays.channelId);

const errorCode = (err: unknown) => (err as { code?: number | string }).code;

/** Eingetragene Geburtstage ohne Mitglieder, die den Server verlassen haben. */
async function loadEntries(ctx: BotContext, guild: Guild, rt: GuildRuntime): Promise<ListEntry[]> {
  const rows = await ctx.prisma.birthday.findMany({ where: { guildId: guild.id }, take: 5000 });
  const unknown = rows.map((r) => r.userId).filter((id) => !guild.members.cache.has(id));
  const gone = new Set<string>();
  for (let i = 0; i < unknown.length; i += 100) {
    const ids = unknown.slice(i, i + 100);
    // Schlägt die Abfrage fehl, bleiben alle in der Liste
    const found = await guild.members.fetch({ user: ids, time: 10_000 }).catch(() => null);
    if (found) for (const id of ids) if (!found.has(id)) gone.add(id);
  }
  const { general, birthdays } = rt.settings.configs;
  return upcomingBirthdays(
    rows.filter((r) => !gone.has(r.userId)),
    new Date(),
    general.timezone,
    birthdays.useMemberTimezone,
  );
}

const colorOf = (rt: GuildRuntime) => rt.settings.configs.general.embedColor as ColorResolvable;

async function sync(ctx: BotContext, guild: Guild, repost: boolean): Promise<void> {
  const rt = await ctx.settings.get(guild.id);
  const channelId = isActive(rt) ? rt.settings.configs.birthdays.channelId : null;
  const old = await ctx.prisma.birthdayList.findUnique({ where: { guildId: guild.id } });
  const removeOld = async () => {
    const channel = old && guild.channels.cache.get(old.channelId);
    if (channel?.isTextBased()) await channel.messages.delete(old!.messageId).catch(() => undefined);
  };

  if (!channelId) {
    if (!old) return;
    states.delete(guild.id);
    await removeOld();
    await ctx.prisma.birthdayList.deleteMany({ where: { guildId: guild.id } });
    return;
  }
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;

  const view = renderList(await loadEntries(ctx, guild, rt), 0, colorOf(rt));
  const signature = JSON.stringify([view.embeds, view.components]);
  if (old && old.channelId === channelId && !repost) {
    const state = states.get(guild.id);
    const known = state?.messageId === old.messageId && state.signature === signature;
    if (known && (state.pagedAt === null || Date.now() - state.pagedAt < PAGE_RESET_MS)) return;
    try {
      await channel.messages.edit(old.messageId, view);
      states.set(guild.id, { messageId: old.messageId, signature, pagedAt: null });
      return;
    } catch (err) {
      if (errorCode(err) !== 10008) throw err; // 10008 = Nachricht wurde gelöscht → neu senden
    }
  }
  // Erst senden, dann die alte löschen: Fehlen Rechte, bleibt die bisherige Liste stehen
  const posted = await channel.send({ ...view, flags: MessageFlags.SuppressNotifications });
  states.set(guild.id, { messageId: posted.id, signature, pagedAt: null });
  await ctx.prisma.birthdayList.upsert({
    where: { guildId: guild.id },
    create: { guildId: guild.id, channelId, messageId: posted.id },
    update: { channelId, messageId: posted.id },
  });
  await removeOld();
}

/** Bringt die Liste eines Servers auf den aktuellen Stand (senden, bearbeiten oder entfernen). */
export function refreshBirthdayList(ctx: BotContext, guildId: string, repost = false): Promise<void> {
  const guild = ctx.client.guilds.cache.get(guildId);
  if (!guild) return Promise.resolve(); // anderer Shard zuständig
  // Pro Server nacheinander, sonst entstehen bei gleichzeitigen Änderungen zwei Listen
  const run = (queue.get(guildId) ?? Promise.resolve())
    .then(() => withLocale(ctx.settings.localeOf(guildId), () => sync(ctx, guild, repost)))
    .catch((err) => ctx.logger.warn({ err, guildId }, 'Geburtstagsliste konnte nicht aktualisiert werden'))
    .finally(() => {
      if (queue.get(guildId) === run) queue.delete(guildId);
    });
  queue.set(guildId, run);
  return run;
}

/** Alle Server mit aktiver oder noch vorhandener Liste. */
export async function refreshAllBirthdayLists(ctx: BotContext): Promise<void> {
  const [active, existing] = await Promise.all([
    ctx.prisma.guildModule.findMany({
      where: { module: 'birthdays', config: { path: ['listEnabled'], equals: true } },
      select: { guildId: true },
    }),
    ctx.prisma.birthdayList.findMany({ select: { guildId: true } }),
  ]);
  const ids = new Set([...active, ...existing].map((r) => r.guildId));
  for (const id of ids) await refreshBirthdayList(ctx, id);
}

/** Neue Nachricht im Kanal: Liste nach kurzer Pause wieder ans Ende setzen. */
export async function handleBirthdayListMessage(ctx: BotContext, message: Message): Promise<void> {
  if (!message.inGuild() || message.webhookId || message.flags.has(MessageFlags.Ephemeral)) return;
  // Eigene Nachrichten zählen (Gratulationen!), fremde Bots nicht: Zwei „klebende“ Bots würden sich endlos jagen
  if (message.author.bot && message.author.id !== ctx.client.user?.id) return;
  const rt = await ctx.settings.get(message.guildId);
  if (!isActive(rt) || rt.settings.configs.birthdays.channelId !== message.channelId) return;
  if (reposts.has(message.guildId) || isListMessage(message)) return;
  const { guildId } = message;
  reposts.set(
    guildId,
    setTimeout(() => {
      reposts.delete(guildId);
      void refreshBirthdayList(ctx, guildId, true);
    }, REPOST_DELAY_MS),
  );
}

export async function handleBirthdayListButton(
  ctx: BotContext,
  i: ButtonInteraction<'cached'>,
): Promise<void> {
  const rt = await ctx.settings.get(i.guildId);
  if (!isActive(rt)) {
    await i.reply({ embeds: [errEmbed(t('Die Geburtstagsliste ist ausgeschaltet.'))], ephemeral: true });
    return;
  }
  const page = Number(i.customId.split(':')[2]);
  await i.deferUpdate();
  const entries = await loadEntries(ctx, i.guild, rt);
  await i.editReply(renderList(entries, Number.isInteger(page) ? page : 0, colorOf(rt)));
  const state = states.get(i.guildId);
  if (state?.messageId === i.message.id) state.pagedAt = Date.now();
}

export function registerBirthdayList(ctx: BotContext, client: Client): void {
  const warn = (err: unknown) => ctx.logger.warn({ err }, 'Geburtstagsliste: Ereignis fehlgeschlagen');
  client.on(Events.MessageCreate, (m) => void handleBirthdayListMessage(ctx, m).catch(warn));
  // Von Hand oder von anderen Bots gelöscht: wiederherstellen, solange die Liste eingeschaltet ist
  const deleted = (guildId: string | null, has: (id: string) => boolean) => {
    const state = guildId ? states.get(guildId) : undefined;
    if (guildId && state && has(state.messageId)) void refreshBirthdayList(ctx, guildId, true);
  };
  client.on(Events.MessageDelete, (m) => deleted(m.guildId, (id) => id === m.id));
  client.on(Events.MessageBulkDelete, (ms) => deleted(ms.first()?.guildId ?? null, (id) => ms.has(id)));
  client.once(Events.ClientReady, () => {
    let running = false;
    const sweep = async () => {
      if (running) return;
      running = true;
      await refreshAllBirthdayLists(ctx)
        .catch(warn)
        .finally(() => {
          running = false;
        });
    };
    void sweep();
    // Hält „in X Tagen“ über Mitternacht aktuell und holt verpasste Änderungen nach
    setInterval(() => void sweep(), SWEEP_MS).unref();
  });
}
