import { withLocale } from '@nexora/config';
import { t, type ModuleConfigs } from '@nexora/shared';
import { ChannelType, type Guild, type VoiceState } from 'discord.js';
import type { BotContext } from '../lib/context.js';

type Config = ModuleConfigs['camOnly'];

export interface CamWatch {
  /** Seit wann die Kamera am Stück aus ist (ms). */
  since: number;
  warned: boolean;
}

/** Laufende Fristen dieses Shards. Schlüssel: `<guildId>:<userId>` */
const watches = new Map<string, CamWatch>();
const SWEEP_MS = 5_000;

/**
 * Muss dieses Mitglied gerade die Kamera einschalten? Eine Bildschirmübertragung zählt nicht als Kamera.
 */
export function needsCamera(
  s: { channelId: string | null; selfVideo: boolean | null; isBot: boolean; roleIds: readonly string[] },
  cfg: Pick<Config, 'channelIds' | 'exemptRoleIds'>,
): boolean {
  if (!s.channelId || s.selfVideo || s.isBot) return false;
  return cfg.channelIds.includes(s.channelId) && !s.roleIds.some((r) => cfg.exemptRoleIds.includes(r));
}

/** Vorwarnzeit: eine Minute, bei kurzen Fristen die Hälfte der Frist. */
export const warnLeadMs = (graceSeconds: number): number => Math.min(60_000, graceSeconds * 500);

export function nextStep(
  w: CamWatch,
  cfg: Pick<Config, 'graceSeconds' | 'warn'>,
  now: number,
): 'wait' | 'warn' | 'disconnect' {
  const remaining = w.since + cfg.graceSeconds * 1000 - now;
  if (remaining <= 0) return 'disconnect';
  return cfg.warn && !w.warned && remaining <= warnLeadMs(cfg.graceSeconds) ? 'warn' : 'wait';
}

const isSubject = (s: VoiceState, cfg: Config) =>
  needsCamera(
    {
      channelId: s.channelId,
      selfVideo: s.selfVideo,
      isBot: s.member?.user.bot ?? false,
      roleIds: s.member ? [...s.member.roles.cache.keys()] : [],
    },
    cfg,
  );

async function activeConfig(ctx: BotContext, guildId: string): Promise<Config | null> {
  const { settings } = await ctx.settings.get(guildId);
  return settings.enabled.camOnly ? settings.configs.camOnly : null;
}

/** Startet die Frist, falls noch keine läuft (Stummschalten u. Ä. setzt sie nicht zurück), oder beendet sie. */
function track(state: VoiceState, cfg: Config | null): void {
  const key = `${state.guild.id}:${state.id}`;
  if (!cfg || !isSubject(state, cfg)) watches.delete(key);
  else if (!watches.has(key)) watches.set(key, { since: Date.now(), warned: false });
}

export async function handleCamOnlyVoiceState(ctx: BotContext, state: VoiceState): Promise<void> {
  const cfg = await activeConfig(ctx, state.guild.id);
  // Nach dem Laden der Konfiguration kann sich der Status geändert haben – immer den aktuellen verwenden
  track(state.guild.voiceStates.cache.get(state.id) ?? state, cfg);
}

/** Gleicht alle Mitglieder in Sprachkanälen ab (nach Start und Konfigurationsänderung). */
export async function reconcileCamOnly(ctx: BotContext, guildId: string): Promise<void> {
  const guilds =
    guildId === '*'
      ? [...ctx.client.guilds.cache.values()]
      : [ctx.client.guilds.cache.get(guildId)].filter((g): g is Guild => Boolean(g));
  for (const guild of guilds) {
    if (guild.voiceStates.cache.size === 0) continue;
    try {
      const cfg = await activeConfig(ctx, guild.id);
      for (const state of guild.voiceStates.cache.values()) track(state, cfg);
    } catch (err) {
      ctx.logger.warn({ err, guildId: guild.id }, 'CamOnly-Abgleich fehlgeschlagen');
    }
  }
}

async function warnMember(state: VoiceState, w: CamWatch, cfg: Config): Promise<void> {
  const deadline = w.since + cfg.graceSeconds * 1000;
  const msg = await state.channel?.send({
    content: t(
      '📷 <@{userId}>, in diesem Kanal ist die Kamera Pflicht. Schalte sie bitte ein, sonst wirst du <t:{time}:R> getrennt.',
      { userId: state.id, time: Math.floor(deadline / 1000) },
    ),
    allowedMentions: { users: [state.id] },
  });
  if (msg)
    setTimeout(
      () => void msg.delete().catch(() => undefined),
      Math.max(5_000, deadline - Date.now()),
    ).unref();
}

async function disconnect(state: VoiceState, cfg: Config): Promise<void> {
  const channel = state.channel?.name ?? '';
  const member = state.member;
  await state.disconnect(t('CamOnly: Kamera zu lange aus'));
  if (cfg.dmOnDisconnect && member)
    await member
      .send(
        t(
          '📷 Du wurdest auf **{server}** aus **{channel}** getrennt, weil deine Kamera länger als {minutes} Min. aus war. Du kannst jederzeit wieder beitreten.',
          { server: state.guild.name, channel, minutes: Math.round((cfg.graceSeconds / 60) * 10) / 10 },
        ),
      )
      .catch(() => undefined);
}

async function check(ctx: BotContext, key: string, w: CamWatch): Promise<void> {
  const [guildId, userId] = key.split(':') as [string, string];
  const state = ctx.client.guilds.cache.get(guildId)?.voiceStates.cache.get(userId);
  const cfg = state ? await activeConfig(ctx, guildId) : null;
  if (!state || !cfg || !isSubject(state, cfg) || state.channel?.type !== ChannelType.GuildVoice) {
    watches.delete(key);
    return;
  }
  const step = nextStep(w, cfg, Date.now());
  if (step === 'wait') return;
  // Ohne Mitgliedsdaten sind Bots und ausgenommene Rollen nicht erkennbar – dann lieber nicht trennen
  if (!state.member) {
    const loaded = await state.guild.members.fetch(userId).catch(() => null);
    if (!loaded || !isSubject(state, cfg)) return;
  }
  await withLocale(ctx.settings.localeOf(guildId), async () => {
    if (step === 'warn') {
      w.warned = true;
      await warnMember(state, w, cfg).catch((err) =>
        ctx.logger.debug({ err, guildId }, 'CamOnly-Hinweis konnte nicht gesendet werden'),
      );
      return;
    }
    watches.delete(key);
    await disconnect(state, cfg).catch((err) => {
      // z. B. fehlende Berechtigung „Mitglieder verschieben“: nach einer weiteren Frist erneut versuchen
      ctx.logger.warn({ err, guildId, channelId: state.channelId }, 'CamOnly: Trennen fehlgeschlagen');
      watches.set(key, { since: Date.now(), warned: true });
    });
  });
}

let sweeping = false;
export async function startCamOnly(ctx: BotContext): Promise<void> {
  setInterval(() => {
    if (sweeping) return;
    sweeping = true;
    void Promise.all(
      [...watches].map(([key, w]) =>
        check(ctx, key, w).catch((err) => ctx.logger.warn({ err }, 'CamOnly-Prüfung fehlgeschlagen')),
      ),
    ).finally(() => {
      sweeping = false;
    });
  }, SWEEP_MS).unref();
  await reconcileCamOnly(ctx, '*');
}
