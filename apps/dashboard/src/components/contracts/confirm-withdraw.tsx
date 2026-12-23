'use client';
import { intlLocale, t } from '@nexora/shared';
import { Alert, Button } from '@nexora/ui';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { loadSession } from './session';

/** Ziel des Links aus der E-Mail. Erst der Klick löst aus, damit Link-Scanner nichts bestätigen. */
export function ConfirmWithdraw() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ status: string; refundCents: number | null } | null>(null);
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await loadSession();
      // Das Token steht hinter #, damit es in keinem Server-Protokoll landet
      setResult(await api('/contracts/confirm', { method: 'POST', body: { token: location.hash.slice(1) } }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (result)
    return (
      <Alert variant="success">
        {result.status === 'DONE'
          ? t('Dein Vertrag ist beendet. Erstattet: {amount}.', {
              amount: ((result.refundCents ?? 0) / 100).toLocaleString(intlLocale(), {
                style: 'currency',
                currency: 'EUR',
              }),
            })
          : t('Danke! Wir bearbeiten deinen Widerruf und melden uns per E-Mail.')}
      </Alert>
    );
  return (
    <>
      <p>
        {t(
          'Mit dem Klick bestätigst du, dass der Widerruf von dir kommt. Dein Abo endet sofort. Dein Geld erhältst du zurück, gegebenenfalls abzüglich der genutzten Zeit.',
        )}
      </p>
      {error && <Alert variant="error">{error}</Alert>}
      <Button onClick={() => void confirm()} loading={busy}>
        {t('Widerruf bestätigen')}
      </Button>
    </>
  );
}
