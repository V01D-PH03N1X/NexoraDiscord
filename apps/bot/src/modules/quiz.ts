import { createHash, randomInt, randomUUID } from 'node:crypto';
import { currentLocale, getLimit, t, type QuizQuestion } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits as P,
  type ButtonInteraction,
  type ColorResolvable,
  type GuildTextBasedChannel,
  type Message,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, okEmbed } from '../lib/embeds.js';
import { UserError } from '../lib/errors.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { QUIZ_QUESTIONS } from './quiz-questions.js';

/** `qz:<Runde>:<Knopf>` – welche Antwort stimmt, steht nur in Redis, nie im Knopf. */
export const QUIZ_PREFIX = 'qz:';
const LETTERS = ['A', 'B', 'C', 'D'];
const PAUSE_MS = 4_000;
const roundKey = (id: string) => `nexora:quiz:round:${id}`;
const answersKey = (id: string) => `nexora:quiz:answers:${id}`;
const channelKey = (id: string) => `nexora:quiz:channel:${id}`;
const recentKey = (guildId: string) => `nexora:quiz:recent:${guildId}`;

interface Round {
  question: string;
  answers: string[];
  correct: number;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const idOf = (q: QuizQuestion) => createHash('sha1').update(q.question).digest('base64url').slice(0, 10);

function questionPool(rt: GuildRuntime): QuizQuestion[] {
  const cfg = rt.settings.configs.quiz;
  const own = cfg.questions.slice(0, getLimit(rt.entitlements, 'quiz.questions'));
  return cfg.useBuiltin ? [...own, ...QUIZ_QUESTIONS[currentLocale()]] : own;
}

/** Zufällige Frage, die auf diesem Server nicht gerade erst dran war. */
async function nextQuestion(ctx: BotContext, guildId: string, pool: QuizQuestion[]): Promise<QuizQuestion> {
  const recent = await ctx.redis.lrange(recentKey(guildId), 0, Math.min(pool.length - 1, 50) - 1);
  const fresh = pool.length > 1 ? pool.filter((q) => !recent.includes(idOf(q))) : pool;
  const from = fresh.length ? fresh : pool;
  const q = from[randomInt(from.length)]!;
  await ctx.redis
    .multi()
    .lpush(recentKey(guildId), idOf(q))
    .ltrim(recentKey(guildId), 0, 49)
    .expire(recentKey(guildId), 30 * 86_400)
    .exec();
  return q;
}

function shuffled(q: QuizQuestion): Round {
  const order = q.answers.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return {
    question: q.question,
    answers: order.map((i) => q.answers[i]!),
    correct: order.indexOf(q.correct),
  };
}

const buttons = (id: string, r: Round, reveal: boolean) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    r.answers.map((_, i) =>
      new ButtonBuilder()
        .setCustomId(`${QUIZ_PREFIX}${id}:${i}`)
        .setLabel(LETTERS[i]!)
        .setStyle(reveal && i === r.correct ? ButtonStyle.Success : ButtonStyle.Secondary)
        .setDisabled(reveal),
    ),
  );

/** Beginnt eine Runde; pro Kanal läuft höchstens eine. */
export async function startQuiz(
  ctx: BotContext,
  rt: GuildRuntime,
  channel: GuildTextBasedChannel,
  hostId: string,
  amount: number,
): Promise<void> {
  const cfg = rt.settings.configs.quiz;
  const parentId = channel.isThread() ? channel.parentId : null;
  if (cfg.channelIds.length && !cfg.channelIds.some((c) => c === channel.id || c === parentId))
    throw new UserError(
      t('Das Quiz läuft nur hier: {list}', { list: cfg.channelIds.map((c) => `<#${c}>`).join(', ') }),
    );
  if (questionPool(rt).length === 0) throw new UserError(t('Es sind noch keine Quizfragen angelegt.'));
  const me = channel.guild.members.me;
  const send = channel.isThread() ? P.SendMessagesInThreads : P.SendMessages;
  if (!me || !channel.permissionsFor(me).has([P.ViewChannel, send, P.EmbedLinks]))
    throw new UserError(
      t('Mir fehlen in diesem Kanal Rechte: Kanal ansehen, Nachrichten senden und Links einbetten.'),
    );
  // Läuft von selbst ab, falls der Bot mitten in der Runde neu startet
  const ttl = amount * (cfg.answerSeconds + PAUSE_MS / 1000 + 10);
  const free = await ctx.redis.set(channelKey(channel.id), hostId, 'EX', Math.ceil(ttl), 'NX');
  if (!free) throw new UserError(t('In diesem Kanal läuft schon ein Quiz.'));
  void runQuiz(ctx, channel, amount)
    .catch((err: unknown) =>
      ctx.logger.warn({ err, guildId: channel.guild.id }, 'Quiz wurde vorzeitig beendet'),
    )
    .finally(() => ctx.redis.del(channelKey(channel.id)).catch(() => undefined));
}

