import Fastify, { type FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../lib/errors.js';
import { billingRoutes, handleStripeEvent } from './billing.js';

vi.mock('../lib/users.js', () => ({ assertGuildAccess: async () => undefined }));

/** Für Fakes ohne Nebenläufigkeit: führt die Transaktion direkt auf demselben Objekt aus. */
const withTransaction = <T extends object>(prisma: T) => ({
  ...prisma,
  $transaction: <R>(fn: (tx: T) => Promise<R>) => fn(prisma),
});

const PERIOD_END = 1_800_000_000;

/** Schickt ein Abo-Event durch die Verarbeitung und liefert die gespeicherten Werte. */
async function sync(cancel: { cancel_at: number | null; cancel_at_period_end: boolean }) {
  const saved: { create: object; update: object }[] = [];
  const app = {
    deps: {
      env: {},
      stripe: null,
      prisma: withTransaction({
        user: { findUnique: async () => ({ id: '1' }) },
        subscription: {
          upsert: async (args: { create: object; update: object }) => {
            saved.push(args);
            return { id: 'sub-row' };
          },
        },
        guildPremium: { findMany: async () => [], updateMany: async () => ({}) },
      }),
    },
  } as unknown as FastifyInstance;
  await handleStripeEvent(app, {
    type: 'customer.subscription.updated',
    data: {
      object: {
        id: 'sub_1',
        status: 'active',
        metadata: { userId: '1', tier: 'PREMIUM' },
        items: { data: [{ current_period_end: PERIOD_END, price: { id: 'price_1' } }] },
        ...cancel,
      },
    },
  } as unknown as Stripe.Event);
  expect(saved).toHaveLength(1);
  return saved[0]!;
}

describe('Kündigung von Stripe-Abos', () => {
  it.each([
    ['klassisch (cancel_at_period_end)', { cancel_at: PERIOD_END, cancel_at_period_end: true }, true],
    ['flexibel (nur cancel_at)', { cancel_at: PERIOD_END, cancel_at_period_end: false }, true],
    ['nicht gekündigt', { cancel_at: null, cancel_at_period_end: false }, false],
    ['erst nach weiterer Periode', { cancel_at: PERIOD_END + 86_400, cancel_at_period_end: false }, false],
  ])('%s', async (_name, cancel, expected) => {
    const { create, update } = await sync(cancel);
    expect(create).toMatchObject({ cancelAtPeriodEnd: expected });
    expect(update).toMatchObject({ cancelAtPeriodEnd: expected });
  });
});

describe('Tarifwechsel', () => {
  const subscription = (price: string) => ({
    id: 'sub_1',
    status: 'active',
    cancel_at: null,
    cancel_at_period_end: false,
    metadata: { userId: '1', tier: 'PREMIUM_PLUS' },
    items: { data: [{ current_period_end: PERIOD_END, price: { id: price } }] },
  });

  /** Drei zugewiesene Server; `current` ist der Stand bei Stripe, `event` der Inhalt des Webhooks. */
  async function change(current: string, event = current) {
    let guilds = ['a', 'b', 'c'].map((guildId) => ({ guildId, tier: 'PREMIUM_PLUS' }));
    const invalidated: string[] = [];
    const audited: string[] = [];
    const app = {
      deps: {
        env: { STRIPE_PRICE_PREMIUM_MONTHLY: 'price_premium', STRIPE_PRICE_PLUS_MONTHLY: 'price_plus' },
        stripe: { subscriptions: { retrieve: async () => subscription(current) } },
        redis: {
          del: async () => 1,
          publish: async (_channel: string, msg: string) => invalidated.push(JSON.parse(msg).guildId),
        },
        prisma: withTransaction({
          user: { findUnique: async () => ({ id: '1' }) },
          subscription: { upsert: async () => ({ id: 'sub-row' }) },
          auditLog: { create: async (a: { data: { guildId: string } }) => audited.push(a.data.guildId) },
          guildPremium: {
            findMany: async () => [...guilds],
            deleteMany: async (a: { where: { guildId: { in: string[] } } }) => {
              guilds = guilds.filter((g) => !a.where.guildId.in.includes(g.guildId));
            },
            updateMany: async (a: { data: { tier: string } }) => {
              guilds = guilds.map((g) => ({ ...g, tier: a.data.tier }));
            },
          },
        }),
      },
    } as unknown as FastifyInstance;
    await handleStripeEvent(app, {
      type: 'customer.subscription.updated',
      data: { object: subscription(event) },
    } as unknown as Stripe.Event);
    return { guilds, invalidated, audited };
  }

  it('gibt überzählige Server frei und stuft den verbleibenden um', async () => {
    const { guilds, invalidated, audited } = await change('price_premium');
    expect(guilds).toEqual([{ guildId: 'a', tier: 'PREMIUM' }]);
    expect(audited).toEqual(['b', 'c']);
    // Auch entfernte Server müssen ihre zwischengespeicherte Stufe verlieren
    expect(invalidated).toEqual(['a', 'b', 'c']);
  });

  it('behält alle Server, solange die Slots reichen', async () => {
    const { guilds, audited } = await change('price_plus');
    expect(guilds).toHaveLength(3);
    expect(audited).toEqual([]);
  });

  it('richtet sich nach dem aktuellen Stand, nicht nach einem verspäteten Event', async () => {
    const { guilds } = await change('price_premium', 'price_plus');
    expect(guilds).toEqual([{ guildId: 'a', tier: 'PREMIUM' }]);
  });
});

describe('Gleichzeitige Serverzuweisung', () => {
  /** Fake mit Zeilensperre: `SELECT … FOR UPDATE` wartet, bis die Transaktion davor beendet ist. */
  async function buildAssignApp(tier: 'PREMIUM' | 'PREMIUM_PLUS') {
    const assigned = new Map<string, { guildId: string; subscriptionId: string; expiresAt: null }>();
    const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
    let lock = Promise.resolve();
    const tables = {
      subscription: {
        findFirst: async () => {
          const guilds = [...assigned.values()];
          await tick();
          return { id: 'sub-row', tier, currentPeriodEnd: null, guilds };
        },
      },
      guild: { findUnique: async () => ({ id: 'g' }) },
      auditLog: { create: async () => ({}) },
      guildPremium: {
        findUnique: async (a: { where: { guildId: string } }) => assigned.get(a.where.guildId) ?? null,
        upsert: async (a: { create: { guildId: string; subscriptionId: string } }) => {
          await tick();
          assigned.set(a.create.guildId, { ...a.create, expiresAt: null });
        },
      },
    };
    const prisma = {
      ...tables,
      $transaction: async (fn: (tx: object) => Promise<unknown>) => {
        let release = () => {};
        const $queryRaw = async (sql: TemplateStringsArray) => {
          if (!sql.join('').includes('FOR UPDATE')) return;
          const previous = lock;
          lock = new Promise((resolve) => (release = resolve));
          await previous;
        };
        try {
          return await fn({ ...tables, $queryRaw });
        } finally {
          release();
        }
      },
    };
    const app = Fastify();
    app.decorate('deps', {
      env: { PUBLIC_DASHBOARD_URL: 'http://localhost:3000' },
      stripe: null,
      redis: { del: async () => 1, publish: async () => 1 },
      prisma,
    } as unknown as FastifyInstance['deps']);
    app.decorateRequest('session', null);
    app.addHook('onRequest', async (req) => {
      req.session = { userId: '1', csrf: 'x', createdAt: 0 } as NonNullable<typeof req.session>;
    });
    app.setErrorHandler(errorHandler);
    await app.register(billingRoutes);
    return { app, assigned };
  }

  it.each([
    ['PREMIUM', 1],
    ['PREMIUM_PLUS', 3],
  ] as const)('%s vergibt bei parallelen Anfragen höchstens %i Slots', async (tier, slots) => {
    const { app, assigned } = await buildAssignApp(tier);
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        app.inject({
          method: 'POST',
          url: '/assign',
          payload: { subscriptionId: 'sub-row', guildId: `20000000000000000${i}` },
        }),
      ),
    );
    await app.close();
    expect(assigned.size).toBe(slots);
    expect(responses.filter((res) => res.statusCode === 200)).toHaveLength(slots);
    expect(responses.filter((res) => res.json().error === 'NO_SLOTS')).toHaveLength(8 - slots);
  });
});

