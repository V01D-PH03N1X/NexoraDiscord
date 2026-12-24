import { createHash, randomInt } from 'node:crypto';
import { withLocale } from '@nexora/config';
import { currentLocale, getLimit, t } from '@nexora/shared';
import { EmbedBuilder, type ColorResolvable, type Guild } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { truncate } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import { SerialQueue } from '../lib/serial.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { QOTD_QUESTIONS } from './qotd-questions.js';

const SWEEP_MS = 30_000;
/** War der Bot zur eingestellten Zeit nicht da, holt er die Frage nur in diesem Zeitraum nach. */
const GRACE_MINUTES = 120;

const queue = new SerialQueue();
const errorCode = (err: unknown) => (err as { code?: number | string }).code;
/** Kanal weg oder keine Rechte: Wiederholen hilft nicht. */
const isPermanent = (err: unknown) => [10003, 50001, 50013].includes(errorCode(err) as number);
/** Am Text erkannt, damit eine geänderte Liste die Reihenfolge nicht durcheinanderbringt. */
const keyOf = (question: string) => createHash('sha1').update(question).digest('base64url').slice(0, 10);

/** Datum und Minute des Tages in einer Zeitzone. */
export function localClock(now: Date, timeZone: string): { day: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

function questionPool(rt: GuildRuntime): string[] {
  const cfg = rt.settings.configs.qotd;
  const own = cfg.questions.slice(0, getLimit(rt.entitlements, 'qotd.questions'));
  return [...new Set(cfg.useBuiltin ? [...own, ...QOTD_QUESTIONS[currentLocale()]] : own)];
}

/** Zufällige Frage, die noch nicht dran war. Sind alle durch, beginnt die Sammlung von vorn. */
export function pickQuestion(
  pool: string[],
  used: string[],
  last: string | null,
): { question: string; used: string[] } {
  const fresh = pool.filter((q) => !used.includes(keyOf(q)));
  const others = pool.filter((q) => q !== last);
  const from = fresh.length ? fresh : others.length ? others : pool;
  const question = from[randomInt(from.length)]!;
  return { question, used: [...(fresh.length ? used : []), keyOf(question)] };
}

export interface PostedQuestion {
  url: string;
  threadFailed: boolean;
}

async function post(ctx: BotContext, guild: Guild, day: string | null): Promise<PostedQuestion> {
  const rt = await ctx.settings.get(guild.id);
  if (!rt.settings.enabled.qotd) throw new UserError(t('Das Modul „Frage des Tages“ ist ausgeschaltet.'));
  const cfg = rt.settings.configs.qotd;
  if (!cfg.channelId)
    throw new UserError(t('Wähle im Dashboard zuerst einen Kanal für die Frage des Tages.'));
  const channel = guild.channels.cache.get(cfg.channelId);
  if (!channel?.isTextBased())
    throw new UserError(t('Diesen Kanal gibt es nicht mehr oder ich kann ihn nicht sehen.'));
  const pool = questionPool(rt);
  if (!pool.length)
    throw new UserError(t('Es gibt keine Fragen. Schreibe eigene oder nutze die mitgelieferten.'));

  const state = await ctx.prisma.qotdState.findUnique({ where: { guildId: guild.id } });
  const pick = pickQuestion(pool, state?.usedKeys ?? [], state?.lastQuestion ?? null);
  const role = cfg.pingRoleId ? guild.roles.cache.get(cfg.pingRoleId) : null;
  const message = await channel
    .send({
      content: role ? `<@&${role.id}>` : undefined,
      embeds: [
        new EmbedBuilder()
          .setColor(rt.settings.configs.general.embedColor as ColorResolvable)
          .setTitle(t('💬 Frage des Tages'))
          .setDescription(pick.question),
      ],
      allowedMentions: { roles: role ? [role.id] : [] },
      // Kam die Antwort von Discord nicht an, erzeugt der zweite Versuch keine zweite Nachricht
      // Discord prüft die Kennung je Absender, deshalb gehört der Server dazu
      ...(day && { nonce: keyOf(`${guild.id}:${day}`), enforceNonce: true }),
    })
    .catch((err: unknown) => {
      if (isPermanent(err))
        throw new UserError(
          t('Mir fehlen in diesem Kanal Rechte: Kanal ansehen, Nachrichten senden und Links einbetten.'),
        );
      throw err;
    });
  // Nach einem Wiederholungsversuch liefert Discord die erste Nachricht mit deren Frage
  const question = message.embeds[0]?.description ?? pick.question;
  const usedKeys = [...pick.used.slice(0, -1), keyOf(question)];
  const data = { lastQuestion: question, lastPostedAt: new Date(), usedKeys };
  await ctx.prisma.qotdState.upsert({
    where: { guildId: guild.id },
    create: { guildId: guild.id, ...data },
    update: data,
  });
  let threadFailed = false;
  if (cfg.createThread)
    await message
      .startThread({ name: truncate(question, 100), autoArchiveDuration: 1440 })
      .catch((err: unknown) => {
        threadFailed = true;
        ctx.logger.warn({ err, guildId: guild.id }, 'Thread zur Frage des Tages nicht erstellt');
      });
  return { url: message.url, threadFailed };
}

/** Stellt sofort eine Frage. Die planmäßige Frage des Tages kommt trotzdem. */
export const postQuestion = (ctx: BotContext, guild: Guild): Promise<PostedQuestion> =>
  queue.run(guild.id, () => post(ctx, guild, null));

function postScheduled(ctx: BotContext, guild: Guild, now: Date): Promise<void> {
  return queue.run(guild.id, async () => {
    const { settings } = await ctx.settings.get(guild.id);
    const cfg = settings.configs.qotd;
    if (!settings.enabled.qotd || !cfg.channelId) return;
    const { day, minutes } = localClock(now, settings.configs.general.timezone);
    const late = minutes - minutesOf(cfg.time);
    if (late < 0 || late >= GRACE_MINUTES) return;
    const guildId = guild.id;
    const before = await ctx.prisma.qotdState.findUnique({ where: { guildId } });
    if (before?.lastDay === day) return;
    // Erst vormerken, dann senden: Bei einem Absturz fällt die Frage aus, statt doppelt zu kommen
    await ctx.prisma.qotdState.upsert({
      where: { guildId },
      create: { guildId, lastDay: day, usedKeys: [] },
      update: { lastDay: day },
    });
    try {
      await post(ctx, guild, day);
    } catch (err) {
      // Vorübergehende Störung: Der nächste Durchlauf versucht es erneut
      if (!(err instanceof UserError))
        await ctx.prisma.qotdState.update({ where: { guildId }, data: { lastDay: before?.lastDay ?? null } });
      throw err;
    }
  });
}

export async function sweepQotd(ctx: BotContext, now = new Date()): Promise<void> {
  const rows = await ctx.prisma.guildModule.findMany({
    where: { module: 'qotd', enabled: true, guildId: { in: [...ctx.client.guilds.cache.keys()] } },
    select: { guildId: true },
  });
  for (const { guildId } of rows) {
    const guild = ctx.client.guilds.cache.get(guildId);
    if (!guild?.available) continue;
    try {
      const rt = await ctx.settings.get(guildId);
      await withLocale(rt.settings.configs.general.language, () => postScheduled(ctx, guild, now));
    } catch (err) {
      ctx.logger.warn({ err, guildId }, 'Frage des Tages nicht gestellt');
    }
  }
}

export function startQotd(ctx: BotContext): void {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    void sweepQotd(ctx)
      .catch((err: unknown) => ctx.logger.warn({ err }, 'Durchlauf der Frage des Tages fehlgeschlagen'))
      .finally(() => (running = false));
  }, SWEEP_MS).unref();
}
