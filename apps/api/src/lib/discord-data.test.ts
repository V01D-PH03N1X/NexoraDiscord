import type { FastifyInstance } from 'fastify';
import RedisMock from 'ioredis-mock';
import { expect, it } from 'vitest';
import { getGuildChannels, refreshGuildData } from './discord-data.js';

it('lädt Kanäle erst nach dem Neuladen frisch von Discord, höchstens alle 5 Sekunden', async () => {
  const names = ['alt'];
  let requests = 0;
  const app = {
    deps: {
      redis: new RedisMock(),
      discord: {
        getChannels: async () => {
          requests++;
          return names.map((name, i) => ({ id: String(i), name, type: 0, position: i }));
        },
      },
    },
  } as unknown as FastifyInstance;
  const load = async () => (await getGuildChannels(app, '1')).map((c) => c.name);

  expect(await load()).toEqual(['alt']);
  names.push('neu');
  expect(await load()).toEqual(['alt']);
  await refreshGuildData(app, '1');
  expect(await load()).toEqual(['alt', 'neu']);
  await refreshGuildData(app, '1');
  await load();
  expect(requests).toBe(2);
});