describe('Checkout', () => {
  it('verlangt die Zustimmung zum sofortigen Beginn und speichert sie am Abo', async () => {
    const created: Stripe.Checkout.SessionCreateParams[] = [];
    const app = Fastify();
    app.decorate('deps', {
      env: { PUBLIC_DASHBOARD_URL: 'http://localhost:3000', STRIPE_PRICE_PREMIUM_MONTHLY: 'price_1' },
      stripe: {
        checkout: {
          sessions: {
            create: async (p: Stripe.Checkout.SessionCreateParams) => {
              created.push(p);
              return { url: 'https://checkout.stripe.com/x' };
            },
          },
        },
      },
      prisma: { user: { findUniqueOrThrow: async () => ({ id: '1', stripeCustomerId: 'cus_1' }) } },
    } as unknown as FastifyInstance['deps']);
    app.decorateRequest('session', null);
    app.addHook('onRequest', async (req) => {
      req.session = { userId: '1', csrf: 'x', createdAt: 0 } as NonNullable<typeof req.session>;
    });
    app.setErrorHandler(errorHandler);
    await app.register(billingRoutes);
    const buy = (extra: object) =>
      app.inject({
        method: 'POST',
        url: '/checkout',
        payload: { tier: 'PREMIUM', interval: 'month', ...extra },
      });
    for (const extra of [{}, { startConsent: false }])
      expect((await buy(extra)).json().error).toBe('CONSENT_REQUIRED');
    expect(created).toHaveLength(0);
    expect((await buy({ startConsent: true })).statusCode).toBe(200);
    expect(Date.parse(String(created[0]!.subscription_data!.metadata!.startConsentAt))).toBeGreaterThan(0);
    await app.close();
  });
});
