import Stripe from 'stripe';
import { ensureStripePrices } from './lib/stripe-products.js';

/** Legt die Premium-Produkte in Stripe an und gibt die Preis-IDs für die .env aus. */
async function main(): Promise<void> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('STRIPE_SECRET_KEY fehlt in der .env.');
  const live = /^(sk|rk)_live_/.test(key);
  if (live && !process.argv.includes('--live'))
    throw new Error('Das ist ein Live-Schlüssel. Zum Anlegen im Livebetrieb bitte --live anhängen.');
  const prices = await ensureStripePrices(new Stripe(key));
  process.stdout.write(`\nFertig (${live ? 'LIVE' : 'Test'}). Diese Zeilen in die .env übernehmen:\n\n`);
  for (const p of prices) process.stdout.write(`${p.env}=${p.id}\n`);
}

main().catch((err: unknown) => {
  console.error(`Abgebrochen: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
