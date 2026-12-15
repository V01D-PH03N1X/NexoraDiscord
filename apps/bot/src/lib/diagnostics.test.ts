import { PermissionsBitField } from 'discord.js';
import { describe, expect, it } from 'vitest';
import {
  highestRolePosition,
  memberPermissions,
  missingPermissions,
  privilegedIntents,
} from './diagnostics.js';

const G = '100000000000000000';
const BOT = '300000000000000000';
const F = PermissionsBitField.Flags;

describe('Diagnose', () => {
  it('erkennt privilegierte Intents (auch die „Limited“-Varianten)', () => {
    expect(privilegedIntents(0)).toEqual({ members: false, messageContent: false });
    expect(privilegedIntents((1 << 14) | (1 << 19))).toEqual({ members: true, messageContent: true });
  });
  it('berechnet Rechte aus @everyone und eigenen Rollen', () => {
    const roles = [
      { id: G, permissions: String(F.ViewChannel | F.SendMessages) },
      { id: 'r1', permissions: String(F.ManageRoles) },
      { id: 'r2', permissions: String(F.BanMembers) },
    ];
    const p = memberPermissions(G, 'owner', BOT, ['r1'], roles);
    expect(p & F.ManageRoles).toBe(F.ManageRoles);
    expect(p & F.BanMembers).toBe(0n);
    expect(missingPermissions(p)).toContain('BanMembers');
  });
  it('Administrator deckt alles ab', () => {
    const p = memberPermissions(G, 'owner', BOT, ['a'], [{ id: 'a', permissions: String(F.Administrator) }]);
    expect(missingPermissions(p)).toEqual([]);
  });
  it('höchste Rollenposition', () => {
    expect(
      highestRolePosition(
        ['a', 'b'],
        [
          { id: 'a', position: 3 },
          { id: 'b', position: 7 },
          { id: 'c', position: 9 },
        ],
      ),
    ).toBe(7);
  });
});
