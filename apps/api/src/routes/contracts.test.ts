import '../lib/i18n.js';
import Fastify, { type FastifyInstance } from 'fastify';
import RedisMock from 'ioredis-mock';
import type Stripe from 'stripe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handlePortalChange,
  sendContractConfirmation,
  settleSubscription,
  sweepDeclarations,
} from '../lib/contracts.js';
import { errorHandler } from '../lib/errors.js';
import { MailError, createMailer, type Mail } from '../lib/mailer.js';
import { addMonths, ordinaryEnd } from '../lib/refunds.js';
import { contractRoutes } from './contracts.js';

const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
type Row = Record<string, unknown> & { id: string; status: string; endsAt: Date | null; createdAt: Date };

interface Invoice {
  id: string;
  created: number;
  status: string;
  amount_paid: number;
  lines: { has_more: boolean; data: object[] };
}

/** Stripe-Nachbau mit Zahlungen, der Idempotenz-Schlüssel und Erstattungsgrenzen wie das Original prüft. */
function fakeStripe(opts: {
  interval: 'month' | 'year';
  start: number;
  periodStart: number;
  amounts?: number[];
}) {
  const periodEnd = addMonths(opts.periodStart, opts.interval === 'year' ? 12 : 1);
  const sub = {
    id: 'sub_1',
    customer: 'cus_1',
    metadata: { tier: 'PREMIUM' } as Record<string, string>,
    status: 'active',
    start_date: opts.start,
    billing_cycle_anchor: opts.start,
    cancel_at: null as number | null,
    cancel_at_period_end: false,
    ended_at: null as number | null,
    items: { data: [{ current_period_end: periodEnd, price: { recurring: { interval: opts.interval } } }] },
  };
  const amounts = opts.amounts ?? [4999];
  const invoices: Invoice[] = amounts.map((amount, i) => ({
    id: `in_${i}`,
    created: opts.periodStart + i,
    status: 'paid',
    amount_paid: amount,
    lines: {
      has_more: false,
      data: [
        { amount, period: { start: opts.periodStart, end: periodEnd }, discount_amounts: [], taxes: [] },
      ],
    },
  }));
  const refunds: { payment_intent: string; amount: number; metadata: object; status: string }[] = [];
  const keys = new Map<string, string>();
  const refundedOf = (pi: string) =>
    refunds.filter((r) => r.payment_intent === pi).reduce((s, r) => s + r.amount, 0);
  const calls: string[] = [];
  const state = { updateKey: '', fail: false, calls, refunds, sub, invoices, periodEnd };
  const guard = (name: string) => {
    calls.push(name);
    if (state.fail) throw new Error('Stripe nicht erreichbar');
  };
  const stripe = {
    customers: {
      retrieve: async () => {
        guard('customers.retrieve');
        return { id: 'cus_1', email: 'Kunde@example.com', name: 'kunde' };
      },
    },
    subscriptions: {
      retrieve: async () => {
        guard('subscriptions.retrieve');
        return structuredClone(sub);
      },
      update: async (
        _id: string,
        data: { cancel_at?: number; cancel_at_period_end?: boolean },
        o: { idempotencyKey: string },
      ) => {
        guard('subscriptions.update');
        state.updateKey = o.idempotencyKey;
        Object.assign(sub, data);
      },
      cancel: async () => {
        guard('subscriptions.cancel');
        Object.assign(sub, { status: 'canceled', ended_at: now() });
      },
    },
    invoices: {
      list: (p: { status: string }) => {
        guard('invoices.list');
        const data = invoices.filter((i) => i.status === p.status);
        return Object.assign(Promise.resolve({ data }), { autoPagingToArray: async () => [...data] });
      },
      voidInvoice: async (id: string) => {
        invoices.find((i) => i.id === id)!.status = 'void';
      },
    },
    invoicePayments: {
      list: async (p: { invoice: string }) => ({
        data: [{ payment: { type: 'payment_intent', payment_intent: `pi_${p.invoice}` } }],
      }),
    },
    paymentIntents: {
      retrieve: async (id: string) => ({
        latest_charge: {
          id: `ch_${id}`,
          amount_captured: invoices.find((i) => `pi_${i.id}` === id)!.amount_paid,
          amount_refunded: refundedOf(id),
        },
      }),
    },
    refunds: {
      list: async (p: { payment_intent: string }) => ({
        data: refunds.filter((r) => r.payment_intent === p.payment_intent),
      }),
      create: async (
        p: { payment_intent: string; amount: number; metadata: object },
        o: { idempotencyKey: string },
      ) => {
        guard('refunds.create');
        const body = JSON.stringify(p);
        const seen = keys.get(o.idempotencyKey);
        if (seen === body) return;
        if (seen) throw new Error('idempotency_error');
        const paid = invoices.find((i) => `pi_${i.id}` === p.payment_intent)!.amount_paid;
        if (p.amount > paid - refundedOf(p.payment_intent)) throw new Error('zu viel erstattet');
        keys.set(o.idempotencyKey, body);
        refunds.push({ ...p, status: 'succeeded' });
      },
    },
  };
  return { stripe: stripe as unknown as Stripe, state };
}

