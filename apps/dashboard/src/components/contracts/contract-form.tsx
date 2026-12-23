'use client';
import { intlLocale, t } from '@nexora/shared';
import { Alert, Button, Input, Label, NativeSelect, Skeleton, Textarea } from '@nexora/ui';
import { Download } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, loginUrl } from '@/lib/api';
import { loadSession } from './session';

interface Contract {
  id: string;
  label: string;
  since: string;
  active: boolean;
}
interface Prefill {
  name: string;
  email: string;
  contracts: Contract[];
}
interface Result {
  receivedAt: string;
  receipt: string;
  mail: boolean;
  status?: string;
  endsAt?: string | null;
  refundCents?: number | null;
}

const EMPTY: Prefill = { name: '', email: '', contracts: [] };

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Done({ kind, result }: { kind: 'cancel' | 'withdraw'; result: Result }) {
  const day = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(), { dateStyle: 'long' });
  const download = () => {
    const url = URL.createObjectURL(new Blob([result.receipt], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `yukora-${kind}-${result.receivedAt.slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-4" role="status">
      <Alert
        variant="success"
        title={kind === 'cancel' ? t('Deine Kündigung ist eingegangen') : t('Dein Widerruf ist eingegangen')}
      >
        {kind === 'cancel' && result.endsAt && (
          <p>{t('Dein Vertrag endet am {date}.', { date: day(result.endsAt) })}</p>
        )}
        {kind === 'withdraw' && result.status === 'DONE' && (
          <p>
            {t('Dein Vertrag ist beendet. Erstattet: {amount}.', {
              amount: ((result.refundCents ?? 0) / 100).toLocaleString(intlLocale(), {
                style: 'currency',
                currency: 'EUR',
              }),
            })}
          </p>
        )}
        <p>
          {result.mail
            ? t('Die Bestätigung schicken wir dir per E-Mail.')
            : t('Die E-Mail-Bestätigung verzögert sich. Speichere bitte diese Erklärung.')}
        </p>
      </Alert>
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-muted p-4 font-sans text-sm">
        {result.receipt}
      </pre>
      <Button variant="outline" onClick={download}>
        <Download /> {t('Erklärung speichern')}
      </Button>
    </div>
  );
}

/** Kündigung (§ 312k BGB) und Widerruf (§ 356a BGB). Funktioniert mit und ohne Anmeldung. */
export function ContractForm({ kind }: { kind: 'cancel' | 'withdraw' }) {
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [contract, setContract] = useState('');
  const [extraordinary, setExtraordinary] = useState(false);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const cancel = kind === 'cancel';

  useEffect(() => {
    void (async () => {
      let data = EMPTY;
      try {
        if (await loadSession()) {
          setLoggedIn(true);
          data = await api<Prefill>('/contracts');
        }
      } catch {
        // Das Formular muss auch ohne diese Angaben nutzbar bleiben
      }
      const contracts = data.contracts.filter((c) => !cancel || c.active);
      setContract(contracts[0]?.id ?? '');
      setPrefill({ ...data, contracts });
    })();
  }, [cancel]);

  if (result) return <Done kind={kind} result={result} />;
  if (!prefill) return <Skeleton className="h-96" />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    setBusy(true);
    setError('');
    try {
      setResult(
        await api<Result>(`/contracts/${kind}`, {
          method: 'POST',
          body: {
            name: text('name'),
            email: text('email'),
            ...(contract ? { subscriptionId: contract } : { discord: text('discord'), plan: text('plan') }),
            ...(cancel
              ? { extraordinary, reason: text('reason'), wishedEnd: later ? text('wishedEnd') : undefined }
              : {}),
          },
        }),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-5">
      <p>
        {cancel
          ? t('Hier kannst du dein Premium-Abo kündigen. Du bekommst sofort eine Bestätigung per E-Mail.')
          : t(
              'Hier kannst du deinen Premium-Kauf innerhalb von 14 Tagen widerrufen. Dein Abo endet dann sofort und du bekommst dein Geld automatisch zurück. Hast du beim Kauf den sofortigen Beginn verlangt, ziehen wir die genutzte Zeit anteilig ab.',
            )}
      </p>
      {!loggedIn && (
        <Alert variant="info">
          {t('Angemeldet geht es am schnellsten, du kannst das Formular aber auch ohne Anmeldung nutzen.')}{' '}
          <a href={loginUrl(cancel ? '/cancel' : '/withdraw')} className="underline">
            {t('Mit Discord anmelden')}
          </a>
        </Alert>
      )}

      {prefill.contracts.length > 0 && (
        <Field id="contract" label={t('Vertrag')}>
          <NativeSelect id="contract" value={contract} onChange={(e) => setContract(e.target.value)}>
            {prefill.contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {t('{label} (seit {date})', {
                  label: c.label,
                  date: new Date(c.since).toLocaleDateString(intlLocale()),
                })}
              </option>
            ))}
            <option value="">{t('Anderer Vertrag')}</option>
          </NativeSelect>
        </Field>
      )}
      {!contract && (
        <>
          <Field id="plan" label={t('Vertrag')}>
            <NativeSelect id="plan" name="plan" required defaultValue="">
              <option value="" disabled>
                {t('Bitte wählen…')}
              </option>
              <option value="premium-month">{t('Premium, Monatsabo')}</option>
              <option value="premium-year">{t('Premium, Jahresabo')}</option>
              <option value="plus-month">{t('Premium Plus, Monatsabo')}</option>
              <option value="plus-year">{t('Premium Plus, Jahresabo')}</option>
            </NativeSelect>
          </Field>
          <Field id="discord" label={t('Discord-Benutzername oder Discord-ID')}>
            <Input id="discord" name="discord" required maxLength={100} />
          </Field>
        </>
      )}
      <Field id="name" label={t('Dein Name')}>
        <Input
          id="name"
          name="name"
          required
          maxLength={100}
          autoComplete="name"
          defaultValue={prefill.name}
        />
      </Field>
      <Field id="email" label={t('E-Mail für die Bestätigung (am besten die vom Kauf)')}>
        <Input
          id="email"
          name="email"
          type="email"
          required
          maxLength={200}
          autoComplete="email"
          defaultValue={prefill.email}
        />
      </Field>

      {cancel && (
        <>
          <Field id="type" label={t('Art der Kündigung')}>
            <NativeSelect
              id="type"
              value={extraordinary ? 'extra' : 'ordinary'}
              onChange={(e) => setExtraordinary(e.target.value === 'extra')}
            >
              <option value="ordinary">{t('Ordentliche Kündigung')}</option>
              <option value="extra">{t('Außerordentliche Kündigung aus wichtigem Grund')}</option>
            </NativeSelect>
          </Field>
          {extraordinary && (
            <Field id="reason" label={t('Grund der Kündigung')}>
              <Textarea id="reason" name="reason" required maxLength={1000} rows={4} />
            </Field>
          )}
          <Field id="end" label={t('Wann soll der Vertrag enden?')}>
            <NativeSelect
              id="end"
              value={later ? 'later' : 'soon'}
              onChange={(e) => setLater(e.target.value === 'later')}
            >
              <option value="soon">{t('Zum frühestmöglichen Zeitpunkt')}</option>
              <option value="later">{t('Zu einem späteren Datum')}</option>
            </NativeSelect>
          </Field>
          {later && (
            <Field id="wishedEnd" label={t('Gewünschtes Enddatum')}>
              <Input id="wishedEnd" name="wishedEnd" type="date" required />
            </Field>
          )}
        </>
      )}
      {error && <Alert variant="error">{error}</Alert>}
      <Button type="submit" loading={busy}>
        {cancel ? t('jetzt kündigen') : t('Widerruf bestätigen')}
      </Button>
    </form>
  );
}
