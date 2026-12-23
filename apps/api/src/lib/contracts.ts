import { withLocale } from '@nexora/config';
import type { ContractDeclaration } from '@nexora/database';
import {
  PLAN_DISPLAY,
  intlLocale,
  isLocale,
  startConsent,
  t,
  withdrawalNotice,
  type PlanTier,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { subscriptionTier } from './plans.js';
import { hmac, safeEqual } from './crypto.js';
import { MailError } from './mailer.js';
import { endSubscriptionNow, ordinaryEnd, refundSubscription } from './refunds.js';

const DAY_MS = 86_400_000;
/**
 * 14 Tage Widerrufsfrist plus Puffer: Die Frist läuft bis zum Ende des letzten Tages und verschiebt sich
 * an Wochenenden und Feiertagen (§ 193 BGB). Spätere Widerrufe prüft die Administration.
 */
const WITHDRAW_DAYS = 14 + 5;
const RESUMED = 'Abo wurde fortgesetzt';
const OWN_CANCEL = 'yukora-cancel/';
const CLAIM_MS = 5 * 60_000;
const unix = (d: Date) => Math.floor(d.getTime() / 1000);
const fromUnix = (n: number) => new Date(n * 1000);

const dateTime = (d: Date) =>
  `${d.toLocaleString(intlLocale(), { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium' })} (Europe/Berlin)`;
const date = (d: Date) =>
  d.toLocaleDateString(intlLocale(), { timeZone: 'Europe/Berlin', dateStyle: 'long' });
const money = (cents: number) =>
  (cents / 100).toLocaleString(intlLocale(), { style: 'currency', currency: 'EUR' });
const dashboard = (app: FastifyInstance) => app.deps.env.PUBLIC_DASHBOARD_URL.replace(/\/$/, '');

export const contractName = (tier: PlanTier, interval: string | null) =>
  `Yukora ${PLAN_DISPLAY[tier].name}, ${interval === 'year' ? t('Jahresabo') : t('Monatsabo')}`;

function operatorText(app: FastifyInstance): string {
  const e = app.deps.env;
  return [e.LEGAL_OPERATOR_NAME || 'Yukora', e.LEGAL_OPERATOR_ADDRESS, e.LEGAL_CONTACT_EMAIL]
    .filter(Boolean)
    .join(', ');
}

/** Inhalt der Erklärung mit Eingangszeit – für E-Mail und Download gleich. */
export function declarationText(d: ContractDeclaration): string {
  const lines = [
    d.kind === 'WITHDRAW'
      ? t('Widerruf: Hiermit widerrufe ich den unten genannten Vertrag.')
      : d.extraordinary
        ? t(
            'Außerordentliche Kündigung: Hiermit kündige ich den unten genannten Vertrag aus wichtigem Grund.',
          )
        : t('Ordentliche Kündigung: Hiermit kündige ich den unten genannten Vertrag.'),
    '',
    t('Vertrag: {contract}', { contract: d.contract }),
    t('Name: {name}', { name: d.name }),
    ...(d.discord ? [t('Discord-Konto: {discord}', { discord: d.discord })] : []),
    t('E-Mail für die Bestätigung: {email}', { email: d.email }),
  ];
  if (d.kind === 'CANCEL')
    lines.push(
      t('Gewünschtes Ende: {end}', {
        end: d.wishedEnd ? date(d.wishedEnd) : t('zum frühestmöglichen Zeitpunkt'),
      }),
    );
  if (d.reason) lines.push(t('Grund: {reason}', { reason: d.reason }));
  lines.push(
    '',
    d.kind === 'WITHDRAW'
      ? t('Abgegeben über die Schaltfläche „Widerruf bestätigen“ und eingegangen am {date}.', {
          date: dateTime(d.createdAt),
        })
      : t('Abgegeben über die Schaltfläche „jetzt kündigen“ und eingegangen am {date}.', {
          date: dateTime(d.createdAt),
        }),
    t('Vorgangsnummer: {id}', { id: d.id }),
  );
  return lines.join('\n');
}

/** Link in der E-Mail an die Rechnungsadresse; belegt, dass die Person Zugriff auf das Postfach hat. */
const linkToken = (app: FastifyInstance, id: string) =>
  `${id}.${hmac(`contract-declaration:${id}`, app.deps.env.SESSION_SECRET)}`;

function outcomeText(app: FastifyInstance, d: ContractDeclaration): string {
  if (d.status === 'AWAITING')
    return t(
      'Dein Widerruf ist fristwahrend eingegangen. Damit wir den Vertrag sofort beenden und dein Geld automatisch erstatten können, bestätige bitte über diesen Link, dass er von dir kommt:\n{url}\n\nWarst du das nicht, ignoriere diese E-Mail.',
      { url: `${dashboard(app)}/withdraw/confirm#${linkToken(app, d.id)}` },
    );
  if (d.kind === 'WITHDRAW')
    return d.status === 'DONE'
      ? t(
          'Dein Abo ist beendet. Wir haben {amount} auf dein ursprüngliches Zahlungsmittel erstattet. Hast du beim Kauf den sofortigen Beginn verlangt, ist die genutzte Zeit bereits abgezogen. Bis zur Gutschrift dauert es je nach Bank einige Tage.',
          { amount: money(d.refundCents ?? 0) },
        )
      : t('Wir bearbeiten deinen Widerruf und melden uns bei dir.');
  if (!d.endsAt)
    return t(
      'Die Kündigung wirkt zum frühestmöglichen oder zu deinem späteren Wunschtermin. Das genaue Enddatum teilen wir dir gesondert mit.',
    );
  const lines = [t('Dein Vertrag endet am {date}.', { date: dateTime(d.endsAt) })];
  if (d.status === 'DONE' && d.refundCents)
    lines.push(t('Wir haben {amount} anteilig erstattet.', { amount: money(d.refundCents) }));
  else if (d.status !== 'DONE')
    lines.push(
      t(
        'Hast du über dieses Datum hinaus bezahlt, erstatten wir dir den Rest beim Vertragsende automatisch auf dein ursprüngliches Zahlungsmittel.',
      ),
    );
  if (d.extraordinary && d.status === 'REVIEW')
    lines.push(
      t(
        'Das ist das Datum der ordentlichen Kündigung. Ob der Vertrag aus dem genannten Grund früher endet, prüfen wir und melden uns bei dir.',
      ),
    );
  return lines.join('\n');
}

const inLocale = <T>(d: ContractDeclaration, fn: () => T): T =>
  withLocale(isLocale(d.locale) ? d.locale : 'de', fn);

/** Eingangsbestätigung und, sobald es feststeht, das Ergebnis. Fehler holt der nächste Lauf nach. */
async function sendReceipt(app: FastifyInstance, d: ContractDeclaration): Promise<void> {
  const { mailer, prisma } = app.deps;
  if (!mailer) return;
  const settled = d.status !== 'PENDING' && (d.kind === 'WITHDRAW' ? d.status === 'DONE' : Boolean(d.endsAt));
  if (d.receiptSentAt && (!settled || d.outcomeSentAt)) return;
  await inLocale(d, async () => {
    const subject =
      d.kind === 'WITHDRAW' ? t('Eingangsbestätigung deines Widerrufs') : t('Bestätigung deiner Kündigung');
    try {
      await mailer.send({
        to: d.email,
        subject,
        text: [
          t('Hallo,'),
          t('wir haben folgende Erklärung von dir erhalten:'),
          declarationText(d),
          outcomeText(app, d),
          operatorText(app),
        ].join('\n\n'),
        idempotencyKey: `contract-${d.receiptSentAt ? `outcome/${d.status}` : 'receipt'}/${d.id}`,
      });
    } catch (err) {
      if (!(err instanceof MailError) || err.retryable) throw err;
      app.log.warn({ err, declaration: d.id }, 'Bestätigung konnte nicht zugestellt werden');
    }
  });
  const now = new Date();
  await prisma.contractDeclaration.update({
    where: { id: d.id },
    data: { receiptSentAt: d.receiptSentAt ?? now, ...(settled ? { outcomeSentAt: now } : {}) },
  });
}

/** Hinweis an den Betreiber, wenn etwas nicht automatisch erledigt werden konnte. */
async function notifyOperator(app: FastifyInstance, d: ContractDeclaration, what: string): Promise<void> {
  const to = app.deps.env.LEGAL_CONTACT_EMAIL;
  app.log.warn({ declaration: d.id, status: d.status }, what);
  if (!to || !app.deps.mailer) return;
  await app.deps.mailer
    .send({
      to,
      subject: `Yukora: ${d.kind === 'WITHDRAW' ? 'Widerruf' : 'Kündigung'} prüfen`,
      text: `${what}\n\n${withLocale('de', () => declarationText(d))}\n\nBearbeiten: ${dashboard(app)}/admin`,
      idempotencyKey: `contract-operator/${d.id}/${d.status}`,
    })
    .catch((err) => app.log.error({ err }, 'Hinweis an den Betreiber konnte nicht gesendet werden'));
}

/**
 * Ordnet eine Erklärung ohne Anmeldung zu: Discord-Konto und Rechnungsadresse bei Stripe müssen passen
 * und genau ein Abo treffen.
 */
async function findSubscription(app: FastifyInstance, stripe: Stripe, d: ContractDeclaration) {
  const { prisma } = app.deps;
  const discord = d.discord?.replace(/^@/, '').trim();
  if (!discord) return null;
  const user = await prisma.user.findFirst({
    where: { OR: [{ id: discord }, { username: { equals: discord, mode: 'insensitive' } }] },
  });
  if (!user?.stripeCustomerId) return null;
  const customer = await stripe.customers.retrieve(user.stripeCustomerId);
  if (customer.deleted || customer.email?.toLowerCase() !== d.email.toLowerCase()) return null;
  const subs = await prisma.subscription.findMany({
    where: {
      userId: user.id,
      provider: 'stripe',
      ...(d.kind === 'CANCEL'
        ? { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } }
        : { createdAt: { gte: new Date(d.createdAt.getTime() - (WITHDRAW_DAYS + 1) * DAY_MS) } }),
    },
  });
  const matching = subs.filter((s) => inLocale(d, () => contractName(s.tier, s.interval) === d.contract));
  return matching.length === 1 ? { userId: user.id, id: matching[0]!.stripeSubscriptionId } : null;
}