const matches = (row: Record<string, unknown>, where: Record<string, unknown>): boolean =>
  Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Record<string, unknown>[]).some((c) => matches(row, c));
    const v = row[key] ?? null;
    if (cond === null || typeof cond !== 'object') return v === cond;
    const c = cond as { in?: unknown[]; lt?: Date; gt?: Date; gte?: Date; not?: null };
    if (c.in) return c.in.includes(v);
    if ('not' in c) return v !== null;
    if (v === null) return false;
    if (c.lt) return (v as Date) < c.lt;
    if (c.gt) return (v as Date) > c.gt;
    return (v as Date) >= c.gte!;
  });

const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function setup(opts: Parameters<typeof fakeStripe>[0], userId: string | null = '1') {
  const { stripe, state } = fakeStripe(opts);
  const rows: Row[] = [];
  const mails: Mail[] = [];
  const mail = { error: null as Error | null };
  const subscription = {
    id: 'row_1',
    userId: '1',
    provider: 'stripe',
    tier: 'PREMIUM',
    interval: opts.interval,
    status: 'ACTIVE',
    stripeSubscriptionId: 'sub_1',
    createdAt: new Date(opts.start * 1000),
  };
  const app = Fastify();
  apps.push(app);
  app.decorate('deps', {
    env: {
      PUBLIC_DASHBOARD_URL: 'https://yukora.example',
      SESSION_SECRET: 'x'.repeat(32),
      LEGAL_CONTACT_EMAIL: 'betreiber@example.com',
    },
    stripe,
    redis: new RedisMock(),
    mailer: {
      send: async (m: Mail) => {
        if (mail.error) throw mail.error;
        mails.push(m);
      },
    },
    prisma: {
      user: {
        findFirst: async (a: { where: { OR: [{ id: string }, { username: { equals: string } }] } }) =>
          a.where.OR[1].username.equals === 'kunde' ? { id: '1', stripeCustomerId: 'cus_1' } : null,
      },
      subscription: {
        findFirst: async (a: { where: { id: string; userId: string } }) =>
          a.where.id === subscription.id && a.where.userId === subscription.userId ? subscription : null,
        findMany: async (a: { where: Record<string, unknown> }) =>
          [subscription].filter((s) => matches(s, a.where)),
      },
      contractDeclaration: {
        create: async (a: { data: object }) => {
          const row = {
            status: 'PENDING',
            approved: false,
            endsAt: null,
            refundCents: null,
            receiptSentAt: null,
            outcomeSentAt: null,
            claimedAt: null,
            createdAt: new Date(),
            ...a.data,
            id: `d${rows.length}`,
          } as unknown as Row;
          rows.push(row);
          return { ...row };
        },
        findUnique: async (a: { where: { id: string } }) => ({ ...rows.find((r) => r.id === a.where.id)! }),
        findUniqueOrThrow: async (a: { where: { id: string } }) => ({
          ...rows.find((r) => r.id === a.where.id)!,
        }),
        findMany: async (a: { where: Record<string, unknown> }) =>
          rows.filter((r) => matches(r, a.where)).map((r) => ({ ...r })),
        update: async (a: { where: { id: string }; data: object }) => ({
          ...Object.assign(
            rows.find((r) => r.id === a.where.id)!,
            a.data,
          ),
        }),
        updateMany: async (a: { where: Record<string, unknown>; data: object }) => {
          const hit = rows.filter((r) => matches(r, a.where));
          hit.forEach((r) => Object.assign(r, a.data));
          return { count: hit.length };
        },
      },
    },
  } as unknown as FastifyInstance['deps']);
  app.decorateRequest('session', null);
  app.addHook('onRequest', async (req) => {
    req.session = userId ? ({ userId, csrf: 'x', createdAt: 0 } as typeof req.session) : null;
  });
  app.setErrorHandler(errorHandler);
  await app.register(contractRoutes);
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  const me = { name: 'Kim Kunde', email: 'kunde@example.com' };
  return {
    app,
    state,
    rows,
    mails,
    mail,
    own: (kind: string, extra: object = {}) => post(`/${kind}`, { ...me, subscriptionId: 'row_1', ...extra }),
    anon: (kind: string, extra: object = {}) =>
      post(`/${kind}`, { ...me, discord: '@kunde', plan: `premium-${opts.interval}`, ...extra }),
    post,
    /** Abo zum Zeitpunkt `at` enden lassen, wie es Stripe tut */
    end: (at: number) => Object.assign(state.sub, { status: 'canceled', ended_at: at }),
  };
}