/** Bricht die Runde nach der laufenden Frage ab. */
export async function stopQuiz(ctx: BotContext, channelId: string, userId: string, moderator: boolean) {
  const hostId = await ctx.redis.get(channelKey(channelId));
  if (!hostId) throw new UserError(t('In diesem Kanal läuft kein Quiz.'));
  if (hostId !== userId && !moderator)
    throw new UserError(t('Das Quiz kann nur beenden, wer es gestartet hat, oder das Team.'));
  await ctx.redis.del(channelKey(channelId));
}

export async function runQuiz(
  ctx: BotContext,
  channel: GuildTextBasedChannel,
  amount: number,
  pause: (ms: number) => Promise<unknown> = wait,
): Promise<void> {
  const guildId = channel.guild.id;
  for (let n = 1; n <= amount; n++) {
    if (n > 1) await pause(PAUSE_MS);
    if (!(await ctx.redis.exists(channelKey(channel.id)))) return; // abgebrochen
    const rt = await ctx.settings.get(guildId);
    const pool = questionPool(rt);
    if (!rt.settings.enabled.quiz || pool.length === 0) return;
    const seconds = rt.settings.configs.quiz.answerSeconds;
    const round = shuffled(await nextQuestion(ctx, guildId, pool));
    const id = randomUUID().slice(0, 13);
    await ctx.redis.set(roundKey(id), JSON.stringify(round), 'EX', seconds + 30);
    const list = round.answers.map((a, i) => `**${LETTERS[i]}** ${a}`).join('\n');
    const base = () =>
      new EmbedBuilder()
        .setTitle(amount > 1 ? t('Frage {n} von {total}', { n, total: amount }) : t('Quizfrage'))
        .setColor(rt.settings.configs.general.embedColor as ColorResolvable);
    let message: Message;
    try {
      const ends = Math.floor(Date.now() / 1000) + seconds;
      message = await channel.send({
        embeds: [
          base().setDescription(
            `**${round.question}**\n\n${list}\n\n${t('Antworten bis {time}', { time: `<t:${ends}:R>` })}`,
          ),
        ],
        components: [buttons(id, round, false)],
        allowedMentions: { parse: [] },
      });
    } catch (err) {
      await ctx.redis.del(roundKey(id));
      throw err;
    }
    await pause(seconds * 1000);
    const result = await finishRound(ctx, guildId, id, round);
    await message
      .edit({
        embeds: [
          base()
            .setColor(result.right.length ? COLORS.success : COLORS.muted)
            .setDescription(
              [
                `**${round.question}**`,
                t('Richtig ist **{letter}**: {answer}', {
                  letter: LETTERS[round.correct]!,
                  answer: round.answers[round.correct]!,
                }),
                result.right.length
                  ? t('{n} von {total} lagen richtig. Am schnellsten: <@{user}> (2 Punkte)', {
                      n: result.right.length,
                      total: result.total,
                      user: result.right[0]!,
                    })
                  : result.total
                    ? t('Diesmal lag niemand richtig.')
                    : t('Niemand hat geantwortet.'),
              ].join('\n\n'),
            ),
        ],
        components: [buttons(id, round, true)],
        allowedMentions: { parse: [] },
      })
      .catch((err: unknown) => ctx.logger.debug({ err }, 'Quizfrage gelöscht'));
  }
}

/** Wertet aus: 1 Punkt für jede richtige Antwort, 2 für die schnellste. */
async function finishRound(ctx: BotContext, guildId: string, id: string, round: Round) {
  await ctx.redis.del(roundKey(id)); // ab jetzt zählt keine Antwort mehr
  const answers = Object.entries(await ctx.redis.hgetall(answersKey(id))).map(([userId, value]) => {
    const [choice, at] = value.split(':').map(Number);
    return { userId, choice, at: at! };
  });
  await ctx.redis.del(answersKey(id));
  const right = answers
    .filter((a) => a.choice === round.correct)
    .sort((a, b) => a.at - b.at)
    .map((a) => a.userId);
  await Promise.all(
    right.map((userId, i) => {
      const points = i === 0 ? 2 : 1;
      return ctx.prisma.quizScore.upsert({
        where: { guildId_userId: { guildId, userId } },
        create: { guildId, userId, points, correct: 1 },
        update: { points: { increment: points }, correct: { increment: 1 } },
      });
    }),
  );
  return { total: answers.length, right };
}

export async function handleQuizButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const [, id = '', choice = ''] = i.customId.split(':');
  const raw = await ctx.redis.get(roundKey(id));
  if (!raw) throw new UserError(t('Diese Frage ist schon vorbei.'));
  // HSETNX: nur die erste Antwort zählt, auch bei schnellen Doppelklicks
  const first = await ctx.redis.hsetnx(answersKey(id), i.user.id, `${choice}:${Date.now()}`);
  await ctx.redis.expire(answersKey(id), 120);
  if (!first) throw new UserError(t('Du hast schon geantwortet.'));
  await i.reply({
    embeds: [okEmbed(t('Deine Antwort: **{letter}**', { letter: LETTERS[Number(choice)] ?? '?' }))],
    ephemeral: true,
  });
}
