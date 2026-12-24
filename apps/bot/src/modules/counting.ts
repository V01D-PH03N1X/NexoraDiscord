import { t } from '@nexora/shared';
import type { Message, PartialMessage } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { SerialQueue } from '../lib/serial.js';
import type { GuildRuntime } from '../lib/settings-cache.js';

/** So lange gilt dieselbe Zahl als gleichzeitig getippt und nicht als Fehler. */
const SAME_TIME_MS = 3_000;
export const COUNTING_MAX = 999_999_999;

// Pro Server nacheinander: Zwei gleichzeitige Zahlen dürfen nicht beide zählen
const queue = new SerialQueue();

/** Verarbeitet Nachrichten im Zählkanal. `true` = gehört hierher, andere Module sollen sie ignorieren. */
export async function handleCounting(
  ctx: BotContext,
  rt: GuildRuntime,
  message: Message<true>,
): Promise<boolean> {
  const { channelId } = rt.settings.configs.counting;
  if (!rt.settings.enabled.counting || !channelId || message.channelId !== channelId) return false;
  await queue.run(message.guildId, () => count(ctx, rt, message));
  return true;
}

async function count(ctx: BotContext, rt: GuildRuntime, message: Message<true>): Promise<void> {
  const cfg = rt.settings.configs.counting;
  const text = message.content.trim();
  if (!/^\d{1,9}$/.test(text)) {
    if (cfg.numbersOnly) await message.delete().catch(() => undefined);
    return;
  }
  const n = Number(text);
  const { guildId, channelId } = message;
  const saved = await ctx.prisma.countingState.findUnique({ where: { guildId } });
  // In einem anderen Kanal beginnt das Zählen von vorn, der Rekord bleibt
  const state = saved?.channelId === channelId ? saved : null;
  const current = state?.current ?? 0;
  const record = saved?.record ?? 0;
  const react = (emoji: string) => message.react(emoji).catch(() => undefined);
  const save = (data: {
    current: number;
    record: number;
    lastUserId: string | null;
    lastMessageId: string | null;
  }) =>
    ctx.prisma.countingState.upsert({
      where: { guildId },
      create: { guildId, channelId, countedAt: new Date(), ...data },
      update: { channelId, countedAt: new Date(), ...data },
    });

  if (n === current && state && message.author.id !== state.lastUserId) {
    if (Date.now() - state.countedAt.getTime() < SAME_TIME_MS) {
      await react('⏱️');
      return;
    }
  }
  if (n === current + 1) {
    if (!cfg.allowSameUser && state?.lastUserId === message.author.id) {
      await react('✋');
      await message
        .reply({
          content: t('Lass erst jemand anderen weiterzählen. Es bleibt bei **{n}**.', { n: current }),
          allowedMentions: { parse: [] },
        })
        .catch(() => undefined);
      return;
    }
    await save({
      current: n,
      record: Math.max(record, n),
      lastUserId: message.author.id,
      lastMessageId: message.id,
    });
    // Gleichauf ist man nur beim Einholen eines früheren Rekords, danach wächst er mit
    await react(n === record ? '🏆' : '✅');
    return;
  }
  await react('❌');
  // Vor der ersten Zahl gibt es nichts zu verlieren
  const reset = cfg.resetOnMistake && current > 0;
  if (reset) await save({ current: 0, record, lastUserId: null, lastMessageId: null });
  await message
    .reply({
      content: reset
        ? t('Verzählt! Ihr wart bei **{n}**. Weiter geht es mit **1**.', { n: current })
        : t('Das war nicht richtig. Als Nächstes kommt **{n}**.', { n: current + 1 }),
      allowedMentions: { parse: [] },
    })
    .catch(() => undefined);
}

/** Wurde die letzte Zahl gelöscht oder geändert, nennt der Bot den Stand, sonst wäre Schummeln leicht. */
export async function handleCountingChanged(
  ctx: BotContext,
  message: Message | PartialMessage,
  after?: Message | PartialMessage,
): Promise<void> {
  if (!message.guildId) return;
  const rt = await ctx.settings.get(message.guildId);
  if (!rt.settings.enabled.counting || rt.settings.configs.counting.channelId !== message.channelId) return;
  const state = await ctx.prisma.countingState.findUnique({ where: { guildId: message.guildId } });
  if (!state || state.current === 0 || state.lastMessageId !== message.id) return;
  if (after && after.content?.trim() === String(state.current)) return; // z. B. nur eine Reaktion oder Vorschau
  if (!message.channel.isSendable()) return;
  // Nur einmal melden
  const { count: first } = await ctx.prisma.countingState.updateMany({
    where: { guildId: message.guildId, lastMessageId: message.id },
    data: { lastMessageId: null },
  });
  if (first)
    await message.channel.send(t('Zur Erinnerung: Die letzte Zahl war **{n}**.', { n: state.current }));
}

/** Stand von Hand setzen (Befehl); das Dashboard ändert dieselbe Zeile. */
export function setCount(ctx: BotContext, guildId: string, channelId: string, current: number) {
  return queue.run(guildId, () =>
    ctx.prisma.countingState.upsert({
      where: { guildId },
      create: { guildId, channelId, current, record: current },
      update: { channelId, current, lastUserId: null, lastMessageId: null },
    }),
  );
}