const firstYear = () => ({
  interval: 'year' as const,
  start: now() - 90 * DAY,
  periodStart: now() - 90 * DAY,
});
const secondYear = () => {
  const periodStart = now() - 90 * DAY;
  return { interval: 'year' as const, start: addMonths(periodStart, -12), periodStart };
};

describe('Kündigung', () => {
  it('beendet Monatsabo und erstes Jahr zum Ende der bezahlten Zeit', async () => {
    for (const opts of [
      { interval: 'month' as const, start: now() - DAY, periodStart: now() - DAY },
      firstYear(),
    ]) {
      const c = await setup(opts);
      const res = await c.own('cancel');
      expect(res.json()).toMatchObject({ status: 'SCHEDULED', mail: true });
      expect(c.state.sub).toMatchObject({ cancel_at_period_end: true, cancel_at: null });
      expect(c.rows[0]!.endsAt!.getTime() / 1000).toBe(c.state.periodEnd);
      expect(c.mails).toHaveLength(1);
      expect(c.mails[0]).toMatchObject({ to: 'kunde@example.com' });
      expect(c.mails[0]!.text).toMatch(/Kim Kunde[\s\S]*eingegangen am[\s\S]*Dein Vertrag endet am/);
    }
  });

  it('erstattet ab dem zweiten Jahr den Rest, aber erst nach dem Ende und nur einmal', async () => {
    const c = await setup(secondYear());
    await c.own('cancel');
    const end = c.state.sub.cancel_at!;
    expect(end).toBe(addMonths(Math.floor(c.rows[0]!.createdAt.getTime() / 1000), 1));
    expect(c.state.refunds).toHaveLength(0);

    c.end(end);
    await Promise.all([settleSubscription(c.app, 'sub_1'), settleSubscription(c.app, 'sub_1')]);
    await settleSubscription(c.app, 'sub_1');
    const period = c.state.periodEnd - c.state.invoices[0]!.created;
    const expected = Math.round((4999 * (c.state.periodEnd - end)) / period);
    expect(c.state.refunds.map((r) => r.amount)).toEqual([expected]);
    expect(c.rows[0]).toMatchObject({ status: 'DONE', refundCents: expected });
  });

  it('erstattet bei doppelter Kündigung nicht doppelt', async () => {
    const c = await setup(secondYear());
    await c.own('cancel');
    await c.own('cancel');
    c.end(c.state.sub.cancel_at!);
    await settleSubscription(c.app, 'sub_1');
    expect(c.state.refunds).toHaveLength(1);
    expect(c.rows.map((r) => r.status)).toEqual(['DONE', 'DONE']);
  });

  it('erstattet nichts, wenn das Abo fortgesetzt wurde oder nichts bezahlt war', async () => {
    const resumed = await setup(secondYear());
    await resumed.own('cancel');
    Object.assign(resumed.state.sub, { cancel_at: null, cancel_at_period_end: false });
    await settleSubscription(resumed.app, 'sub_1');
    expect(resumed.state.refunds).toHaveLength(0);
    expect(resumed.rows[0]!.status).toBe('DONE');

    const free = await setup({ ...secondYear(), amounts: [0] });
    await free.own('cancel');
    free.end(free.state.sub.cancel_at!);
    await settleSubscription(free.app, 'sub_1');
    expect(free.state.refunds).toHaveLength(0);
  });

  it('außerordentlich: verlangt einen Grund, kündigt ordentlich vor und informiert den Betreiber', async () => {
    const c = await setup(firstYear());
    expect((await c.own('cancel', { extraordinary: true })).statusCode).toBe(400);
    const res = await c.own('cancel', { extraordinary: true, reason: 'Funktion fehlt' });
    expect(res.json().status).toBe('REVIEW');
    expect(c.state.sub.cancel_at_period_end).toBe(true);
    expect(c.state.refunds).toHaveLength(0);
    expect(c.mails.map((m) => m.to).sort()).toEqual(['betreiber@example.com', 'kunde@example.com']);
  });

  it('nimmt einen späteren Wunschtermin zum nächsten Periodenende', () => {
    const start = Date.UTC(2026, 0, 31) / 1000;
    const sub = {
      start_date: start,
      billing_cycle_anchor: start,
      items: {
        data: [
          { current_period_end: Date.UTC(2026, 1, 28) / 1000, price: { recurring: { interval: 'month' } } },
        ],
      },
    } as unknown as Stripe.Subscription;
    const received = Date.UTC(2026, 1, 10) / 1000;
    expect(ordinaryEnd(sub, received, Date.UTC(2026, 1, 1) / 1000)).toBe(Date.UTC(2026, 1, 28) / 1000);
    expect(ordinaryEnd(sub, received, Date.UTC(2026, 2, 15) / 1000)).toBe(Date.UTC(2026, 2, 31) / 1000);
  });
});

