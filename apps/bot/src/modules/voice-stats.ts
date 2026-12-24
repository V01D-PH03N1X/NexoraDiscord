import type { BotContext } from '../lib/context.js';

const SAMPLE_MS = 60_000;

/** Zählt einmal pro Minute, wie viele Personen in jedem Sprachkanal sind. Wer das ist, wird nicht gespeichert. */
export function sampleVoice(ctx: BotContext): void {
  for (const guild of ctx.client.guilds.cache.values()) {
    if (!guild.available) continue;
    const perChannel = new Map<string, number>();
    for (const state of guild.voiceStates.cache.values()) {
      if (!state.channelId || state.channelId === guild.afkChannelId || state.member?.user.bot) continue;
      perChannel.set(state.channelId, (perChannel.get(state.channelId) ?? 0) + 1);
    }
    for (const [channelId, people] of perChannel) ctx.stats.voice(guild.id, channelId, people);
  }
}

export function startVoiceStats(ctx: BotContext): void {
  setInterval(() => sampleVoice(ctx), SAMPLE_MS).unref();
}