type Outcome = Partial<
  Pick<
    ContractDeclaration,
    'status' | 'endsAt' | 'refundCents' | 'userId' | 'stripeSubscriptionId' | 'lastError'
  >
> & { notify?: string };

/** Restbetrag, den Stripe abgelehnt hat: im Admin-Bereich anzeigen und den Betreiber informieren. */
function missingOutcome(missing: number): Outcome {
  if (!missing) return {};
  const note = `Stripe konnte ${withLocale('de', () => money(missing))} nicht automatisch erstatten.`;
  return { lastError: note, notify: note };
}

async function execute(app: FastifyInstance, d: ContractDeclaration): Promise<Outcome> {
  const { stripe } = app.deps;
  if (!stripe) return { status: 'REVIEW', notify: 'Stripe ist nicht eingerichtet.' };
  const link: Outcome = {};
  let subId = d.stripeSubscriptionId;
  if (!subId) {
    const match = await findSubscription(app, stripe, d);
    if (!match?.id)
      return { status: 'REVIEW', notify: 'Die Erklärung ließ sich keinem Abo eindeutig zuordnen.' };
    subId = match.id;
    link.userId = match.userId;
    link.stripeSubscriptionId = match.id;
  }
  // Ein Widerruf beendet das Abo sofort und unwiderruflich: nur nach Nachweis, dass er vom Inhaber stammt
  if (d.kind === 'WITHDRAW' && !d.verified && !d.approved) return { ...link, status: 'AWAITING' };

  const sub = await stripe.subscriptions.retrieve(subId);
  if (d.kind === 'WITHDRAW') {
    if (!d.approved && unix(d.createdAt) > sub.start_date + WITHDRAW_DAYS * 86_400)
      return { ...link, status: 'REVIEW', notify: 'Der Widerruf kam nach Ablauf der 14 Tage.' };
    await endSubscriptionNow(stripe, sub);
    // Genutzte Zeit nur anrechnen, wenn beim Kauf der sofortige Beginn verlangt wurde (§ 357a Abs. 2 BGB)
    const usedUntil = sub.metadata.startConsentAt
      ? Math.min(unix(d.createdAt), sub.ended_at ?? Infinity)
      : null;
    const { refunded, missing } = await refundSubscription(stripe, subId, usedUntil);
    return {
      ...link,
      status: 'DONE',
      endsAt: new Date(),
      refundCents: refunded,
      ...missingOutcome(missing),
    };
  }
  if (d.extraordinary && d.approved) {
    await endSubscriptionNow(stripe, sub);
    const { refunded, missing } = await refundSubscription(stripe, subId, unix(d.createdAt));
    return {
      ...link,
      status: 'DONE',
      endsAt: d.createdAt,
      refundCents: refunded,
      ...missingOutcome(missing),
    };
  }
  if (sub.status === 'canceled' || sub.status === 'incomplete_expired')
    return { ...link, status: 'DONE', endsAt: fromUnix(sub.ended_at ?? unix(new Date())) };

  const periodEnd = sub.items.data[0]!.current_period_end;
  const planned = sub.cancel_at ?? (sub.cancel_at_period_end ? periodEnd : null);
  let end = ordinaryEnd(sub, unix(d.createdAt), d.wishedEnd ? unix(d.wishedEnd) : null);
  if (planned !== null && planned <= end) end = planned;
  else
    await stripe.subscriptions.update(
      subId,
      // Ohne Stripe-Gutschrift: Der Rest wird beim Ende auf das Zahlungsmittel erstattet
      end === periodEnd ? { cancel_at_period_end: true } : { cancel_at: end, proration_behavior: 'none' },
      // Kennzeichnet unsere Änderung im Webhook. Jeder Versuch neu, denn Stripe merkt sich auch Fehler
      { idempotencyKey: `${OWN_CANCEL}${d.id}/${Date.now()}` },
    );
  return {
    ...link,
    endsAt: fromUnix(end),
    status: d.extraordinary ? 'REVIEW' : 'SCHEDULED',
    ...(d.extraordinary
      ? { notify: 'Außerordentliche Kündigung: Bitte prüfe den Grund. Ordentlich gekündigt ist bereits.' }
      : {}),
  };
}