describe('Kundenportal', () => {
  type Ctx = Awaited<ReturnType<typeof setup>>;
  /** Änderung bei Stripe samt Webhook; `key` ist der Idempotenz-Schlüssel des Auslösers. */
  const portal = async (c: Ctx, change: object, key: string | null = null) => {
    const before = {
      cancel_at: c.state.sub.cancel_at,
      cancel_at_period_end: c.state.sub.cancel_at_period_end,
    };
    Object.assign(c.state.sub, change);
    await webhook(c, before, key);
  };
  const webhook = (c: Ctx, previous_attributes: object, key: string | null) =>
    handlePortalChange(
      c.app,
      {
        id: 'evt_1',
        created: now(),
        request: { id: null, idempotency_key: key },
        data: { previous_attributes },
      } as unknown as Stripe.CustomerSubscriptionUpdatedEvent,
      structuredClone(c.state.sub) as unknown as Stripe.Subscription,
    );
  const cancelInPortal = { cancel_at_period_end: true };
  const resume = { cancel_at: null, cancel_at_period_end: false };

  it('bestätigt die Kündigung; ab dem zweiten Jahr mit Hinweis auf das frühere Ende', async () => {
    const first = await setup(firstYear());
    await portal(first, cancelInPortal);
    expect(first.mails).toHaveLength(1);
    expect(first.mails[0]).toMatchObject({ to: 'Kunde@example.com' });
    expect(first.mails[0]!.text).toContain('Dein Vertrag endet am');
    expect(first.mails[0]!.text).not.toContain('/cancel');

    const second = await setup(secondYear());
    await portal(second, cancelInPortal);
    expect(second.mails[0]!.text).toContain('https://yukora.example/cancel');
    // Der Hinweis stimmt: Die Kündigung über Yukora zieht das Ende vor
    await second.own('cancel');
    expect(second.state.sub.cancel_at).toBeLessThan(second.state.periodEnd);
  });

  it('schickt für Kündigungen über Yukora und andere Änderungen keine zweite E-Mail', async () => {
    const c = await setup(firstYear());
    await c.own('cancel');
    await webhook(c, { cancel_at_period_end: false }, c.state.updateKey);
    await webhook(c, { items: {} }, null);
    expect(c.mails).toHaveLength(1);
  });

  it('gibt vorübergehende Mailfehler an Stripe weiter, damit der Webhook wiederholt wird', async () => {
    const c = await setup(firstYear());
    c.mail.error = new MailError('Resend: 500', true);
    await expect(portal(c, cancelInPortal)).rejects.toThrow('Resend');
  });

  it.each([
    ['mit Webhook der Fortsetzung', true],
    ['auch bei verpasstem Webhook', false],
  ])('erstattet nach Fortsetzen und erneutem Kündigen keine genutzte Zeit, %s', async (_name, delivered) => {
    const c = await setup(secondYear());
    await c.own('cancel');
    if (delivered) await portal(c, resume);
    else Object.assign(c.state.sub, resume);
    await portal(c, cancelInPortal);
    c.end(c.state.periodEnd);
    await settleSubscription(c.app, 'sub_1');
    expect(c.state.refunds).toHaveLength(0);
    expect(c.rows[0]).toMatchObject({ status: 'DONE', refundCents: 0 });
  });
});

