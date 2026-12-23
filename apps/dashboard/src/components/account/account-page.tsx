'use client';
import type { GuildSummaryDTO, PlanTier } from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  Input,
  NativeSelect,
  Skeleton,
  Tabs,
  buttonVariants,
  useToast,
} from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Download, ExternalLink, LogOut, ShieldAlert, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { TIER_LABEL } from '@/components/layout/nav';
import { TopBar } from '@/components/layout/top-bar';
import { useMe } from '@/hooks/use-me';
import { api, errorMessage } from '@/lib/api';
import { t, intlLocale, startConsent } from '@nexora/shared';

interface BillingDTO {
  stripeEnabled: boolean;
  plans: { tier: PlanTier; name: string; monthlyEur: number; yearlyEur: number; guildSlots: number }[];
  subscriptions: {
    id: string;
    tier: PlanTier;
    status: string;
    provider: string;
    interval: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    cancelAt: string | null;
    guildSlots: number;
    usedSlots: number;
    guilds: { guildId: string; guild: { name: string } }[];
  }[];
  invoices: {
    id: string;
    amountCents: number;
    currency: string;
    status: string;
    hostedUrl: string | null;
    pdfUrl: string | null;
    createdAt: string;
  }[];
}

const eur = (n: number) => n.toLocaleString(intlLocale(), { style: 'currency', currency: 'EUR' });

