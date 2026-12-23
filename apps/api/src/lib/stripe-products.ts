import { PLAN_DISPLAY } from '@nexora/shared';
import type Stripe from 'stripe';

const PRICES = [
  { tier: 'PREMIUM', interval: 'month', env: 'STRIPE_PRICE_PREMIUM_MONTHLY' },
  { tier: 'PREMIUM', interval: 'year', env: 'STRIPE_PRICE_PREMIUM_YEARLY' },
  { tier: 'PREMIUM_PLUS', interval: 'month', env: 'STRIPE_PRICE_PLUS_MONTHLY' },
  { tier: 'PREMIUM_PLUS', interval: 'year', env: 'STRIPE_PRICE_PLUS_YEARLY' },
] as const;

const isMissing = (err: unknown) => (err as { code?: string }).code === 'resource_missing';

async function ensureProduct(stripe: Stripe, tier: 'PREMIUM' | 'PREMIUM_PLUS'): Promise<string> {
  const id = `yukora_${tier.toLowerCase()}`;
  try {
    const product = await stripe.products.retrieve(id);
    if (!product.active) throw new Error(`Das Produkt ${id} ist in Stripe archiviert. Bitte reaktivieren.`);
    return product.id;
  } catch (err) {
    if (!isMissing(err)) throw err;
  }
  const product = await stripe.products.create({
    id,
    name: `Yukora ${PLAN_DISPLAY[tier].name}`,
    // SaaS, privat genutzt. Ohne Steuercode lehnt Stripe den Checkout bei Managed Payments ab
    tax_code: 'txcd_10103001',
  });
  return product.id;
}

/**
 * Legt Produkte und Preise an, die noch fehlen, und liefert die Zeilen für die .env.
 * Wiederholbar: feste Produkt-IDs und Lookup-Keys verhindern Duplikate. Beträge stammen aus PLAN_DISPLAY,
 * also derselben Quelle wie die Anzeige im Dashboard.
 */
export async function ensureStripePrices(stripe: Stripe): Promise<{ env: string; id: string }[]> {
  const result: { env: string; id: string }[] = [];
  for (const { tier, interval, env } of PRICES) {
    const product = await ensureProduct(stripe, tier);
    const lookupKey = `yukora_${tier.toLowerCase()}_${interval}`;
    const plan = PLAN_DISPLAY[tier];
    const amount = Math.round((interval === 'month' ? plan.monthlyEur : plan.yearlyEur) * 100);
    const existing = (await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 })).data[0];
    if (
      existing &&
      (existing.unit_amount !== amount ||
        existing.currency !== 'eur' ||
        existing.recurring?.interval !== interval ||
        existing.recurring.interval_count !== 1)
    )
      throw new Error(
        `Der Preis ${existing.id} (${lookupKey}) in Stripe passt nicht zur Anzeige auf der Website.`,
      );
    const price =
      existing ??
      (await stripe.prices.create({
        product,
        currency: 'eur',
        unit_amount: amount,
        recurring: { interval },
        // Die Website zeigt Endpreise an
        tax_behavior: 'inclusive',
        lookup_key: lookupKey,
      }));
    result.push({ env, id: price.id });
  }
  return result;
}