/** Erstattet nach dem tatsächlichen Ende den bezahlten Rest – nicht vorher, falls jemand fortsetzt. */
async function settle(app: FastifyInstance, d: ContractDeclaration): Promise<Outcome> {
  const { stripe } = app.deps;
  if (!stripe || !d.stripeSubscriptionId || !d.endsAt) return {};
  const sub = await stripe.subscriptions.retrieve(d.stripeSubscriptionId);
  if (sub.status !== 'canceled') {
    // Kündigung wurde zurückgenommen: nichts zu erstatten
    if (sub.cancel_at === null && !sub.cancel_at_period_end)
      return { status: 'DONE', refundCents: 0, lastError: RESUMED };
    return {};
  }
  const planned = unix(d.endsAt);
  const ended = sub.ended_at ?? planned;
  // Stripe beendet mit etwas Verzug. Lief das Abo deutlich länger, wurde es fortgesetzt und genutzt
  const end = ended > planned + 2 * 86_400 ? ended : Math.min(ended, planned);
  const { refunded, missing } = await refundSubscription(stripe, sub.id, end);
  return {
    status: 'DONE',
    refundCents: refunded,
    ...missingOutcome(missing),
  };
}

/** Bearbeitet eine Erklärung. Mehrfach und parallel aufrufbar: Nur ein Lauf hält die Zeile. */
export async function processDeclaration(app: FastifyInstance, id: string): Promise<void> {
  const { prisma } = app.deps;
  const claimed = await prisma.contractDeclaration.updateMany({
    where: { id, OR: [{ claimedAt: null }, { claimedAt: { lt: new Date(Date.now() - CLAIM_MS) } }] },
    data: { claimedAt: new Date() },
  });
  if (claimed.count === 0) return;
  let d = await prisma.contractDeclaration.findUniqueOrThrow({ where: { id } });
  try {
    if (d.status === 'PENDING' || d.status === 'SCHEDULED') {
      let outcome: Outcome;
      try {
        outcome = d.status === 'PENDING' ? await execute(app, d) : await settle(app, d);
      } catch (err) {
        app.log.error({ err, declaration: id }, 'Vertragserklärung konnte nicht ausgeführt werden');
        const since = d.status === 'PENDING' ? d.createdAt : d.endsAt!;
        outcome = { lastError: err instanceof Error ? err.message.slice(0, 500) : 'Unbekannter Fehler' };
        // Nach einem Tag vergeblicher Versuche muss ein Mensch schauen
        if (Date.now() - since.getTime() > DAY_MS)
          outcome = { ...outcome, status: 'REVIEW', notify: 'Die automatische Bearbeitung schlägt fehl.' };
      }
      const { notify, ...data } = outcome;
      d = await prisma.contractDeclaration.update({ where: { id }, data });
      if (notify) await notifyOperator(app, d, notify);
    }
    await sendReceipt(app, d);
  } catch (err) {
    app.log.error({ err, declaration: id }, 'Vertragserklärung: Bestätigung steht noch aus');
  } finally {
    await prisma.contractDeclaration.update({ where: { id }, data: { claimedAt: null } });
  }
}