function Billing() {
  const toast = useToast();
  const qc = useQueryClient();
  const params = useSearchParams();
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [buying, setBuying] = useState<PlanTier | null>(null);
  const [consent, setConsent] = useState(false);
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [guildId, setGuildId] = useState('');
  const billing = useQuery({ queryKey: ['billing'], queryFn: () => api<BillingDTO>('/billing') });
  const guilds = useQuery({
    queryKey: ['guilds', false],
    queryFn: () => api<GuildSummaryDTO[]>('/guilds'),
    enabled: Boolean(assignFor),
  });
  useEffect(() => {
    if (params.get('success'))
      toast.success(t('Zahlung erfolgreich'), t('Dein Abonnement wird in wenigen Sekunden aktiviert.'));
    if (params.get('canceled')) toast.info(t('Checkout abgebrochen'));
  }, []);
  const redirect = (path: string, body: unknown) =>
    api<{ url: string }>(path, { method: 'POST', body }).then((r) => (location.href = r.url));
  const checkout = useMutation({
    mutationFn: (tier: PlanTier) => redirect('/billing/checkout', { tier, interval, startConsent: consent }),
    onError: (e) => toast.error(t('Checkout nicht möglich'), errorMessage(e)),
  });
  const portal = useMutation({
    mutationFn: () => redirect('/billing/portal', {}),
    onError: (e) => toast.error(t('Portal nicht verfügbar'), errorMessage(e)),
  });
  const assign = useMutation({
    mutationFn: () =>
      api('/billing/assign', { method: 'POST', body: { subscriptionId: assignFor, guildId } }),
    onSuccess: () => {
      toast.success(t('Premium zugewiesen'));
      setAssignFor(null);
      void qc.invalidateQueries({ queryKey: ['billing'] });
      void qc.invalidateQueries({ queryKey: ['guilds'] });
    },
    onError: (e) => toast.error(t('Zuweisung fehlgeschlagen'), errorMessage(e)),
  });
  const unassign = useMutation({
    mutationFn: (id: string) => api(`/billing/assign/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Zuweisung entfernt'));
      void qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });

  if (billing.isPending) return <Skeleton className="h-64" />;
  if (billing.isError) return <Alert variant="error">{errorMessage(billing.error)}</Alert>;
  const b = billing.data;
  const plan = b.plans.find((p) => p.tier === buying);
  return (
    <div className="space-y-6" id="billing">
      {!b.stripeEnabled && (
        <Alert variant="info" title={t('Online-Zahlung nicht aktiviert')}>
          {t('Auf dieser Instanz werden Premium-Pakete manuell durch die Administration vergeben.')}
        </Alert>
      )}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t('Pakete')}</h2>
        <Tabs
          value={interval}
          onChange={setInterval}
          items={[
            { value: 'month', label: t('Monatlich') },
            { value: 'year', label: t('Jährlich') },
          ]}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {b.plans.map((p) => (
          <Card key={p.tier} className={p.tier === 'PREMIUM' ? 'border-primary/50' : ''}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {p.tier !== 'FREE' && <Crown className="size-4 text-amber-500" />} {p.name}
              </CardTitle>
              <CardDescription>
                {p.tier === 'FREE'
                  ? t('Für jeden Server')
                  : t('{guildSlots} Server-Slot{v}', {
                      guildSlots: p.guildSlots,
                      v: p.guildSlots > 1 ? 's' : '',
                    })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-2xl font-semibold">
                {eur(interval === 'month' ? p.monthlyEur : p.yearlyEur)}
                <span className="text-sm font-normal text-muted-foreground">
                  /{interval === 'month' ? t('Monat') : t('Jahr')}
                </span>
              </p>
              {p.tier !== 'FREE' && (
                <Button
                  className="w-full"
                  variant={p.tier === 'PREMIUM_PLUS' ? 'premium' : 'default'}
                  disabled={!b.stripeEnabled}
                  onClick={() => {
                    setConsent(false);
                    setBuying(p.tier);
                  }}
                >
                  {t('Abonnieren')}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t('Deine Abonnements')}</h2>
        {b.stripeEnabled && b.subscriptions.some((s) => s.provider === 'stripe') && (
          <Button variant="outline" size="sm" onClick={() => portal.mutate()} loading={portal.isPending}>
            <ExternalLink /> {t('Zahlungen verwalten')}
          </Button>
        )}
      </div>
      {b.subscriptions.some((s) => s.provider === 'stripe') && (
        <div className="flex flex-wrap gap-2">
          <Link href="/cancel" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('Verträge hier kündigen')}
          </Link>
          <Link href="/withdraw" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('Vertrag widerrufen')}
          </Link>
        </div>
      )}
      {b.subscriptions.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('Keine Abonnements.')}</p>
      )}
      {b.subscriptions.map((s) => (
        <Card key={s.id} className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{TIER_LABEL[s.tier]}</p>
            <Badge variant={s.status === 'ACTIVE' || s.status === 'TRIALING' ? 'success' : 'warning'}>
              {s.status}
            </Badge>
            <Badge variant="outline">
              {s.provider === 'manual'
                ? t('manuell vergeben')
                : s.interval === 'year'
                  ? t('jährlich')
                  : t('monatlich')}
            </Badge>
            {s.cancelAt ? (
              <Badge variant="warning">
                {t('gekündigt zum {date}', { date: new Date(s.cancelAt).toLocaleDateString(intlLocale()) })}
              </Badge>
            ) : (
              s.cancelAtPeriodEnd && <Badge variant="warning">{t('endet zum Periodenende')}</Badge>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {s.currentPeriodEnd
                ? `bis ${new Date(s.currentPeriodEnd).toLocaleDateString(intlLocale())}`
                : 'unbefristet'}
            </span>
          </div>
          <div className="mt-3 space-y-1 text-sm">
            <p className="text-muted-foreground">
              {t('Server-Slots: {usedSlots} / {guildSlots}', {
                usedSlots: s.usedSlots,
                guildSlots: s.guildSlots,
              })}
            </p>
            {s.guilds.map((g) => (
              <div key={g.guildId} className="flex items-center gap-2">
                <span>{g.guild.name}</span>
                <Button size="sm" variant="ghost" onClick={() => unassign.mutate(g.guildId)}>
                  {t('Entfernen')}
                </Button>
              </div>
            ))}
            {s.usedSlots < s.guildSlots && ['ACTIVE', 'TRIALING'].includes(s.status) && (
              <Button size="sm" variant="outline" onClick={() => setAssignFor(s.id)}>
                {t('Server zuweisen')}
              </Button>
            )}
          </div>
        </Card>
      ))}

      <h2 className="text-lg font-semibold">{t('Rechnungen')}</h2>
      {b.invoices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('Keine Rechnungen.')}</p>
      ) : (
        <Card className="divide-y divide-border">
          {b.invoices.map((i) => (
            <div key={i.id} className="flex items-center gap-3 p-3 text-sm">
              <span>{new Date(i.createdAt).toLocaleDateString(intlLocale())}</span>
              <span className="font-medium">
                {(i.amountCents / 100).toLocaleString(intlLocale(), {
                  style: 'currency',
                  currency: i.currency.toUpperCase(),
                })}
              </span>
              <Badge variant={i.status === 'paid' ? 'success' : 'secondary'}>{i.status}</Badge>
              <span className="ml-auto flex gap-2">
                {i.hostedUrl && (
                  <a
                    href={i.hostedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {t('Ansehen')}
                  </a>
                )}
                {i.pdfUrl && (
                  <a
                    href={i.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {t('PDF')}
                  </a>
                )}
              </span>
            </div>
          ))}
        </Card>
      )}

      <Dialog
        open={Boolean(plan)}
        onOpenChange={(o) => !o && setBuying(null)}
        title={plan ? t('{name} abonnieren', { name: plan.name }) : ''}
        footer={
          <Button
            onClick={() => plan && checkout.mutate(plan.tier)}
            disabled={!consent}
            loading={checkout.isPending}
          >
            {t('Weiter zur Zahlung')}
          </Button>
        }
      >
        {plan && (
          <div className="space-y-4 text-sm">
            <p>
              {interval === 'month'
                ? t(
                    '{price} pro Monat. Verlängert sich monatlich und ist jederzeit zum Ende des bezahlten Monats kündbar.',
                    {
                      price: eur(plan.monthlyEur),
                    },
                  )
                : t(
                    '{price} pro Jahr. Kündbar zum Ende des ersten Jahres, danach jederzeit mit einem Monat Frist.',
                    { price: eur(plan.yearlyEur) },
                  )}
            </p>
            <label className="flex items-start gap-3">
              <Checkbox
                className="mt-0.5 shrink-0"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>{startConsent(t)}</span>
            </label>
            <p className="flex flex-wrap gap-x-4 text-muted-foreground">
              <a href="/terms" target="_blank" className="underline">
                {t('AGB')}
              </a>
              <a href="/terms#widerruf" target="_blank" className="underline">
                {t('Widerrufsbelehrung')}
              </a>
              <a href="/privacy" target="_blank" className="underline">
                {t('Datenschutz')}
              </a>
            </p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(assignFor)}
        onOpenChange={(o) => !o && setAssignFor(null)}
        title={t('Premium einem Server zuweisen')}
        footer={
          <Button onClick={() => assign.mutate()} disabled={!guildId} loading={assign.isPending}>
            {t('Zuweisen')}
          </Button>
        }
      >
        <NativeSelect value={guildId} onChange={(e) => setGuildId(e.target.value)} aria-label={t('Server')}>
          <option value="">{t('Server wählen…')}</option>
          {guilds.data
            ?.filter((g) => g.botPresent)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} {g.tier !== 'FREE' ? `(${TIER_LABEL[g.tier]})` : ''}
              </option>
            ))}
        </NativeSelect>
      </Dialog>
    </div>
  );
}

function Privacy() {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [text, setText] = useState('');
  const revoke = useMutation({
    mutationFn: () => api('/me/sessions/revoke-all', { method: 'POST', body: {} }),
    onSuccess: () => (location.href = '/login'),
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: () => api('/me', { method: 'DELETE' }),
    onSuccess: () => (location.href = '/?deleted=1'),
    onError: (e) => toast.error(t('Löschen fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('Datenexport (DSGVO Art. 15/20)')}</CardTitle>
          <CardDescription>
            {t(
              'Lade alle über dich gespeicherten Daten als JSON herunter – Profil, Abonnements, Moderationsfälle, Level, Erinnerungen und mehr.',
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a
            href="/api/me/export"
            download
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            <Download className="size-4" /> {t('Daten exportieren')}
          </a>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('Sitzungen')}</CardTitle>
          <CardDescription>{t('Meldet dich auf allen Geräten ab.')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => revoke.mutate()} loading={revoke.isPending}>
            <LogOut /> {t('Überall abmelden')}
          </Button>
        </CardContent>
      </Card>
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-4" /> {t('Konto löschen')}
          </CardTitle>
          <CardDescription>
            {t(
              'Löscht dein Konto und personenbezogene Daten (DSGVO Art. 17): Level, Erinnerungen, Stimmen, Notizen und Rollen-Snapshots werden gelöscht, Vorschläge anonymisiert und Moderationsfälle pseudonymisiert. Laufende Stripe-Abonnements müssen vorher gekündigt werden.',
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 /> {t('Konto löschen')}
          </Button>
        </CardContent>
      </Card>
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('Konto endgültig löschen?')}
        description={t(
          'Dieser Vorgang kann nicht rückgängig gemacht werden. Gib LÖSCHEN ein, um fortzufahren.',
        )}
        footer={
          <Button
            variant="destructive"
            disabled={text !== t('LÖSCHEN')}
            onClick={() => del.mutate()}
            loading={del.isPending}
          >
            {t('Endgültig löschen')}
          </Button>
        }
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('LÖSCHEN')}
          aria-label={t('Bestätigung')}
        />
      </Dialog>
    </div>
  );
}

export function AccountPage() {
  const me = useMe();
  const [tab, setTab] = useState<'billing' | 'privacy'>('billing');
  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
        {me.data && (
          <div className="flex items-center gap-4">
            <img src={me.data.avatarUrl} alt="" className="size-16 rounded-full" />
            <div>
              <h1 className="text-2xl font-semibold">{me.data.globalName ?? me.data.username}</h1>
              <p className="text-sm text-muted-foreground">
                {t('@{username} · ID {id}', { username: me.data.username, id: me.data.id })}
              </p>
            </div>
          </div>
        )}
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'billing', label: t('Premium & Abrechnung') },
            { value: 'privacy', label: t('Sicherheit & Datenschutz') },
          ]}
        />
        {tab === 'billing' ? <Billing /> : <Privacy />}
      </main>
    </div>
  );
}
