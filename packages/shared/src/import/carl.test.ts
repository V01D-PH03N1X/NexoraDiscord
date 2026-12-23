import { describe, expect, it } from 'vitest';
import { totalXpForLevel, xpForNextLevel } from '../levels.js';
import { renderTagScript, type TagContext } from '../tagscript/engine.js';
import {
  CARL_LEVEL_CURVE,
  convertCarlTagScript,
  decodeCarlLogCode,
  guessReactionRoles,
  mergeLogRoutes,
  parseLevelLines,
  parseReactionRoleOverview,
  unescapeCarlMarkdown,
} from './carl.js';

const COOL = '111111111111111111';
const STAFF = '222222222222222222';
const BOTS = '333333333333333333';
const refs = {
  roles: [
    { id: COOL, name: 'Cool kids' },
    { id: STAFF, name: 'Staff' },
  ],
  channels: [{ id: BOTS, name: 'bots' }],
};
const ctx: TagContext = {
  user: {
    id: '123456789012345678',
    username: 'alice',
    displayName: 'Alice W.',
    avatarUrl: 'https://cdn/a.png',
    createdAt: new Date('2020-01-01'),
    roleIds: [STAFF],
  },
  guild: {
    id: '999999999999999999',
    name: 'Testserver',
    memberCount: 42,
    iconUrl: null,
    ownerId: '1',
    createdAt: new Date('2019-01-01'),
  },
  args: ['50', 'tacos', 'please'],
  rng: () => 0,
};
const conv = (s: string) => convertCarlTagScript(s, { refs });
const run = (s: string, c: Partial<TagContext> = {}) => {
  const r = conv(s);
  expect(r.unsupported).toEqual([]);
  expect(r.unresolved).toEqual([]);
  return renderTagScript(r.output, { ...ctx, ...c });
};

describe('Carl-bot: TagScript', () => {
  it('überträgt Variablen und Objekte mit gleicher Ausgabe', () => {
    expect(run('Hi {user} ({user(name)}) {mention}, {members} auf {server}').output).toBe(
      'Hi Alice W. (alice) <@123456789012345678>, 42 auf Testserver',
    );
    expect(run('{1}|{args(2+)}|{message}').output).toBe('50|tacos please|50 tacos please');
  });

  it('überträgt Beispiele aus der Carl-bot-Doku', () => {
    const tacos = '{all({1}>0|{1}<=100):You ate {1} tacos.|You must input a number between 1 and 100}';
    expect(run(tacos).output).toBe('You ate 50 tacos.');
    expect(run(tacos, { args: ['500'] }).output).toBe('You must input a number between 1 and 100');
    expect(run('{break({1}==):Fehlt.}Text', { args: [] }).output).toBe('Fehlt.');
    expect(run('{break({1}==):Fehlt.}Text').output).toBe('Text');
    expect(run('{list(3):Apples~Bananas~Pears~Grapes~Oranges}').output).toBe('Grapes');
    expect(run('{cycle(11):Apples,Bananas,Pears,Grapes,Oranges}').output).toBe('Bananas');
    expect(run('{ord:101} {ord:22} {ord:3} {ord:456} {ord:11}').output).toBe('101st 22nd 3rd 456th 11th');
    expect(run('{join(_):hello friends}{replace(oo,ee):Goose}').output).toBe('hello_friendsGeese');
    expect(run(`{if({contains(${STAFF}):{user(roleids)}}==true):ja|nein}`).output).toBe('ja');
    expect(run('{rand:Hello, how are you?~Howdy}').output).toBe('Hello, how are you?');
    expect(run('{=(rand.color):x}{=(time):y}{rand.color}{time}').output).toBe('xy');
    expect(run('{5050:Glück}').output).toBe('Glück');
    expect(run('{50:Glück}', { rng: () => 0.9 }).output).toBe('');
  });

  it('behält Zugriffsbeschränkungen bei ({require}/{blacklist})', () => {
    const t = "{require(you're not cool enough):Cool kids}Geheim";
    const denied = run(t);
    expect(denied.blocked).toBe(true);
    expect(denied.blockedMessage).toBe("you're not cool enough");
    expect(run(t, { user: { ...ctx.user, roleIds: [COOL] } })).toMatchObject({
      blocked: false,
      output: 'Geheim',
    });
    expect(run('{blacklist:Staff}Nein').blocked).toBe(true);
    const both = conv(`{require:<@&${COOL}>,#bots}x`);
    expect(both.allowedChannelIds).toEqual([BOTS]);
    expect(both.output).toBe(`{require(${COOL})}x`);
    expect(conv('{blacklist:bots}x').deniedChannelIds).toEqual([BOTS]);
  });

  it('meldet unbekannte Rollen und bedingte Beschränkungen, statt sie zu verlieren', () => {
    expect(conv('{require:Gelöschte Rolle}x').unresolved).toEqual(['Gelöschte Rolle']);
    expect(conv('{if(1==1):{require:Staff}}').unsupported).toHaveLength(1);
  });

  it('meldet alles, was sich nicht sicher übertragen lässt', () => {
    for (const s of [
      '{cmd:role add {user(id)} Staff}',
      '{cmdAdmin:role add {user(id)} Staff}',
      '{=():}{{if(1==1):cmd:ping}}',
      '{embed(title):Hi}',
      '{args(0)}',
      '{args(2):.}',
      '{random:4|a,2|b}',
      '{#(seed):a,b}',
      '{math:round(7.8)}',
      '{user(color)}',
      '{strf:%A}',
      '{msg{1}}',
    ])
      expect(conv(s).unsupported, s).not.toEqual([]);
  });

  it('macht aus reinem Text keine Yukora-Aktionen', () => {
    const r = run(`{addrole(${COOL})} {hallo}`);
    expect(r.actions.addRoleIds).toEqual([]);
    expect(r.output).toBe(`{addrole(${COOL})} {hallo}`);
  });

  it('{silent} verschluckt die Antwort nicht', () => {
    const r = run('{silent}{delete}Hallo');
    expect(r.output).toBe('Hallo');
    expect(r.actions).toMatchObject({ silent: false, deleteTrigger: true });
  });

  it('löst Weiterleitung und Reaktionen auf', () => {
    const r = run('{redirect:bots}{reactu: 😀 👍}x');
    expect(r.actions).toMatchObject({ redirectChannelId: BOTS, reactions: ['😀', '👍'] });
  });

  it('entfernt Markdown-Escapes aus „tag raw“', () => {
    expect(unescapeCarlMarkdown('\\*\\*fett\\*\\* {if(1==1):a\\|b}')).toBe('**fett** {if(1==1):a|b}');
  });
});