describe('Widerruf', () => {
  it('beendet sofort und erstattet alle Zahlungen vollständig', async () => {
    const start = now() - 5 * DAY;
    const c = await setup({ interval: 'year', start, periodStart: start, amounts: [4999, 5000] });
    c.state.invoices.push({ ...c.state.invoices[0]!, id: 'in_offen', status: 'open', amount_paid: 0 });
    const res = await c.own('withdraw');
    expect(res.json()).toMatchObject({ status: 'DONE', refundCents: 9999 });
    expect(c.state.sub.status).toBe('canceled');
    expect(c.state.invoices.at(-1)!.status).toBe('void');
    // Wiederholung erstattet nichts zusätzlich
    await c.own('withdraw');
    expect(c.state.refunds.reduce((s, r) => s + r.amount, 0)).toBe(9999);
  });

  it('zieht die genutzte Zeit nur ab, wenn der sofortige Beginn verlangt wurde', async () => {
    const start = now() - 10 * DAY;
    const c = await setup({ interval: 'month', start, periodStart: start, amounts: [499] });
    c.state.sub.metadata.startConsentAt = new Date(start * 1000).toISOString();
    const expected = Math.round(499 * (1 - (10 * DAY) / (c.state.periodEnd - start)));
    expect((await c.own('withdraw')).json()).toMatchObject({ status: 'DONE', refundCents: expected });
    expect(c.mails[0]!.text).toContain('genutzte Zeit bereits abgezogen');
    // Ein zweiter Widerruf erstattet nichts zusätzlich
    await c.own('withdraw');
    expect(c.state.refunds.map((r) => r.amount)).toEqual([expected]);
    expect(expected).toBeLessThan(499);

    const without = await setup({ interval: 'month', start, periodStart: start, amounts: [499] });
    expect((await without.own('withdraw')).json().refundCents).toBe(499);
  });

  it('lässt verspätete Widerrufe prüfen, statt sie auszuführen oder abzulehnen', async () => {
    const late = await setup({ interval: 'month', start: now() - 20 * DAY, periodStart: now() - 20 * DAY });
    expect((await late.own('withdraw')).json().status).toBe('REVIEW');
    expect(late.state.sub.status).toBe('active');
    expect(late.mails).toHaveLength(2);
    const lastDay = await setup({
      interval: 'month',
      start: now() - 14.9 * DAY,
      periodStart: now() - 14.9 * DAY,
    });
    expect((await lastDay.own('withdraw')).json().status).toBe('DONE');
  });

  it('ohne Anmeldung: erst der Link an die Rechnungsadresse löst die Erstattung aus', async () => {
    const start = now() - 2 * DAY;
    const c = await setup({ interval: 'month', start, periodStart: start }, null);
    const res = await c.anon('withdraw');
    // Die Antwort verrät nicht, ob es den Vertrag gibt
    expect(Object.keys(res.json()).sort()).toEqual(['mail', 'receipt', 'receivedAt']);
    await vi.waitFor(() => expect(c.mails).toHaveLength(1));
    expect(c.state.sub.status).toBe('active');
    const token = /#(\S+)/.exec(c.mails[0]!.text)![1]!;
    expect((await c.post('/confirm', { token: `${token.split('.')[0]}.falsch` })).statusCode).toBe(400);
    expect(c.state.sub.status).toBe('active');
    expect((await c.post('/confirm', { token })).json()).toEqual({ status: 'DONE', refundCents: 4999 });
    expect(c.mails[1]!.text).toContain('49,99');
    await c.post('/confirm', { token });
    expect(c.state.refunds).toHaveLength(1);
  });
});

