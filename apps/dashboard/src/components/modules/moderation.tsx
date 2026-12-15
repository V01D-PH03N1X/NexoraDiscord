'use client';
import type { CaseDTO, Paginated } from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  NativeSelect,
  Skeleton,
  Switch,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Tr,
  Textarea,
  useToast,
} from '@nexora/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Pencil, Plus, Trash2, Undo2, UserSearch } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ChannelSelect,
  DurationInput,
  Field,
  formatSeconds,
  NumberInput,
  RoleMultiSelect,
  ToggleRow,
} from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { CaseTypeBadge } from './case-badge';
import { ModuleConfigForm, PageHeader, Section } from './page';
import { t, intlLocale } from '@nexora/shared';

export function ModerationSettings() {
  return (
    <>
      <PageHeader
        title={t('Moderation')}
        description={t(
          'Modlog, Benachrichtigungen, geschützte Rollen und automatische Eskalation von Warnungen.',
        )}
        module="moderation"
      />
      <ModerationStats />
      <ModuleConfigForm module="moderation">{(f) => <ModerationForm f={f} />}</ModuleConfigForm>
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ModerationForm({ f }: { f: any }) {
  const thresholds = useFieldArray({ control: f.control, name: 'warnThresholds' });
  return (
    <>
      <Section title={t('Allgemein')}>
        <Field
          label={t('Modlog-Kanal')}
          description={t('Alle Moderationsaktionen werden hier als Fall protokolliert.')}
        >
          <Controller
            control={f.control}
            name="modlogChannelId"
            render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <ToggleRow
          label={t('Betroffene per DM benachrichtigen')}
          description={t('Mitglied erhält Grund und Dauer der Strafe.')}
        >
          <Controller
            control={f.control}
            name="dmOnAction"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        <ToggleRow
          label={t('Grund erforderlich')}
          description={t('Moderationsbefehle ohne Grund werden abgelehnt.')}
        >
          <Controller
            control={f.control}
            name="requireReason"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        <Field
          label={t('Geschützte Rollen')}
          description={t('Mitglieder mit diesen Rollen können vom Bot nicht bestraft werden.')}
        >
          <Controller
            control={f.control}
            name="protectedRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
      </Section>
      <Section
        title={t('Warnungs-Eskalation')}
        description={t('Automatische Strafe bei Erreichen einer Anzahl aktiver Warnungen.')}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={thresholds.fields.length >= 10}
            onClick={() => thresholds.append({ count: 3, action: 'timeout', durationSeconds: 3600 })}
          >
            <Plus /> {t('Stufe')}
          </Button>
        }
      >
        {thresholds.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('Keine Eskalationsstufen festgelegt.')}</p>
        )}
        {thresholds.fields.map((item, i) => (
          <div key={item.id} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
            <Field label={t('Ab Warnungen')}>
              <Controller
                control={f.control}
                name={`warnThresholds.${i}.count`}
                render={({ field }) => (
                  <NumberInput
                    value={field.value}
                    onChange={field.onChange}
                    min={1}
                    max={100}
                    className="w-24"
                  />
                )}
              />
            </Field>
            <Field label={t('Aktion')}>
              <NativeSelect {...f.register(`warnThresholds.${i}.action`)} className="w-36">
                <option value="timeout">{t('Timeout')}</option>
                <option value="kick">{t('Kick')}</option>
                <option value="ban">{t('Bann')}</option>
                <option value="tempban">{t('Tempbann')}</option>
                <option value="softban">{t('Softban')}</option>
              </NativeSelect>
            </Field>
            <Field label={t('Dauer (Timeout/Tempbann)')}>
              <Controller
                control={f.control}
                name={`warnThresholds.${i}.durationSeconds`}
                render={({ field }) => (
                  <DurationInput value={field.value} onChange={field.onChange} min={60} allowEmpty />
                )}
              />
            </Field>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('Stufe entfernen')}
              onClick={() => thresholds.remove(i)}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Field
          label={t('Warnungen verfallen nach (Tagen)')}
          description={t('0 = Warnungen zählen dauerhaft.')}
        >
          <Controller
            control={f.control}
            name="warnExpiryDays"
            render={({ field }) => (
              <NumberInput value={field.value} onChange={field.onChange} min={0} max={3650} />
            )}
          />
        </Field>
      </Section>
    </>
  );
}

function ModerationStats() {
  const { guildId } = useGuild();
  const q = useQuery({
    queryKey: ['guild', guildId, 'moderation-stats'],
    queryFn: () =>
      api<{
        byType: { type: string; count: number }[];
        byModerator: { moderatorId: string; count: number }[];
        automod: number;
      }>(`/guilds/${guildId}/moderation/stats`),
  });
  if (!q.data || q.data.byType.length === 0) return null;
  return (
    <Card className="mb-6 grid gap-4 p-5 md:grid-cols-[2fr_1fr]">
      <div className="h-48">
        <p className="mb-2 text-sm font-medium">{t('Aktionen der letzten 30 Tage')}</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={q.data.byType}>
            <XAxis dataKey="type" fontSize={11} stroke="var(--muted-foreground)" />
            <YAxis allowDecimals={false} fontSize={11} stroke="var(--muted-foreground)" />
            <Tooltip
              contentStyle={{
                background: 'var(--popover)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Bar dataKey="count" name="Anzahl" fill="var(--primary)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">{t('Aktivste Moderatoren')}</p>
        <ul className="space-y-1 text-sm">
          {q.data.byModerator.map((m) => (
            <li key={m.moderatorId} className="flex justify-between">
              <span className="font-mono text-xs">{m.moderatorId}</span>
              <Badge variant="secondary">{m.count}</Badge>
            </li>
          ))}
          <li className="flex justify-between pt-2 text-muted-foreground">
            {t('Automod')} <Badge variant="secondary">{q.data.automod}</Badge>
          </li>
        </ul>
      </div>
    </Card>
  );
}

const CASE_TYPES = [
  'WARN',
  'UNWARN',
  'TIMEOUT',
  'UNTIMEOUT',
  'KICK',
  'BAN',
  'TEMPBAN',
  'SOFTBAN',
  'UNBAN',
  'NOTE',
  'PURGE',
  'LOCK',
  'UNLOCK',
  'SLOWMODE',
  'NICKNAME',
];

export function CasesPage() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ userId: '', type: '', active: '', automod: '' });
  const [editing, setEditing] = useState<CaseDTO | null>(null);
  const [reason, setReason] = useState('');
  const [profile, setProfile] = useState<string | null>(null);
  const params = new URLSearchParams({ page: String(page), pageSize: '25' });
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  const q = useQuery({
    queryKey: ['guild', guildId, 'cases', params.toString()],
    queryFn: () => api<Paginated<CaseDTO>>(`/guilds/${guildId}/cases?${params}`),
    placeholderData: keepPreviousData,
  });
  const active = useQuery({
    queryKey: ['guild', guildId, 'cases', 'active'],
    queryFn: () => api<CaseDTO[]>(`/guilds/${guildId}/cases/active`),
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['guild', guildId, 'cases'] });
  const saveReason = useMutation({
    mutationFn: () =>
      api(`/guilds/${guildId}/cases/${editing!.caseNumber}`, { method: 'PATCH', body: { reason } }),
    onSuccess: () => {
      toast.success(t('Grund aktualisiert'));
      setEditing(null);
      void invalidate();
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: (c: CaseDTO) =>
      api(`/guilds/${guildId}/cases/${c.caseNumber}/revoke`, { method: 'POST', body: {} }),
    onSuccess: () => {
      toast.success(t('Strafe aufgehoben'));
      void invalidate();
    },
    onError: (e) => toast.error(t('Aufheben fehlgeschlagen'), errorMessage(e)),
  });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  const setFilter = (k: keyof typeof filters, v: string) => {
    setPage(1);
    setFilters((s) => ({ ...s, [k]: v }));
  };

  return (
    <>
      <PageHeader
        title={t('Moderationsfälle')}
        description={t(
          'Alle Fälle mit Fall-ID, inklusive Automod. Gründe nachträglich bearbeiten, Strafen aufheben, Profile ansehen.',
        )}
      />
      {active.data && active.data.length > 0 && (
        <Alert
          variant="info"
          className="mb-4"
          title={t('{count} aktive zeitlich begrenzte Strafe(n)', { count: active.data.length })}
        >
          {active.data.slice(0, 5).map((c) => (
            <span key={c.id} className="mr-3">
              {t('#{caseNumber} {type} {v} bis', {
                caseNumber: c.caseNumber,
                type: c.type,
                v: c.userTag ?? c.userId,
              })}{' '}
              {c.expiresAt ? new Date(c.expiresAt).toLocaleString(intlLocale()) : '—'}
            </span>
          ))}
        </Alert>
      )}
      <Card className="p-4">
        <div className="mb-4 flex flex-wrap gap-2">
          <Input
            placeholder={t('Benutzer-ID')}
            value={filters.userId}
            onChange={(e) => setFilter('userId', e.target.value.replace(/\D/g, ''))}
            className="w-52"
            aria-label={t('Nach Benutzer-ID filtern')}
          />
          <NativeSelect
            value={filters.type}
            onChange={(e) => setFilter('type', e.target.value)}
            className="w-40"
            aria-label={t('Typ')}
          >
            <option value="">{t('Alle Typen')}</option>
            {CASE_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            value={filters.active}
            onChange={(e) => setFilter('active', e.target.value)}
            className="w-36"
            aria-label={t('Status')}
          >
            <option value="">{t('Alle')}</option>
            <option value="true">{t('Aktiv')}</option>
            <option value="false">{t('Inaktiv')}</option>
          </NativeSelect>
          <NativeSelect
            value={filters.automod}
            onChange={(e) => setFilter('automod', e.target.value)}
            className="w-40"
            aria-label={t('Quelle')}
          >
            <option value="">{t('Alle Quellen')}</option>
            <option value="true">{t('Nur Automod')}</option>
            <option value="false">{t('Nur manuell')}</option>
          </NativeSelect>
        </div>
        {q.isPending ? (
          <Skeleton className="h-64" />
        ) : q.isError ? (
          <Alert variant="error">{errorMessage(q.error)}</Alert>
        ) : q.data.items.length === 0 ? (
          <EmptyState icon={<ClipboardList />} title={t('Keine Fälle gefunden')} />
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>{t('Fall')}</Th>
                <Th>{t('Typ')}</Th>
                <Th>{t('Benutzer')}</Th>
                <Th>{t('Moderator')}</Th>
                <Th>{t('Grund')}</Th>
                <Th>{t('Dauer')}</Th>
                <Th>{t('Datum')}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {q.data.items.map((c) => (
                <Tr key={c.id}>
                  <Td className="font-mono text-xs">#{c.caseNumber}</Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      <CaseTypeBadge type={c.type} />
                      {c.automod && <Badge variant="outline">{t('Auto')}</Badge>}
                      {c.active && ['TEMPBAN', 'TIMEOUT', 'WARN'].includes(c.type) && (
                        <Badge variant="secondary">{t('aktiv')}</Badge>
                      )}
                    </div>
                  </Td>
                  <Td>
                    <button
                      type="button"
                      className="text-left hover:text-primary"
                      onClick={() => setProfile(c.userId)}
                    >
                      {c.userTag ?? c.userId}
                    </button>
                  </Td>
                  <Td className="font-mono text-xs">{c.automod ? t('Automod') : c.moderatorId}</Td>
                  <Td className="max-w-64 truncate" title={c.reason ?? ''}>
                    {c.reason ?? <span className="text-muted-foreground">—</span>}
                  </Td>
                  <Td className="text-xs">{formatSeconds(c.durationSeconds)}</Td>
                  <Td className="whitespace-nowrap text-xs">
                    {new Date(c.createdAt).toLocaleString(intlLocale())}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('Grund bearbeiten')}
                        onClick={() => (setEditing(c), setReason(c.reason ?? ''))}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('Profil')}
                        onClick={() => setProfile(c.userId)}
                      >
                        <UserSearch />
                      </Button>
                      {c.active && ['TEMPBAN', 'TIMEOUT', 'WARN', 'BAN'].includes(c.type) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t('Strafe aufheben')}
                          loading={revoke.isPending && revoke.variables?.id === c.id}
                          onClick={() => revoke.mutate(c)}
                        >
                          <Undo2 />
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{t('{v} Fälle', { v: q.data?.total ?? 0 })}</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('Zurück')}
            </Button>
            <span>
              {page} / {pages}
            </span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {t('Weiter')}
            </Button>
          </div>
        </div>
      </Card>
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title={t('Grund für Fall #{caseNumber}', { caseNumber: editing?.caseNumber })}
        footer={
          <Button
            onClick={() => saveReason.mutate()}
            loading={saveReason.isPending}
            disabled={!reason.trim()}
          >
            {t('Speichern')}
          </Button>
        }
      >
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={4} />
      </Dialog>
      {profile && <MemberProfile userId={profile} onClose={() => setProfile(null)} />}
    </>
  );
}

interface ProfileDTO {
  userId: string;
  counts: Record<string, number>;
  activeWarnings: number;
  cases: CaseDTO[];
  notes: { id: string; content: string; authorId: string; createdAt: string }[];
}

function MemberProfile({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState('');
  const key = ['guild', guildId, 'profile', userId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<ProfileDTO>(`/guilds/${guildId}/members/${userId}/moderation`),
  });
  const add = useMutation({
    mutationFn: () =>
      api(`/guilds/${guildId}/members/${userId}/notes`, { method: 'POST', body: { content: note } }),
    onSuccess: () => {
      setNote('');
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(t('Notiz fehlgeschlagen'), errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/guilds/${guildId}/members/${userId}/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('Moderationsprofil')}
      description={`Benutzer-ID ${userId}`}
      className="max-w-2xl"
    >
      {!q.data ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge variant="warning">
              {t('{activeWarnings} aktive Warnungen', { activeWarnings: q.data.activeWarnings })}
            </Badge>
            {Object.entries(q.data.counts).map(([item, n]) => (
              <Badge key={item} variant="secondary">
                {item}: {n}
              </Badge>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{t('Fälle')}</p>
            <ul className="max-h-56 divide-y divide-border overflow-y-auto text-sm">
              {q.data.cases.map((c) => (
                <li key={c.id} className="flex items-center gap-2 py-1.5">
                  <span className="w-12 font-mono text-xs">#{c.caseNumber}</span>
                  <CaseTypeBadge type={c.type} />
                  <span className="flex-1 truncate">{c.reason ?? '—'}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(c.createdAt).toLocaleDateString(intlLocale())}
                  </span>
                </li>
              ))}
              {q.data.cases.length === 0 && (
                <li className="py-2 text-muted-foreground">{t('Keine Fälle.')}</li>
              )}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{t('Interne Notizen')}</p>
            <ul className="mb-2 space-y-2">
              {q.data.notes.map((n) => (
                <li key={n.id} className="flex gap-2 rounded-lg bg-muted p-2 text-sm">
                  <span className="flex-1 whitespace-pre-wrap">{n.content}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t('Notiz löschen')}
                    onClick={() => del.mutate(n.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={t('Notiz hinzufügen (nur für Moderatoren sichtbar)')}
              />
              <Button onClick={() => add.mutate()} disabled={!note.trim()} loading={add.isPending}>
                {t('Hinzufügen')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