describe('Carl-bot: Logging', () => {
  it('liest den Zahlencode', () => {
    expect(decodeCarlLogCode('3')?.events.message).toEqual(['messageDelete', 'messageEdit']);
    const all = decodeCarlLogCode(' 134217727 ')!;
    expect(all.events.voice).toEqual(['voiceJoin', 'voiceMove', 'voiceLeave']);
    expect(all.unsupported).toEqual([]);
    expect(all.events.member).toEqual(expect.arrayContaining(['memberTimeout', 'memberTimeoutRemove']));
    expect(all.events.server).toEqual(
      expect.arrayContaining(['emojiUpdate', 'threadCreate', 'threadUpdate', 'threadDelete']),
    );
    // „default“ laut Doku: Nachrichten, Mitglieder, Beitritte
    const def = decodeCarlLogCode('1023')!;
    expect([def.events.server, def.events.voice, def.unsupported]).toEqual([[], [], []]);
    for (const bad of ['', 'abc', '-1', '1.5', '999999999']) expect(decodeCarlLogCode(bad)).toBeNull();
  });

  it('ergänzt vorhandene Kanäle', () => {
    const { events } = decodeCarlLogCode('259')!;
    expect(
      mergeLogRoutes([{ channelId: 'a', events: ['messageEdit'] }], events, { message: 'a', join: 'b' }),
    ).toEqual([
      { channelId: 'a', events: ['messageEdit', 'messageDelete'] },
      { channelId: 'b', events: ['memberJoin'] },
    ]);
  });
});

describe('Carl-bot: Level', () => {
  it('nutzt exakt dieselbe Kurve (5n² + 50n + 100)', () => {
    for (let n = 0; n < 200; n++) expect(xpForNextLevel(n, CARL_LEVEL_CURVE)).toBe(5 * n * n + 50 * n + 100);
    expect(totalXpForLevel(2, CARL_LEVEL_CURVE)).toBe(255);
  });

  it('liest Zeilen und rät nicht bei unklaren Werten', () => {
    const id = '123456789012345678';
    const rows = parseLevelLines(
      [
        `<@${id}>; 12.345 XP`,
        `${id} Level 7`,
        `${id}; 500`,
        'Alice; Level 3',
        `${id}; 1.2k XP`,
        'Quatsch',
      ].join('\n'),
    );
    expect(rows[0]).toMatchObject({ userId: id, xp: 12345 });
    expect(rows[1]).toMatchObject({ userId: id, level: 7 });
    expect(rows[2]).toMatchObject({ userId: id, xp: 500 });
    expect(rows[3]).toMatchObject({ name: 'Alice', level: 3 });
    expect(rows[4]!.xp).toBeUndefined();
    expect(rows[5]!.xp ?? rows[5]!.level).toBeUndefined();
  });
});

describe('Carl-bot: Reaction Roles', () => {
  it('erkennt Rollen nur bei eindeutiger Zuordnung', () => {
    const text = `Wähle:\n👍 : <@&${COOL}>\n🎮 - **Staff**\n🍕 🍔 Staff`;
    expect(guessReactionRoles(text, ['👍', '🎮', '🍕', '🍔'], refs.roles)).toEqual({
      '👍': COOL,
      '🎮': STAFF,
      '🍕': null,
      '🍔': null,
    });
  });
});

describe('Ausgaben von Carl-bot', () => {
  it('liest /reactionrole show', () => {
    const text = [
      'Reaction roles',
      '1580644514215764019',
      `<:valorant:1580000000000000001> <@&${COOL}>`,
      `🎮 <@&${STAFF}>`,
      '**1580655310551523481**',
      `♂️ <@&${COOL}>`,
      '/reactionrole show <msg_id> for more information about a specific message.',
    ].join('\n');
    expect(parseReactionRoleOverview(text)).toEqual([
      {
        messageId: '1580644514215764019',
        options: [
          { emoji: '<:valorant:1580000000000000001>', roleId: COOL },
          { emoji: '🎮', roleId: STAFF },
        ],
      },
      { messageId: '1580655310551523481', options: [{ emoji: '♂️', roleId: COOL }] },
    ]);
    // Eine normale Rollen-Nachricht ist keine Übersicht
    expect(parseReactionRoleOverview(`🎮 : <@&${COOL}>`)).toEqual([]);
  });

  it('liest /level leaderboard', () => {
    expect(parseLevelLines('1. <@123456789012345678> 25xp lvl 0')).toMatchObject([
      { userId: '123456789012345678', xp: 25 },
    ]);
  });
});
