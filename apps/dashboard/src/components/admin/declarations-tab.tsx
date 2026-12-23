'use client';
import { intlLocale, t } from '@nexora/shared';
import { Alert, Badge, Button, Card, EmptyState, Input, Skeleton, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSignature } from 'lucide-react';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';

interface Declaration {
  id: string;
  kind: 'CANCEL' | 'WITHDRAW';
  status: 'PENDING' | 'AWAITING' | 'REVIEW' | 'SCHEDULED' | 'DONE';
  extraordinary: boolean;
  reason: string | null;
  name: string;
  email: string;
  contract: string;
  discord: string | null;
  stripeSubscriptionId: string | null;
  endsAt: string | null;
  refundCents: number | null;
  lastError: string | null;
  createdAt: string;
}

const STATUS: Record<Declaration['status'], () => string> = {
  PENDING: () => t('wird ausgeführt'),
  AWAITING: () => t('wartet auf Bestätigung'),
  REVIEW: () => t('zu prüfen'),
  SCHEDULED: () => t('vorgemerkt'),
  DONE: () => t('erledigt'),
};

function Item({ d }: { d: Declaration }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [subId, setSubId] = useState('');
  const open = d.status === 'REVIEW' || d.status === 'AWAITING';
  const act = useMutation({
    mutationFn: (action: 'approve' | 'close') =>
      api(`/admin/declarations/${d.id}/${action}`, {
        method: 'POST',
        body: subId.trim() ? { stripeSubscriptionId: subId.trim() } : {},
      }),
    onSuccess: () => {
      toast.success(t('Gespeichert'));
      void qc.invalidateQueries({ queryKey: ['admin', 'declarations'] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  const approve =
    d.kind === 'WITHDRAW'
      ? t('Beenden und voll erstatten')
      : d.extraordinary
        ? t('Sofort beenden und Rest erstatten')
        : t('Kündigung ausführen');
  return (
    <Card className="space-y-2 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{d.kind === 'WITHDRAW' ? t('Widerruf') : t('Kündigung')}</span>
        {d.extraordinary && <Badge variant="warning">{t('außerordentlich')}</Badge>}
        <Badge variant={open ? 'warning' : 'secondary'}>{STATUS[d.status]()}</Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          {new Date(d.createdAt).toLocaleString(intlLocale())}
        </span>
      </div>
      <p className="break-words">
        {[d.contract, d.name, d.email, d.discord, d.stripeSubscriptionId].filter(Boolean).join(' · ')}
      </p>
      {d.reason && <p className="whitespace-pre-wrap break-words text-muted-foreground">{d.reason}</p>}
      {d.endsAt && <p>{t('Ende: {date}', { date: new Date(d.endsAt).toLocaleDateString(intlLocale()) })}</p>}
      {d.refundCents !== null && (
        <p>
          {t('Erstattet: {amount}', {
            amount: (d.refundCents / 100).toLocaleString(intlLocale(), {
              style: 'currency',
              currency: 'EUR',
            }),
          })}
        </p>
      )}
      {d.lastError && <p className="break-words text-destructive">{d.lastError}</p>}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          {!d.stripeSubscriptionId && (
            <Input
              className="w-64"
              value={subId}
              onChange={(e) => setSubId(e.target.value)}
              placeholder="sub_…"
              aria-label={t('Abo-ID aus Stripe')}
            />
          )}
          <Button
            size="sm"
            disabled={act.isPending || (!d.stripeSubscriptionId && !subId.trim())}
            onClick={() => act.mutate('approve')}
          >
            {approve}
          </Button>
          <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate('close')}>
            {t('Ohne Aktion schließen')}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Kündigungen und Widerrufe. Offen ist nur, was nicht automatisch erledigt werden konnte. */
export function DeclarationsTab() {
  const q = useQuery({
    queryKey: ['admin', 'declarations'],
    queryFn: () => api<Declaration[]>('/admin/declarations'),
  });
  if (q.isError) return <Alert variant="error">{errorMessage(q.error)}</Alert>;
  if (!q.data) return <Skeleton className="h-64" />;
  if (q.data.length === 0)
    return <EmptyState icon={<FileSignature />} title={t('Keine Kündigungen oder Widerrufe')} />;
  return (
    <div className="space-y-3">
      {q.data.map((d) => (
        <Item key={d.id} d={d} />
      ))}
    </div>
  );
}
