import { describe, expect, it } from 'vitest';
import { renderTagScript, safeMath, type TagContext } from './engine.js';

const ctx: TagContext = {
  user: {
    id: '123456789012345678',
    username: 'alice',
    displayName: 'Alice',
    avatarUrl: 'https://cdn/a.png',
    createdAt: new Date('2020-01-01'),
    roleIds: ['111111111111111111'],
  },
  guild: {
    id: '999999999999999999',
    name: 'Testserver',
    memberCount: 42,
    iconUrl: null,
    ownerId: '1',
    createdAt: new Date('2019-01-01'),
  },
  channel: { id: '555555555555555555', name: 'general' },
  args: ['foo', 'bar'],
  rng: () => 0,
};

const r = (t: string, c: Partial<TagContext> = {}) => renderTagScript(t, { ...ctx, ...c }).output;

describe('TagScript', () => {
  it('ersetzt Benutzer- und Servervariablen', () => {
    expect(r('Hi {user}, willkommen auf {server}! #{membercount}')).toBe(
      'Hi alice, willkommen auf Testserver! #42',
    );
    expect(r('{user(mention)} {user(id)}')).toBe('<@123456789012345678> 123456789012345678');
    expect(r('{channel(mention)}')).toBe('<#555555555555555555>');
  });

  it('gibt Variablen Vorrang vor später ergänzten Blöcken', () => {
    expect(r('{var(list):x}{list}')).toBe('x');
    expect(r('{var(break):x}{break} {break(1==2):y}')).toBe('x');
    expect(r('{var(list):x}{list(1):a~b}')).toBe('b');
  });

  it('lässt unbekannte Blöcke und normale Klammern stehen', () => {
    expect(r('{unbekannt} und {json: 1}')).toBe('{unbekannt} und {json: 1}');
    expect(r('\\{user\\}')).toBe('{user}');
  });

  it('unterstützt Argumente, Variablen und verschachtelte Blöcke', () => {
    expect(r('{args(2)} {args} {argcount}')).toBe('bar foo bar 2');
    expect(r('{var(x):{upper:{user}}}Hallo {x}')).toBe('Hallo ALICE');
  });

  it('berechnet sicher', () => {
    expect(r('{math:2+3*4}')).toBe('14');
    expect(r('{math:(2+3)*4^2}')).toBe('80');
    expect(r('{math:process.exit()}')).toBe('[Rechenfehler]');
    expect(() => safeMath('constructor')).toThrow();
  });

  it('wertet Bedingungen aus', () => {
    expect(r('{if({argcount}>1):viele|wenige}')).toBe('viele');
    expect(r('{if({args(1)}==bar):ja|nein}')).toBe('nein');
    expect(r('{and({argcount}==2|{user}==alice):ok|x}')).toBe('ok');
    expect(r('{or({argcount}==5|{user}==bob):ok|x}')).toBe('x');
  });

  it('wählt Zufallswerte über die injizierte RNG', () => {
    expect(r('{random:a~b~c}')).toBe('a');
    expect(r('{range:5-10}')).toBe('5');
  });

  it('neutralisiert @everyone', () => {
    expect(r('@everyone hallo')).toBe('@​everyone hallo');
  });

  it('setzt Aktionen und Rollenbedingungen', () => {
    const res = renderTagScript('{dm}{delete}{require(222222222222222222):Keine Rechte}x', ctx);
    expect(res.actions.dm).toBe(true);
    expect(res.actions.deleteTrigger).toBe(true);
    expect(res.blocked).toBe(true);
    expect(res.blockedMessage).toBe('Keine Rechte');
    expect(renderTagScript('{require(111111111111111111)}ok', ctx).blocked).toBe(false);
  });

  it('bricht bei zu vielen Schritten ab', () => {
    const tpl = '{user}'.repeat(50);
    const res = renderTagScript(tpl, ctx, { maxSteps: 10 });
    expect(res.output).toContain('TagScript-Fehler');
  });

  it('zählt Schritte auch in verschachtelten Bedingungen', () => {
    const tpl = '{if(1==1):' + '{user}'.repeat(30) + '|x}';
    expect(renderTagScript(tpl, ctx, { maxSteps: 10 }).output).toContain('TagScript-Fehler');
  });

  it('begrenzt die Ausgabelänge', () => {
    const res = renderTagScript('{var(a):xxxxxxxxxx}' + '{a}'.repeat(100), ctx, { maxOutput: 50 });
    expect(res.output).toContain('TagScript-Fehler');
  });
});