describe('Schutz und Ausfälle', () => {
  const month = () => ({ interval: 'month' as const, start: now() - DAY, periodStart: now() - DAY });

  it('rührt fremde Abos nicht an', async () => {
    const other = await setup(month(), '2');
    expect((await other.own('withdraw')).statusCode).toBe(404);
    const anon = await setup(month(), null);
    expect((await anon.own('cancel')).statusCode).toBe(404);
    // Discord-Name bekannt, aber falsche Rechnungsadresse
    await anon.anon('cancel', { email: 'fremd@example.com' });
    await vi.waitFor(() => expect(anon.rows[0]!.status).toBe('REVIEW'));
    expect(anon.state.calls).toEqual(['customers.retrieve']);
  });

  it('führt eine zuordenbare Kündigung ohne Anmeldung aus', async () => {
    const c = await setup(month(), null);
    await c.anon('cancel');
    await vi.waitFor(() => expect(c.mails).toHaveLength(1));
    expect(c.state.sub.cancel_at_period_end).toBe(true);
  });

  it('verschickt keine Links aus Eingaben und begrenzt E-Mails je Adresse', async () => {
    const c = await setup(month(), null);
    expect((await c.anon('cancel', { name: 'Gewinn www.boese.example' })).statusCode).toBe(400);
    const codes = [];
    for (let i = 0; i < 6; i++)
      codes.push((await c.anon('cancel', { email: 'opfer@example.com' })).statusCode);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it('holt nach einem Ausfall von Stripe und Resend alles nach', async () => {
    const c = await setup(month());
    c.state.fail = true;
    c.mail.error = new MailError('Resend: 500', true);
    const res = await c.own('withdraw');
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ status: 'PENDING', mail: false });
    expect(res.json().receipt).toContain('eingegangen am');
    c.state.fail = false;
    c.mail.error = null;
    await sweepDeclarations(c.app);
    expect(c.rows[0]).toMatchObject({ status: 'DONE', refundCents: 4999, claimedAt: null });
    expect(c.mails).toHaveLength(1);
    await sweepDeclarations(c.app);
    expect(c.mails).toHaveLength(1);
  });

  it('schickt nach dem Kauf die Widerrufsbelehrung', async () => {
    const c = await setup(month());
    await sendContractConfirmation(
      c.app,
      {
        id: 'cs_1',
        amount_total: 499,
        customer_details: { email: 'kunde@example.com' },
        metadata: { locale: 'en' },
      } as unknown as Stripe.Checkout.Session,
      {
        ...c.state.sub,
        metadata: { startConsentAt: '2026-12-23T10:00:00Z' },
        items: { data: [{ price: { unit_amount: 499, recurring: { interval: 'month' } } }] },
      } as never,
      'PREMIUM',
    );
    expect(c.mails[0]!.text).toContain('https://yukora.example/withdraw');
    expect(c.mails[0]!.text).toContain('MODEL WITHDRAWAL FORM');
    expect(c.mails[0]!.text).toContain('I expressly request that Premium starts immediately');
    expect(c.mails[0]!.text).not.toMatch(/[äöüß]/);
  });

  it('spricht Resend mit Idempotenz-Schlüssel an und bleibt ohne Schlüssel aus', async () => {
    expect(createMailer({ RESEND_API_KEY: '', MAIL_FROM: 'a@b.de' })).toBeNull();
    const fetchFn = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}', { status: 422 }));
    const mailer = createMailer({ RESEND_API_KEY: 're_x', MAIL_FROM: 'a@b.de' }, fetchFn as never)!;
    const send = mailer.send({ to: 'c@d.de', subject: 's', text: 't', idempotencyKey: 'k/1' });
    await expect(send).rejects.toMatchObject({ retryable: false });
    expect(fetchFn.mock.calls[0]![1].headers).toMatchObject({ 'idempotency-key': 'k/1' });
  });
});
