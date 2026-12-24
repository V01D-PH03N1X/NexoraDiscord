'use client';
import { intlLocale, t, type BackupPreview, type BackupRestoreState } from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  Input,
  NativeSelect,
  Skeleton,
  useToast,
} from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, History, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { renderInline } from '@/components/discord/markdown';
import { Field } from '@/components/forms/fields';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

interface BackupRow {
  id: string;
  name: string;
  createdBy: string;
  automatic: boolean;
  roleCount: number;
  channelCount: number;
  restore: BackupRestoreState | null;
  createdAt: string;
}

export function BackupsPage() {
  const { meta } = useGuild();
  const auto = meta.entitlements.features['backups.auto'] ?? false;
  return (
    <>
      <PageHeader
        title={t('Server-Backup')}
        description={t(
          'Sichert Rollen, Kanäle, ihre Rechte und die Einstellungen der Module. Nicht enthalten sind Nachrichten, Mitglieder, deren Rollen und die Regeln unter „Befehle & Rechte“.',
        )}
        module="backups"
      />
      <div className="space-y-6">
        <BackupList />
        <ModuleConfigForm module="backups">
          {(f) => (
            <Section title={t('Automatische Backups')}>
              <Field
                label={t('Wie oft?')}
                description={
                  auto
                    ? t(
                        'Ist der Platz voll, ersetzt ein neues automatisches Backup das älteste automatische. Von Hand erstellte bleiben immer.',
                      )
                    : t('Ab Premium verfügbar.')
                }
              >
                <NativeSelect {...f.register('interval')} disabled={!auto} className="block w-56">
                  <option value="off">{t('Aus')}</option>
                  <option value="daily">{t('Täglich')}</option>
                  <option value="weekly">{t('Wöchentlich')}</option>
                </NativeSelect>
              </Field>
            </Section>
          )}
        </ModuleConfigForm>
      </div>
    </>
  );
}