/** Regelmäßiger Lauf: Fehlgeschlagenes wiederholen, beendete Abos abrechnen, Liegengebliebenes melden. */
export async function sweepDeclarations(app: FastifyInstance): Promise<void> {
  const { prisma, mailer } = app.deps;
  const now = Date.now();
  const unconfirmed = await prisma.contractDeclaration.findMany({
    where: { status: 'AWAITING', createdAt: { lt: new Date(now - 3 * DAY_MS) } },
    take: 50,
  });
  for (const row of unconfirmed) {
    const d = await prisma.contractDeclaration.update({ where: { id: row.id }, data: { status: 'REVIEW' } });
    await notifyOperator(app, d, 'Der Widerruf wurde nicht über den Link in der E-Mail bestätigt.');
  }
  const open = await prisma.contractDeclaration.findMany({
    where: {
      OR: [
        { status: 'PENDING' },
        { status: 'SCHEDULED', endsAt: { lt: new Date(now - 3_600_000) } },
        ...(mailer ? [{ receiptSentAt: null, createdAt: { gt: new Date(now - 7 * DAY_MS) } }] : []),
      ],
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });
  for (const { id } of open) await processDeclaration(app, id);
}

/** Nach dem Ende eines Abos (Webhook) die vorgemerkten Kündigungen abrechnen. */
export async function settleSubscription(app: FastifyInstance, stripeSubscriptionId: string): Promise<void> {
  const rows = await app.deps.prisma.contractDeclaration.findMany({
    where: { stripeSubscriptionId, status: 'SCHEDULED' },
    select: { id: true },
  });
  for (const { id } of rows) await processDeclaration(app, id);
}

/**
 * Kündigung oder Fortsetzung außerhalb von Yukora, also im Kundenportal von Stripe. `sub` ist der aktuelle
 * Stand, das Ereignis zeigt, was sich geändert hat.
 */
export async function handlePortalChange(
  app: FastifyInstance,
  event: Stripe.CustomerSubscriptionUpdatedEvent,
  sub: Stripe.Subscription,
): Promise<void> {
  const { prisma, stripe, mailer } = app.deps;
  const before = event.data.previous_attributes ?? {};
  if (!('cancel_at' in before || 'cancel_at_period_end' in before) || sub.status === 'canceled') return;
  const planned =
    sub.cancel_at ?? (sub.cancel_at_period_end ? (sub.items.data[0]?.current_period_end ?? null) : null);

  if (planned === null) {
    // Fortgesetzt: Die alte Kündigung darf später keine Erstattung mehr auslösen
    await prisma.contractDeclaration.updateMany({
      where: { stripeSubscriptionId: sub.id, kind: 'CANCEL', status: 'SCHEDULED' },
      data: { status: 'DONE', refundCents: 0, lastError: RESUMED },
    });
    await prisma.contractDeclaration.updateMany({
      where: { stripeSubscriptionId: sub.id, kind: 'CANCEL', status: 'REVIEW' },
      data: { endsAt: null },
    });
    return;
  }
  const isNew = before.cancel_at === null || before.cancel_at_period_end === false;
  if (!isNew || !stripe || event.request?.idempotency_key?.startsWith(OWN_CANCEL)) return;

  const customer = await stripe.customers.retrieve(
    typeof sub.customer === 'string' ? sub.customer : sub.customer.id,
  );
  const to = customer.deleted ? null : customer.email;
  if (!to || !mailer) {
    app.log.warn(
      { subscription: sub.id },
      'Kündigung im Portal nicht bestätigt: E-Mail-Versand oder Adresse fehlt',
    );
    return;
  }
  const locale = sub.metadata.locale;
  await withLocale(isLocale(locale) ? locale : 'de', async () => {
    const earliest = ordinaryEnd(sub, event.created, null);
    try {
      await mailer.send({
        to,
        subject: t('Bestätigung deiner Kündigung'),
        text: [
          t('Hallo,'),
          t('für deinen Vertrag ist über das Kundenportal eine Kündigung eingegangen.'),
          [
            t('Vertrag: {contract}', {
              contract: contractName(
                subscriptionTier(app, sub),
                sub.items.data[0]?.price.recurring?.interval ?? null,
              ),
            }),
            t('Eingegangen am: {date}', { date: dateTime(fromUnix(event.created)) }),
            t('Dein Vertrag endet am {date}.', { date: dateTime(fromUnix(planned)) }),
          ].join('\n'),
          ...(earliest < planned
            ? [
                t(
                  'Du kannst auch früher aussteigen: Kündigst du heute über {url}, endet der Vertrag schon am {date} und wir erstatten dir den Rest automatisch.',
                  { url: `${dashboard(app)}/cancel`, date: date(fromUnix(earliest)) },
                ),
              ]
            : []),
          operatorText(app),
        ].join('\n\n'),
        idempotencyKey: `contract-portal/${event.id}`,
      });
    } catch (err) {
      // Vorübergehende Fehler weitergeben: Stripe stellt das Ereignis dann erneut zu
      if (!(err instanceof MailError) || err.retryable) throw err;
      app.log.error({ err }, 'Kündigungsbestätigung dauerhaft abgelehnt');
    }
  });
}

/** Link aus der E-Mail: gibt den wartenden Widerruf frei. */
export async function confirmByToken(
  app: FastifyInstance,
  token: string,
): Promise<ContractDeclaration | null> {
  const { prisma } = app.deps;
  const id = token.split('.')[0]!;
  if (!safeEqual(token, linkToken(app, id))) return null;
  await prisma.contractDeclaration.updateMany({
    where: {
      id,
      kind: 'WITHDRAW',
      verified: false,
      status: { in: ['AWAITING', 'REVIEW'] },
      stripeSubscriptionId: { not: null },
    },
    data: { verified: true, status: 'PENDING' },
  });
  await processDeclaration(app, id);
  return prisma.contractDeclaration.findUnique({ where: { id } });
}

/**
 * Vertragsbestätigung nach dem Kauf mit Widerrufsbelehrung (§ 312f BGB). Ohne sie beginnt die
 * Widerrufsfrist nicht zu laufen.
 */
export async function sendContractConfirmation(
  app: FastifyInstance,
  session: Stripe.Checkout.Session,
  sub: Stripe.Subscription,
  tier: PlanTier,
): Promise<void> {
  const { mailer } = app.deps;
  const to = session.customer_details?.email;
  const price = sub.items.data[0]?.price;
  if (!to || !mailer) {
    app.log.warn(
      { session: session.id },
      'Vertragsbestätigung nicht gesendet: E-Mail-Versand oder Adresse fehlt',
    );
    return;
  }
  const locale = session.metadata?.locale;
  const yearly = price?.recurring?.interval === 'year';
  await withLocale(isLocale(locale) ? locale : 'de', async () => {
    const operator = operatorText(app);
    const url = dashboard(app);
    const notice = withdrawalNotice(t, operator, `${url}/withdraw`)
      .map((b) => (b.type === 'heading' ? b.text.toUpperCase() : b.type === 'item' ? `- ${b.text}` : b.text))
      .join('\n\n');
    try {
      await mailer.send({
        to,
        subject: t('Vertragsbestätigung: {contract}', {
          contract: contractName(tier, price?.recurring?.interval ?? null),
        }),
        text: [
          t('Hallo,'),
          t('danke für deinen Kauf! Hiermit bestätigen wir deinen Vertrag.'),
          [
            t('Vertrag: {contract}', { contract: contractName(tier, price?.recurring?.interval ?? null) }),
            t('Vertragsschluss: {date}', { date: dateTime(fromUnix(sub.start_date)) }),
            t('Heute bezahlt: {amount}', { amount: money(session.amount_total ?? 0) }),
            yearly
              ? t('Preis: {amount} pro Jahr, im Voraus', { amount: money(price?.unit_amount ?? 0) })
              : t('Preis: {amount} pro Monat, im Voraus', { amount: money(price?.unit_amount ?? 0) }),
            t('Anbieter: {operator}', { operator }),
          ].join('\n'),
          yearly
            ? t(
                'Der Vertrag läuft zunächst ein Jahr und kann zum Ende dieses Jahres gekündigt werden. Danach läuft er auf unbestimmte Zeit weiter und ist jederzeit mit einer Frist von einem Monat kündbar. Im Voraus gezahlte Beträge erstatten wir dann anteilig.',
              )
            : t(
                'Der Vertrag läuft einen Monat und verlängert sich jeweils um einen Monat. Du kannst jederzeit zum Ende des laufenden Monats kündigen.',
              ),
          ...(sub.metadata.startConsentAt
            ? [
                t('Deine Erklärung vom {date}: „{text}“', {
                  date: dateTime(new Date(sub.metadata.startConsentAt)),
                  text: startConsent(t),
                }),
              ]
            : []),
          t('Verträge hier kündigen: {url}', { url: `${url}/cancel` }),
          t('AGB: {url}', { url: `${url}/terms` }),
          notice,
        ].join('\n\n'),
        idempotencyKey: `contract-confirmation/${session.id}`,
      });
    } catch (err) {
      // Vorübergehende Fehler weitergeben: Stripe stellt das Ereignis dann erneut zu
      if (!(err instanceof MailError) || err.retryable) throw err;
      app.log.error({ err }, 'Vertragsbestätigung dauerhaft abgelehnt');
    }
  });
}
