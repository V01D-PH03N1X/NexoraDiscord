import type Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import { ensureStripePrices } from './stripe-products.js';

type Price = Stripe.PriceCreateParams & { id: string };

/** Stripe-Fake mit Speicher für Produkte und Preise. */
function fakeStripe() {
  const products = new Map<string, { id: string; name: string; active: boolean }>();
  const prices: Price[] = [];
  const stripe = {
    products: {
      retrieve: async (id: string) => {
        const p = products.get(id);
        if (!p) throw Object.assign(new Error('No such product'), { code: 'resource_missing' });
        return p;
      },
      create: async (p: { id: string; name: string }) => {
        products.set(p.id, { ...p, active: true });
        return p;
      },
    },
    prices: {
      list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
        data: prices
          .filter((p) => lookup_keys.includes(p.lookup_key!))
          .map((p) => ({ ...p, recurring: { interval_count: 1, ...p.recurring } })),
      }),
      create: async (p: Stripe.PriceCreateParams) => {
        const row = { ...p, id: `price_${prices.length + 1}` };
        prices.push(row);
        return row;
      },
    },
  } as unknown as Stripe;
  return { stripe, products, prices };
}

describe('Stripe-Produkte anlegen', () => {
  it('legt zwei Produkte und vier Preise mit den angezeigten Beträgen an', async () => {
    const f = fakeStripe();
    expect(await ensureStripePrices(f.stripe)).toEqual([
      { env: 'STRIPE_PRICE_PREMIUM_MONTHLY', id: 'price_1' },
      { env: 'STRIPE_PRICE_PREMIUM_YEARLY', id: 'price_2' },
      { env: 'STRIPE_PRICE_PLUS_MONTHLY', id: 'price_3' },
      { env: 'STRIPE_PRICE_PLUS_YEARLY', id: 'price_4' },
    ]);
    expect([...f.products.values()].map((p) => p.name)).toEqual(['Yukora Premium', 'Yukora Premium Plus']);
    expect(f.prices.map((p) => [p.unit_amount, p.recurring?.interval])).toEqual([
      [499, 'month'],
      [4999, 'year'],
      [999, 'month'],
      [9999, 'year'],
    ]);
  });

  it('legt beim zweiten Lauf nichts doppelt an', async () => {
    const f = fakeStripe();
    const first = await ensureStripePrices(f.stripe);
    expect(await ensureStripePrices(f.stripe)).toEqual(first);
    expect(f.products.size).toBe(2);
    expect(f.prices).toHaveLength(4);
  });

  it('bricht ab, wenn ein vorhandener Preis abweicht', async () => {
    const f = fakeStripe();
    await ensureStripePrices(f.stripe);
    f.prices[0]!.unit_amount = 1;
    await expect(ensureStripePrices(f.stripe)).rejects.toThrow('passt nicht');
  });
});
