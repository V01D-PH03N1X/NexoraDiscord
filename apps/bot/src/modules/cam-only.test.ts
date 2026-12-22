import type { VoiceState } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
import { handleCamOnlyVoiceState, needsCamera, nextStep, startCamOnly, warnLeadMs } from './cam-only.js';

const CAM = '500000000000000001';
const OTHER = '500000000000000002';
const cfg = { channelIds: [CAM], graceSeconds: 300, warn: true, dmOnDisconnect: true, exemptRoleIds: ['r1'] };
const base = { channelId: CAM, selfVideo: false, isBot: false, roleIds: [] as string[] };

describe('CamOnly – Regeln', () => {
  it('betrifft nur Mitglieder ohne Kamera im CamOnly-Kanal', () => {
    expect(needsCamera(base, cfg)).toBe(true);
    expect(needsCamera({ ...base, selfVideo: true }, cfg)).toBe(false);
    expect(needsCamera({ ...base, channelId: OTHER }, cfg)).toBe(false);
    expect(needsCamera({ ...base, channelId: null }, cfg)).toBe(false);
    expect(needsCamera({ ...base, isBot: true }, cfg)).toBe(false);
    expect(needsCamera({ ...base, roleIds: ['r1'] }, cfg)).toBe(false);
  });
  it('warnt einmal vor Ablauf und trennt danach', () => {
    const w = { since: 0, warned: false };
    expect(nextStep(w, cfg, 200_000)).toBe('wait');
    expect(nextStep(w, cfg, 240_000)).toBe('warn');
    expect(nextStep({ ...w, warned: true }, cfg, 250_000)).toBe('wait');
    expect(nextStep(w, { ...cfg, warn: false }, 250_000)).toBe('wait');
    expect(nextStep(w, cfg, 300_000)).toBe('disconnect');
    expect(warnLeadMs(30)).toBe(15_000);
  });
});

describe('CamOnly – Ablauf', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('trennt nach 5 Minuten; Stummschalten setzt die Frist nicht zurück, Kamera an schon', async () => {
    const states = new Map<string, VoiceState>();
    const guild = { id: 'g', name: 'Server', voiceStates: { cache: states } };
    const send = vi.fn(async () => ({ delete: async () => undefined }));
    const mk = (id: string) => {
      const s = {
        id,
        guild,
        channelId: CAM as string | null,
        selfVideo: false,
        channel: { type: 2, name: 'Cam', send },
        member: { user: { bot: false }, roles: { cache: new Map() }, send: vi.fn(async () => undefined) },
        disconnect: vi.fn(async () => {
          s.channelId = null;
          states.delete(id);
        }),
      };
      states.set(id, s as unknown as VoiceState);
      return s;
    };
    const ctx = {
      client: { guilds: { cache: new Map([['g', guild]]) } },
      settings: {
        get: async () => ({ settings: { enabled: { camOnly: true }, configs: { camOnly: cfg } } }),
        localeOf: () => 'de',
      },
      logger: { warn: vi.fn(), debug: vi.fn() },
    } as unknown as BotContext;
    const a = mk('a'); // Kamera bleibt aus
    const b = mk('b'); // schaltet sie nach 4 Minuten kurz ein
    const event = (s: unknown) => handleCamOnlyVoiceState(ctx, s as VoiceState);

    await startCamOnly(ctx); // sitzt beim Start schon im Kanal
    await vi.advanceTimersByTimeAsync(4 * 60_000 - 10_000);
    await event(a); // z. B. stummgeschaltet
    b.selfVideo = true;
    await event(b);
    b.selfVideo = false;
    await event(b);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(a.disconnect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(a.disconnect).toHaveBeenCalledTimes(1);
    expect(a.member.send).toHaveBeenCalledTimes(1);
    expect(b.disconnect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(b.disconnect).toHaveBeenCalledTimes(1);
  });
});
