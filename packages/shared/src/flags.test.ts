import { describe, expect, it } from 'vitest';
import { killSwitchKey, killedModules } from './flags.js';

describe('Notschalter (Feature-Flags)', () => {
  const G = '111111111111111111';
  it('globaler Notschalter gilt für alle Server', () => {
    expect(killedModules([{ key: 'disable.automod', enabled: true, guildIds: [] }], G)).toEqual(['automod']);
  });
  it('serverbezogen nur für eingetragene Server', () => {
    const flags = [{ key: killSwitchKey('tempChannels'), enabled: true, guildIds: ['222222222222222222'] }];
    expect(killedModules(flags, G)).toEqual([]);
    expect(killedModules(flags, '222222222222222222')).toEqual(['tempChannels']);
  });
  it('inaktive oder fremde Flags werden ignoriert', () => {
    expect(
      killedModules(
        [
          { key: 'disable.automod', enabled: false, guildIds: [] },
          { key: 'beta.irgendwas', enabled: true, guildIds: [] },
        ],
        G,
      ),
    ).toEqual([]);
  });
  it('Schlüssel ist kleingeschrieben (Admin-Regex erlaubt nur a–z)', () => {
    expect(killSwitchKey('tempChannels')).toBe('disable.tempchannels');
  });
});
