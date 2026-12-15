import { OverwriteType, PermissionFlagsBits as P, type Guild } from 'discord.js';
import { describe, expect, it } from 'vitest';
import {
  buildOverwrites,
  buildWaitingRoomOverwrites,
  sanitizeChannelName,
  TempVoiceError,
} from './temp-voice.js';

const EVERYONE = '100000000000000000';
const MOD_ROLE = '100000000000000001';
const OWNER = '200000000000000000';
const FRIEND = '200000000000000001';
const TROLL = '200000000000000002';
const BOT = '300000000000000000';
const CATEGORY = '400000000000000000';

/** Minimaler Guild-Ersatz: Kategorie erlaubt der Mod-Rolle Sehen und Verbinden. */
function fakeGuild(): Guild {
  const category = {
    permissionOverwrites: {
      cache: new Map([
        [
          MOD_ROLE,
          {
            id: MOD_ROLE,
            type: OverwriteType.Role,
            allow: { bitfield: P.ViewChannel | P.Connect },
            deny: { bitfield: 0n },
          },
        ],
      ]),
    },
  };
  return {
    roles: { everyone: { id: EVERYONE } },
    channels: { cache: new Map([[CATEGORY, category]]) },
  } as unknown as Guild;
}

type Ow = { id: string; type: OverwriteType; allow: bigint; deny: bigint };
const byId = (list: unknown[]) => new Map((list as Ow[]).map((o) => [o.id, o]));
const base = {
  ownerId: OWNER,
  locked: false,
  hidden: false,
  trustedIds: [] as string[],
  blockedIds: [] as string[],
};
const opts = { parentId: CATEGORY, ownerCanManage: false, botId: BOT };

describe('Temp Voice – Kanalrechte', () => {
  it('übernimmt die Kategorie-Rechte und lässt offene Kanäle unverändert', () => {
    const o = byId(buildOverwrites(fakeGuild(), base, opts));
    expect(o.get(MOD_ROLE)?.allow).toBe(P.ViewChannel | P.Connect);
    expect(o.has(EVERYONE)).toBe(false);
    expect(o.get(OWNER)!.allow & P.Connect).toBe(P.Connect);
    expect(o.get(BOT)!.allow & P.ManageChannels).toBe(P.ManageChannels);
  });

  it('Sperre verweigert @everyone das Verbinden und entzieht es auch Kategorie-Rollen', () => {
    const o = byId(buildOverwrites(fakeGuild(), { ...base, locked: true, trustedIds: [FRIEND] }, opts));
    expect(o.get(EVERYONE)!.deny & P.Connect).toBe(P.Connect);
    expect(o.get(EVERYONE)!.deny & P.ViewChannel).toBe(0n);
    expect(o.get(MOD_ROLE)!.allow & P.Connect).toBe(0n);
    expect(o.get(MOD_ROLE)!.allow & P.ViewChannel).toBe(P.ViewChannel);
    expect(o.get(FRIEND)!.allow & P.Connect).toBe(P.Connect);
  });

  it('Verstecken verweigert das Sehen; Blockierte können weder sehen noch verbinden', () => {
    const o = byId(buildOverwrites(fakeGuild(), { ...base, hidden: true, blockedIds: [TROLL] }, opts));
    expect(o.get(EVERYONE)!.deny & P.ViewChannel).toBe(P.ViewChannel);
    expect(o.get(TROLL)!.deny).toBe(P.ViewChannel | P.Connect);
    expect(o.get(OWNER)!.allow & P.ViewChannel).toBe(P.ViewChannel);
  });

  it('Besitzer-Rechte nur, wenn im Generator aktiviert', () => {
    const without = byId(buildOverwrites(fakeGuild(), base, opts));
    const withManage = byId(buildOverwrites(fakeGuild(), base, { ...opts, ownerCanManage: true }));
    expect(without.get(OWNER)!.allow & P.ManageChannels).toBe(0n);
    expect(withManage.get(OWNER)!.allow & P.ManageChannels).toBe(P.ManageChannels);
  });

  it('prüft Kanalnamen', () => {
    expect(sanitizeChannelName('  Mein\n Kanal  ', [])).toBe('Mein Kanal');
    expect(() => sanitizeChannelName('   ', [])).toThrow(TempVoiceError);
    expect(() => sanitizeChannelName('Böses WORT hier', ['wort'])).toThrow(TempVoiceError);
    expect(sanitizeChannelName('x'.repeat(150), []).length).toBe(100);
  });
});

describe('Temp Voice – Warteraum', () => {
  it('Warteraum: alle dürfen beitreten, niemand sprechen; Blockierte bleiben draußen', () => {
    const o = byId(
      buildWaitingRoomOverwrites(
        fakeGuild(),
        { ownerId: OWNER, blockedIds: [TROLL] },
        { parentId: CATEGORY, botId: BOT },
      ),
    );
    expect(o.get(EVERYONE)!.deny & P.Speak).toBe(P.Speak);
    expect(o.get(EVERYONE)!.deny & P.Connect).toBe(0n);
    expect(o.get(MOD_ROLE)!.allow & P.Connect).toBe(P.Connect);
    expect(o.get(TROLL)!.deny & P.Connect).toBe(P.Connect);
    expect(o.get(BOT)!.allow & P.MoveMembers).toBe(P.MoveMembers);
  });
});