function BackupList() {
  const { guildId } = useGuild();
  const enabled = useSettings().data?.enabled.backups ?? false;
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [restoring, setRestoring] = useState<BackupRow | null>(null);
  const [deleting, setDeleting] = useState<BackupRow | null>(null);
  const key = ['guild', guildId, 'backups'];
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<BackupRow[]>(`/guilds/${guildId}/backups`),
    refetchInterval: (query) =>
      query.state.data?.some((b) => b.restore?.state === 'running') ? 3_000 : 60_000,
  });
  const create = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/backups`, { method: 'POST', body: { name: name.trim() } }),
    onSuccess: () => {
      toast.success(t('Backup erstellt'));
      setName('');
      void refresh();
    },
    onError: (e) => toast.error(t('Backup fehlgeschlagen'), errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/guilds/${guildId}/backups/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Backup gelöscht'));
      setDeleting(null);
      void refresh();
    },
    onError: (e) => toast.error(t('Löschen fehlgeschlagen'), errorMessage(e)),
  });
  const full = useAtLimit('backups.count', q.data?.length ?? 0);
  const busy = q.data?.some((b) => b.restore?.state === 'running') ?? false;
  return (
    <Section
      title={t('Backups')}
      description={t('Wiederherstellen und löschen dürfen nur Mitglieder mit dem Recht „Administrator“.')}
      actions={<LimitBadge used={q.data?.length ?? 0} feature="backups.count" />}
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <div className="min-w-56 flex-1">
          <Field label={t('Name des Backups')}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder={t('z. B. Vor dem Umbau')}
            />
          </Field>
        </div>
        <Button type="submit" disabled={!enabled || full || !name.trim()} loading={create.isPending}>
          <Save /> {t('Backup erstellen')}
        </Button>
      </form>
      {full && (
        <p className="text-xs text-muted-foreground">
          {t('Der Platz ist voll. Lösche ein altes Backup, um ein neues zu erstellen.')}
        </p>
      )}
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.length === 0 && <EmptyState icon={<Archive />} title={t('Noch kein Backup')} />}
      <ul className="space-y-2">
        {q.data?.map((b) => (
          <li key={b.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2 [&_span]:text-foreground">
              <span className="font-medium">{b.name}</span>
              {b.automatic ? (
                <Badge variant="secondary">{t('Automatisch')}</Badge>
              ) : (
                <span className="text-xs">
                  {b.createdBy === '0' ? t('Gelöschtes Konto') : renderInline(`<@${b.createdBy}>`)}
                </span>
              )}
              <span className="text-xs text-muted-foreground">
                {t('Rollen: {roles} · Kanäle: {channels}', {
                  roles: b.roleCount,
                  channels: b.channelCount,
                })}
              </span>
              <time className="ml-auto text-xs text-muted-foreground" dateTime={b.createdAt}>
                {new Date(b.createdAt).toLocaleString(intlLocale())}
              </time>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !enabled}
                aria-label={t('{name} wiederherstellen', { name: b.name })}
                onClick={() => setRestoring(b)}
              >
                <History /> {t('Wiederherstellen')}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={b.restore?.state === 'running'}
                aria-label={t('{name} löschen', { name: b.name })}
                onClick={() => setDeleting(b)}
              >
                <Trash2 />
              </Button>
            </div>
            {b.restore && <RestoreState s={b.restore} />}
          </li>
        ))}
      </ul>
      {restoring && (
        <RestoreDialog
          backup={restoring}
          onClose={() => setRestoring(null)}
          onStarted={() => {
            setRestoring(null);
            void refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t('Backup löschen?')}
        description={t('„{name}“ wird endgültig gelöscht. Dein Server bleibt unverändert.', {
          name: deleting?.name ?? '',
        })}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Section>
  );
}

function RestoreState({ s }: { s: BackupRestoreState }) {
  if (s.state === 'running')
    return (
      <div role="status" className="space-y-1">
        <p>{t('Wird wiederhergestellt: {done} von {total}', { done: s.done, total: s.total })}</p>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${s.total ? (s.done / s.total) * 100 : 100}%` }}
          />
        </div>
      </div>
    );
  return (
    <Alert
      variant={s.state === 'failed' ? 'error' : s.notes.length ? 'warning' : 'success'}
      title={
        s.state === 'failed'
          ? t('Wiederherstellung unvollständig')
          : t('Wiederhergestellt – Rollen: {roles}, Kanäle: {channels}', {
              roles: s.roles,
              channels: s.channels,
            })
      }
    >
      {s.notes.length > 0 && (
        <ul className="list-disc space-y-1 pl-4">
          {s.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}

function NameList({ title, names }: { title: string; names: string[] }) {
  return (
    <div>
      <p className="font-medium">{title}</p>
      <p className="max-h-32 overflow-y-auto text-muted-foreground">
        {names.join(', ') || t('Nichts fehlt.')}
      </p>
    </div>
  );
}

function RestoreDialog({
  backup,
  onClose,
  onStarted,
}: {
  backup: BackupRow;
  onClose: () => void;
  onStarted: () => void;
}) {
  const { guildId } = useGuild();
  const toast = useToast();
  const [settings, setSettings] = useState(false);
  const path = `/guilds/${guildId}/backups/${backup.id}`;
  const preview = useQuery({
    queryKey: ['guild', guildId, 'backup-preview', backup.id],
    queryFn: () => api<BackupPreview>(`${path}/preview`),
    retry: false,
    gcTime: 0,
  });
  const start = useMutation({
    mutationFn: () => api(`${path}/restore`, { method: 'POST', body: { settings } }),
    onSuccess: () => {
      toast.success(t('Wiederherstellung gestartet'));
      onStarted();
    },
    onError: (e) => toast.error(t('Wiederherstellen fehlgeschlagen'), errorMessage(e)),
  });
  const p = preview.data;
  const nothing = p && p.roles.length + p.channels.length === 0 && !settings;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('„{name}“ wiederherstellen', { name: backup.name })}
      description={t(
        'Yukora legt nur an, was fehlt. Vorhandene Rollen und Kanäle werden weder geändert noch gelöscht.',
      )}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button disabled={!p || nothing} loading={start.isPending} onClick={() => start.mutate()}>
            {t('Wiederherstellen')}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {preview.isPending && <Skeleton className="h-24 w-full" />}
        {preview.isError && <Alert variant="error">{errorMessage(preview.error)}</Alert>}
        {p && (
          <>
            <NameList title={t('Fehlende Rollen ({n})', { n: p.roles.length })} names={p.roles} />
            <NameList title={t('Fehlende Kanäle ({n})', { n: p.channels.length })} names={p.channels} />
            {p.reducedRoles.length > 0 && (
              <Alert variant="warning" title={t('Einige Rechte musst du selbst vergeben')}>
                {t('Yukora kann nur Rechte weitergeben, die es selbst hat. Betroffen: {list}', {
                  list: p.reducedRoles.join(', '),
                })}
              </Alert>
            )}
            <p className="text-muted-foreground">
              {t(
                'Neue Kanäle sind leer, neue Rollen hat noch niemand. Einstellungen von Yukora, die auf fehlende Kanäle oder Rollen zeigen, werden automatisch angepasst.',
              )}
            </p>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted">
              <Checkbox
                className="mt-0.5"
                checked={settings}
                onChange={(e) => setSettings(e.target.checked)}
              />
              <span>
                <span className="block font-medium">
                  {t('Auch die Einstellungen von Yukora zurücksetzen')}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(
                    'Überschreibt die jetzigen Moduleinstellungen mit dem Stand des Backups und ergänzt fehlende Regeln, Befehle und Feeds. Module, die damals aus waren, werden ausgeschaltet. Bei den Statistik-Kanälen löscht Yukora dann auch deren Kanäle.',
                  )}
                </span>
              </span>
            </label>
          </>
        )}
      </div>
    </Dialog>
  );
}
