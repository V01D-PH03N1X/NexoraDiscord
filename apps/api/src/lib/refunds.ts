import type Stripe from 'stripe';

const DAY = 86_400;
/** Markiert unsere automatischen Erstattungen, damit sie nie doppelt angerechnet werden. */
const MARK = { source: 'yukora-contract' };

const isInvalidRequest = (err: unknown) => (err as { type?: string }).type === 'StripeInvalidRequestError';

/** Bezahlter Anteil einer Rechnungszeile für die Zeit nach `from` (Unix-Sekunden). */
export function unusedAmount(line: Stripe.InvoiceLineItem, from: number): number {
  const { start, end } = line.period;
  if (end <= start) return 0;
  const discount = (line.discount_amounts ?? []).reduce((sum, d) => sum + d.amount, 0);
  const tax = (line.taxes ?? []).reduce((sum, x) => sum + (x.tax_behavior === 'exclusive' ? x.amount : 0), 0);
  const unused = Math.max(0, end - Math.max(start, from)) / (end - start);
  return (line.amount - discount + tax) * unused;
}

interface Payment {
  ref: { payment_intent: string } | { charge: string };
  id: string;
  captured: number;
  refunded: number;
}

async function paymentsOf(stripe: Stripe, invoice: string): Promise<Payment[]> {
  const list = await stripe.invoicePayments.list({ invoice, status: 'paid', limit: 100 });
  const result: Payment[] = [];
  for (const { payment } of list.data) {
    const pi =
      typeof payment.payment_intent === 'string' ? payment.payment_intent : payment.payment_intent?.id;
    let charge = payment.charge;
    if (pi)
      charge =
        (await stripe.paymentIntents.retrieve(pi, { expand: ['latest_charge'] })).latest_charge ?? undefined;
    if (typeof charge === 'string') charge = await stripe.charges.retrieve(charge);
    if (!charge) continue;
    result.push({
      ref: pi ? { payment_intent: pi } : { charge: charge.id },
      id: pi ?? charge.id,
      captured: charge.amount_captured,
      refunded: charge.amount_refunded,
    });
  }
  return result;
}

/**
 * Erstattet Zahlungen eines Abos auf das ursprüngliche Zahlungsmittel: mit `from` nur den Anteil für die
 * Zeit danach, sonst alles. Mehrfach ausführbar: Bereits erstattete Beträge werden abgezogen.
 * `missing` ist der Betrag, den Stripe nicht automatisch erstatten konnte.
 */
export async function refundSubscription(
  stripe: Stripe,
  subscriptionId: string,
  from: number | null,
): Promise<{ refunded: number; missing: number }> {
  const invoices = await stripe.invoices
    .list({ subscription: subscriptionId, status: 'paid', limit: 100 })
    .autoPagingToArray({ limit: 500 });
  let due = 0;
  const payments: Payment[] = [];
  // Neueste zuerst: Die offene Laufzeit steckt in den letzten Zahlungen
  for (const inv of invoices.sort((a, b) => b.created - a.created)) {
    if (!inv.id) continue;
    if (from !== null) {
      const lines = inv.lines.has_more
        ? await stripe.invoices.listLineItems(inv.id, { limit: 100 }).autoPagingToArray({ limit: 1000 })
        : inv.lines.data;
      const unused = lines.reduce((sum, line) => sum + unusedAmount(line, from), 0);
      if (unused === 0) continue;
      due += Math.min(unused, inv.amount_paid);
    }
    if (inv.amount_paid > 0) payments.push(...(await paymentsOf(stripe, inv.id)));
  }

  let refunded = 0;
  if (from === null) {
    due = payments.reduce((sum, p) => sum + p.captured, 0);
    refunded = payments.reduce((sum, p) => sum + p.refunded, 0);
  } else {
    due = Math.max(0, Math.round(due));
    for (const p of due > 0 ? payments : []) {
      const list = await stripe.refunds.list({ ...p.ref, limit: 100 });
      for (const r of list.data)
        if (r.metadata?.source === MARK.source && r.status !== 'failed' && r.status !== 'canceled')
          refunded += r.amount;
    }
  }
  for (const p of payments) {
    const amount = Math.min(due - refunded, p.captured - p.refunded);
    if (amount <= 0) continue;
    try {
      await stripe.refunds.create(
        {
          ...p.ref,
          amount,
          reason: 'requested_by_customer',
          metadata: { ...MARK, subscription: subscriptionId },
        },
        // Zwei gleichzeitige Läufe sehen denselben Stand und erzeugen so nur eine Erstattung
        { idempotencyKey: `yukora-refund/${p.id}/${p.refunded}` },
      );
      refunded += amount;
    } catch (err) {
      // Dauerhaft abgelehnt (z. B. Frist der Zahlungsart vorbei): als fehlend melden statt endlos wiederholen
      if (!isInvalidRequest(err)) throw err;
    }
  }
  return { refunded, missing: Math.max(0, due - refunded) };
}

/** Beendet ein Abo sofort. Offene Rechnungen werden storniert, damit nichts mehr abgebucht wird. */
export async function endSubscriptionNow(stripe: Stripe, sub: Stripe.Subscription): Promise<void> {
  if (sub.status !== 'canceled' && sub.status !== 'incomplete_expired')
    await stripe.subscriptions.cancel(sub.id, { prorate: false, invoice_now: false });
  const open = await stripe.invoices.list({ subscription: sub.id, status: 'open', limit: 100 });
  for (const inv of open.data) if (inv.id) await stripe.invoices.voidInvoice(inv.id);
}

/** Monate addieren, ohne in den Folgemonat zu rutschen (31. Januar + 1 Monat = 28. Februar). */
export function addMonths(unix: number, months: number): number {
  const d = new Date(unix * 1000);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return Math.floor(d.getTime() / 1000);
}

/**
 * Ende bei ordentlicher Kündigung: zum Ende der bezahlten Periode; Jahresabos nach dem ersten Jahr mit
 * einem Monat Frist (§ 309 Nr. 9 BGB). Ein späterer Wunschtermin gilt ab dem nächsten Periodenende.
 */
export function ordinaryEnd(sub: Stripe.Subscription, received: number, wished: number | null): number {
  const item = sub.items.data[0]!;
  const periodEnd = item.current_period_end;
  const yearly = item.price.recurring?.interval === 'year';
  const renewed = yearly && received >= addMonths(sub.start_date, 12);
  const earliest = renewed ? Math.min(periodEnd, addMonths(received, 1)) : periodEnd;
  if (wished === null || wished <= earliest) return earliest;
  if (renewed) return wished;
  const step = yearly ? 12 : 1;
  for (let n = step; n <= 1200; n += step) {
    const end = addMonths(sub.billing_cycle_anchor, n);
    // Ein Tag Spielraum: Der Wunschtermin ist ein Datum ohne Uhrzeit
    if (end >= periodEnd && end >= wished - DAY) return end;
  }
  return earliest;
}
