'use client';
import { intlLocale } from '@nexora/shared';
import {
  t,
  FEATURES,
  KILL_SWITCH_PREFIX,
  MODULES,
  killSwitchKey,
  type FeatureKey,
  type ModuleKey,
  type PlanTier,
} from '@nexora/shared';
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
  Tabs,
  Td,
  Textarea,
  Th,
  Tr,
  useToast,
} from '@nexora/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Ban,
  Crown,
  FileSignature,
  Flag,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { DeclarationsTab } from '@/components/admin/declarations-tab';
import { TopBar } from '@/components/layout/top-bar';
import { TIER_LABEL } from '@/components/layout/nav';
import { useMe } from '@/hooks/use-me';
import { api, errorMessage } from '@/lib/api';

interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

function useAdminMutation<V>(
  fn: (v: V) => Promise<unknown>,
  invalidate: string[],
  success = t('Gespeichert'),
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(success);
      for (const k of invalidate) void qc.invalidateQueries({ queryKey: ['admin', k] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
}

function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm">
      <span className="mr-auto text-muted-foreground">{t('{total} Einträge', { total })}</span>
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('Zurück')}
      </Button>
      <span>
        {page} / {pages}
      </span>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t('Weiter')}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ Status */
interface StatusDTO {
  users: number;
  guilds: number;
  activeGuilds: number;
  subscriptions: { tier: PlanTier; status: string; count: number }[];
  errors24h: number;
  shards: { id: number; status: string; guilds?: number; ping?: number; updatedAt: number }[];
  maintenance: string | null;
  api: { uptime: number; rssMb: number };
}

function StatusTab() {
  const q = useQuery({
    queryKey: ['admin', 'status'],
    queryFn: () => api<StatusDTO>('/admin/status'),
    refetchInterval: 15_000,
  });
  if (!q.data) return <Skeleton className="h-64" />;
  const d = q.data;
  const stat = (label: string, value: React.ReactNode) => (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </Card>
  );
  return (
    <div className="space-y-6">
      {d.maintenance && (
        <Alert variant="warning" title={t('Wartungsmodus aktiv')}>
          {d.maintenance}
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stat('Benutzer', d.users)}
        {stat(t('Server (gesamt)'), d.guilds)}
        {stat(t('Server mit Bot'), d.activeGuilds)}
        {stat(t('Fehler (24 h)'), d.errors24h)}
        {stat('API-Laufzeit', `${Math.floor(d.api.uptime / 3600)} h`)}
        {stat('API-Speicher', `${d.api.rssMb} MB`)}
      </div>
      <Card className="p-4">
        <p className="mb-3 font-medium">{t('Shards')}</p>
        {d.shards.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('Keine Shard-Daten – läuft der Bot?')}</p>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>{t('Shard')}</Th>
                <Th>{t('Status')}</Th>
                <Th>{t('Server')}</Th>
                <Th>{t('Ping')}</Th>
                <Th>{t('Letztes Signal')}</Th>
              </Tr>
            </THead>
            <TBody>
              {d.shards.map((s) => {
                const stale = Date.now() - s.updatedAt > 120_000;
                return (
                  <Tr key={s.id}>
                    <Td>#{s.id}</Td>
                    <Td>
                      <Badge variant={s.status === 'ready' && !stale ? 'success' : 'destructive'}>
                        {stale ? t('keine Rückmeldung') : s.status}
                      </Badge>
                    </Td>
                    <Td>{s.guilds ?? '—'}</Td>
                    <Td>{s.ping != null ? `${s.ping} ms` : '—'}</Td>
                    <Td className="text-xs">{new Date(s.updatedAt).toLocaleTimeString(intlLocale())}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
      <Card className="p-4">
        <p className="mb-3 font-medium">{t('Abonnements')}</p>
        <div className="flex flex-wrap gap-2">
          {d.subscriptions.length === 0 && (
            <span className="text-sm text-muted-foreground">{t('Keine')}</span>
          )}
          {d.subscriptions.map((s) => (
            <Badge key={`${s.tier}-${s.status}`} variant="secondary">
              {TIER_LABEL[s.tier]} · {s.status}: {s.count}
            </Badge>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ Benutzer */
interface AdminUser {
  id: string;
  username: string;
  globalName: string | null;
  blocked: boolean;
  blockedReason: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  subscriptions: { id: string; tier: PlanTier; status: string; provider: string }[];
}

function UsersTab() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [grant, setGrant] = useState<AdminUser | null>(null);
  const [tier, setTier] = useState<'PREMIUM' | 'PREMIUM_PLUS'>('PREMIUM');
  const [until, setUntil] = useState('');
  const [note, setNote] = useState('');
  const list = useQuery({
    queryKey: ['admin', 'users', page, q],
    queryFn: () =>
      api<Page<AdminUser>>(`/admin/users?page=${page}&pageSize=25${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: keepPreviousData,
  });
  const block = useAdminMutation(
    (v: { id: string; blocked: boolean }) =>
      api(`/admin/users/${v.id}/block`, {
        method: 'POST',
        body: { blocked: v.blocked, reason: v.blocked ? t('Gesperrt durch Administration') : undefined },
      }),
    ['users'],
  );
  const grantSub = useAdminMutation(
    () =>
      api(`/admin/users/${grant!.id}/subscriptions`, {
        method: 'POST',
        body: {
          tier,
          currentPeriodEnd: until ? new Date(until).toISOString() : null,
          note: note || undefined,
        },
      }),
    ['users', 'status'],
    t('Abonnement vergeben'),
  );
  const revoke = useAdminMutation(
    (id: string) => api(`/admin/subscriptions/${id}`, { method: 'DELETE' }),
    ['users', 'status'],
    t('Abonnement widerrufen'),
  );
  return (
    <Card className="p-4">
      <div className="relative mb-4 w-72">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => (setQ(e.target.value), setPage(1))}
          placeholder={t('Name oder ID')}
          className="pl-8"
          aria-label={t('Benutzer suchen')}
        />
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>{t('Benutzer')}</Th>
            <Th>{t('Abos')}</Th>
            <Th>{t('Letzter Login')}</Th>
            <Th>{t('Status')}</Th>
            <Th />
          </Tr>
        </THead>
        <TBody>
          {list.data?.items.map((u) => (
            <Tr key={u.id}>
              <Td>
                <p className="font-medium">{u.globalName ?? u.username}</p>
                <p className="font-mono text-xs text-muted-foreground">{u.id}</p>
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {u.subscriptions.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      <Badge variant={s.status === 'ACTIVE' ? 'premium' : 'secondary'}>
                        {TIER_LABEL[s.tier]} ({s.provider}, {s.status})
                      </Badge>
                      {s.provider === 'manual' && s.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="text-xs text-destructive hover:underline"
                          onClick={() => revoke.mutate(s.id)}
                        >
                          {t('widerrufen')}
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </Td>
              <Td className="text-xs">
                {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString(intlLocale()) : '—'}
              </Td>
              <Td>
                {u.blocked ? (
                  <Badge variant="destructive">{t('gesperrt')}</Badge>
                ) : (
                  <Badge variant="success">{t('aktiv')}</Badge>
                )}
              </Td>
              <Td>
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="outline" onClick={() => setGrant(u)}>
                    <Crown /> {t('Premium')}
                  </Button>
                  <Button
                    size="sm"
                    variant={u.blocked ? 'outline' : 'destructive'}
                    onClick={() => block.mutate({ id: u.id, blocked: !u.blocked })}
                  >
                    <Ban /> {u.blocked ? t('Entsperren') : t('Sperren')}
                  </Button>
                </div>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {list.data && (
        <Pager page={page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
      )}
      <Dialog
        open={Boolean(grant)}
        onOpenChange={(o) => !o && setGrant(null)}
        title={t('Manuelles Abonnement vergeben')}
        description={grant ? t('für {username}', { username: grant.username }) : undefined}
        footer={
          <Button
            onClick={() => grantSub.mutate(undefined, { onSuccess: () => setGrant(null) })}
            loading={grantSub.isPending}
          >
            {t('Vergeben')}
          </Button>
        }
      >
        <div className="space-y-3">
          <NativeSelect
            value={tier}
            onChange={(e) => setTier(e.target.value as 'PREMIUM')}
            aria-label={t('Stufe')}
          >
            <option value="PREMIUM">{t('Premium')}</option>
            <option value="PREMIUM_PLUS">{t('Premium Plus')}</option>
          </NativeSelect>
          <Input
            type="date"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
            aria-label={t('Gültig bis (leer = unbefristet)')}
          />
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('Notiz (z. B. Partnerprogramm)')}
            maxLength={500}
          />
        </div>
      </Dialog>
    </Card>
  );
}

/* ------------------------------------------------------------------ Server */
interface AdminGuild {
  id: string;
  name: string;
  memberCount: number;
  botPresent: boolean;
  premium: {
    tier: PlanTier;
    expiresAt: string | null;
    subscriptionId: string | null;
    note: string | null;
  } | null;
  overrides: { feature: string; limit: number; note: string | null }[];
}

function GuildsTab() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<AdminGuild | null>(null);
  const [tier, setTier] = useState<PlanTier>('FREE');
  const [until, setUntil] = useState('');
  const [feature, setFeature] = useState<FeatureKey>('automod.rules');
  const [limit, setLimit] = useState(0);
  const list = useQuery({
    queryKey: ['admin', 'guilds', page, q],
    queryFn: () =>
      api<Page<AdminGuild>>(
        `/admin/guilds?page=${page}&pageSize=25${q ? `&q=${encodeURIComponent(q)}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  });
  const setPremium = useAdminMutation(
    () =>
      api(`/admin/guilds/${edit!.id}/premium`, {
        method: 'PUT',
        body: { tier, expiresAt: until ? new Date(until).toISOString() : null },
      }),
    ['guilds'],
    t('Premium gesetzt'),
  );
  const setOverride = useAdminMutation(
    () => api(`/admin/guilds/${edit!.id}/overrides/${feature}`, { method: 'PUT', body: { limit } }),
    ['guilds'],
    t('Override gespeichert'),
  );
  const delOverride = useAdminMutation(
    (f: string) => api(`/admin/guilds/${edit!.id}/overrides/${f}`, { method: 'DELETE' }),
    ['guilds'],
    t('Override entfernt'),
  );
  const overridable = (Object.keys(FEATURES) as FeatureKey[]).filter(
    (k) => (FEATURES[k] as { overridable: boolean }).overridable,
  );
  const current = edit ? (list.data?.items.find((g) => g.id === edit.id) ?? edit) : null;
  return (
    <Card className="p-4">
      <div className="relative mb-4 w-72">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => (setQ(e.target.value), setPage(1))}
          placeholder={t('Name oder ID')}
          className="pl-8"
          aria-label={t('Server suchen')}
        />
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>{t('Server')}</Th>
            <Th>{t('Mitglieder')}</Th>
            <Th>{t('Bot')}</Th>
            <Th>{t('Premium')}</Th>
            <Th />
          </Tr>
        </THead>
        <TBody>
          {list.data?.items.map((g) => (
            <Tr key={g.id}>
              <Td>
                <p className="font-medium">{g.name}</p>
                <p className="font-mono text-xs text-muted-foreground">{g.id}</p>
              </Td>
              <Td className="tabular-nums">{g.memberCount.toLocaleString(intlLocale())}</Td>
              <Td>
                {g.botPresent ? (
                  <Badge variant="success">{t('ja')}</Badge>
                ) : (
                  <Badge variant="secondary">{t('nein')}</Badge>
                )}
              </Td>
              <Td>
                {g.premium ? (
                  <Badge variant="premium">
                    {TIER_LABEL[g.premium.tier]}
                    {g.premium.subscriptionId ? '' : ' (manuell)'}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">{t('Free')}</span>
                )}
                {g.overrides.length > 0 && (
                  <Badge variant="outline" className="ml-1">
                    {t('{count} Overrides', { count: g.overrides.length })}
                  </Badge>
                )}
              </Td>
              <Td className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEdit(g);
                    setTier(g.premium?.tier ?? 'FREE');
                    setUntil(g.premium?.expiresAt?.slice(0, 10) ?? '');
                  }}
                >
                  {t('Verwalten')}
                </Button>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {list.data && (
        <Pager page={page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
      )}
      {current && (
        <Dialog
          open
          onOpenChange={(o) => !o && setEdit(null)}
          title={current.name}
          description={current.id}
          className="max-w-2xl"
        >
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('Premium manuell setzen')}</p>
              <div className="flex flex-wrap gap-2">
                <NativeSelect
                  value={tier}
                  onChange={(e) => setTier(e.target.value as PlanTier)}
                  className="w-44"
                  aria-label={t('Stufe')}
                >
                  <option value="FREE">{t('Free')}</option>
                  <option value="PREMIUM">{t('Premium')}</option>
                  <option value="PREMIUM_PLUS">{t('Premium Plus')}</option>
                </NativeSelect>
                <Input
                  type="date"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                  className="w-44"
                  aria-label={t('Ablaufdatum')}
                />
                <Button onClick={() => setPremium.mutate(undefined)} loading={setPremium.isPending}>
                  {t('Speichern')}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('Limit-Overrides')}</p>
              <ul className="space-y-1 text-sm">
                {current.overrides.map((o) => (
                  <li key={o.feature} className="flex items-center gap-2">
                    <code className="text-xs">{o.feature}</code> = {o.limit}
                    <Button size="sm" variant="ghost" onClick={() => delOverride.mutate(o.feature)}>
                      {t('Entfernen')}
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <NativeSelect
                  value={feature}
                  onChange={(e) => setFeature(e.target.value as FeatureKey)}
                  className="w-64"
                  aria-label={t('Feature')}
                >
                  {overridable.map((k) => (
                    <option key={k} value={k}>
                      {t(FEATURES[k].label)}
                    </option>
                  ))}
                </NativeSelect>
                <Input
                  type="number"
                  min={0}
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="w-28"
                  aria-label={t('Limit')}
                />
                <Button
                  variant="outline"
                  onClick={() => setOverride.mutate(undefined)}
                  loading={setOverride.isPending}
                >
                  {t('Setzen')}
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ Flags & Konfiguration */
interface FlagDTO {
  key: string;
  enabled: boolean;
  description: string | null;
  guildIds: string[];
}

function ConfigTab() {
  const flags = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => api<FlagDTO[]>('/admin/feature-flags'),
  });
  const config = useQuery({
    queryKey: ['admin', 'config'],
    queryFn: () => api<{ key: string; value: unknown }[]>('/admin/config'),
  });
  const status = useQuery({ queryKey: ['admin', 'status'], queryFn: () => api<StatusDTO>('/admin/status') });
  const [newFlag, setNewFlag] = useState('');
  const [killModule, setKillModule] = useState<ModuleKey>('automod');
  const [flagEdit, setFlagEdit] = useState<{ flag: FlagDTO; ids: string } | null>(null);
  const parsedFlagIds = (flagEdit?.ids ?? '')
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const flagIdsValid = parsedFlagIds.every((x) => /^\d{17,20}$/.test(x));
  const [slurs, setSlurs] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [maintMsg, setMaintMsg] = useState(
    t('Yukora wird gerade gewartet. Bitte versuche es später erneut.'),
  );
  const saveFlag = useAdminMutation(
    (f: { key: string; enabled: boolean; description?: string | null; guildIds: string[] }) =>
      api(`/admin/feature-flags/${f.key}`, {
        method: 'PUT',
        body: { enabled: f.enabled, description: f.description ?? undefined, guildIds: f.guildIds },
      }),
    ['flags'],
  );
  const saveConfig = useAdminMutation(
    (v: { key: string; value: unknown }) =>
      api(`/admin/config/${v.key}`, { method: 'PUT', body: { value: v.value } }),
    ['config'],
  );
  const maintenance = useAdminMutation(
    (enabled: boolean) => api('/admin/maintenance', { method: 'PUT', body: { enabled, message: maintMsg } }),
    ['status'],
  );
  const cfg = (k: string) => config.data?.find((c) => c.key === k)?.value;
  const slurValue = slurs ?? ((cfg('automod.slurList') as string[] | undefined) ?? []).join('\n');
  const annValue = announcement ?? (cfg('announcement') as string | undefined) ?? '';
  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-4">
        <p className="font-medium">{t('Wartungsmodus')}</p>
        <p className="text-sm text-muted-foreground">
          {t('API antwortet für Nicht-Admins mit 503, der Bot beantwortet Befehle mit einem Hinweis.')}
        </p>
        <Input
          value={maintMsg}
          onChange={(e) => setMaintMsg(e.target.value)}
          maxLength={300}
          aria-label={t('Wartungshinweis')}
        />
        <div className="flex gap-2">
          <Button
            variant="destructive"
            onClick={() => maintenance.mutate(true)}
            loading={maintenance.isPending}
          >
            {t('Aktivieren')}
          </Button>
          <Button
            variant="outline"
            onClick={() => maintenance.mutate(false)}
            disabled={!status.data?.maintenance}
          >
            {t('Deaktivieren')}
          </Button>
          {status.data?.maintenance && <Badge variant="warning">{t('aktiv')}</Badge>}
        </div>
      </Card>
      <Card className="space-y-3 p-4">
        <p className="font-medium">{t('Globale Ankündigung')}</p>
        <p className="text-sm text-muted-foreground">
          {t('Wird allen angemeldeten Benutzern oben im Dashboard angezeigt. Leer = keine.')}
        </p>
        <Textarea
          value={annValue}
          onChange={(e) => setAnnouncement(e.target.value)}
          maxLength={2000}
          rows={2}
        />
        <Button
          onClick={() => saveConfig.mutate({ key: 'announcement', value: annValue })}
          loading={saveConfig.isPending}
        >
          {t('Speichern')}
        </Button>
      </Card>
      <Card className="space-y-3 p-4">
        <p className="font-medium">{t('Slur-Liste (Automod)')}</p>
        <p className="text-sm text-muted-foreground">
          {t(
            'Ein Begriff pro Zeile. Wird von allen Automod-Regeln des Typs „Beleidigungen/Slurs“ verwendet.',
          )}
        </p>
        <Textarea
          value={slurValue}
          onChange={(e) => setSlurs(e.target.value)}
          rows={8}
          className="font-mono text-xs"
        />
        <Button
          onClick={() =>
            saveConfig.mutate({
              key: 'automod.slurList',
              value: slurValue
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          loading={saveConfig.isPending}
        >
          {t('Speichern')}
        </Button>
      </Card>
      <Card className="space-y-3 p-4">
        <p className="font-medium">{t('Feature-Flags & Notschalter')}</p>
        <p className="text-sm text-muted-foreground">
          {t('Aktive Flags gelten global (leere Serverliste) oder nur für die eingetragenen Server.')}{' '}
          <code>{t('disable.<modul>')}</code>{' '}
          {t(
            'ist ein Notschalter: Das Modul gilt in Bot, Worker und API sofort als deaktiviert und lässt sich im Dashboard nicht einschalten – ohne Deployment, Einstellungen bleiben erhalten.',
          )}
        </p>
        {flags.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('Keine Flags angelegt.')}</p>
        )}
        <ul className="space-y-2">
          {flags.data?.map((f) => (
            <li key={f.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-2">
              <code className="text-sm">{f.key}</code>
              {f.key.startsWith(KILL_SWITCH_PREFIX) && (
                <Badge variant={f.enabled ? 'destructive' : 'secondary'}>{t('Notschalter')}</Badge>
              )}
              <span className="flex-1 text-xs text-muted-foreground">
                {f.description ? `${f.description} · ` : ''}
                {f.guildIds.length ? t('{count} Server', { count: f.guildIds.length }) : 'global'}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFlagEdit({ flag: f, ids: f.guildIds.join('\n') })}
              >
                {t('Server')}
              </Button>
              <Switch
                checked={f.enabled}
                aria-label={`${f.key} aktiv`}
                onCheckedChange={(v) => saveFlag.mutate({ ...f, enabled: v })}
              />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            value={killModule}
            onChange={(e) => setKillModule(e.target.value as ModuleKey)}
            className="w-56"
            aria-label={t('Modul für Notschalter')}
          >
            {MODULES.map((m) => (
              <option key={m.key} value={m.key}>
                {t(m.name)}
              </option>
            ))}
          </NativeSelect>
          <Button
            variant="outline"
            disabled={flags.data?.some((f) => f.key === killSwitchKey(killModule))}
            onClick={() =>
              saveFlag.mutate({
                key: killSwitchKey(killModule),
                enabled: false,
                description: t('Notschalter: {name}', {
                  name: MODULES.find((m) => m.key === killModule)?.name,
                }),
                guildIds: [],
              })
            }
          >
            {t('Notschalter anlegen')}
          </Button>
        </div>
        <div className="flex gap-2">
          <Input
            value={newFlag}
            onChange={(e) => setNewFlag(e.target.value.toLowerCase())}
            placeholder="neues.flag"
            className="w-64"
            aria-label={t('Neues Flag')}
          />
          <Button
            variant="outline"
            disabled={!/^[a-z0-9_.-]{2,64}$/.test(newFlag)}
            onClick={() =>
              saveFlag.mutate(
                { key: newFlag, enabled: false, guildIds: [] },
                { onSuccess: () => setNewFlag('') },
              )
            }
          >
            {t('Anlegen')}
          </Button>
        </div>
        <Dialog
          open={flagEdit !== null}
          onOpenChange={(o) => !o && setFlagEdit(null)}
          title={t('Server für {v}', { v: flagEdit?.flag.key ?? '' })}
          description={t('Eine Server-ID pro Zeile. Leer = gilt für alle Server.')}
          footer={
            <Button
              disabled={!flagIdsValid}
              loading={saveFlag.isPending}
              onClick={() =>
                flagEdit &&
                saveFlag.mutate(
                  { ...flagEdit.flag, guildIds: parsedFlagIds },
                  { onSuccess: () => setFlagEdit(null) },
                )
              }
            >
              {t('Speichern')}
            </Button>
          }
        >
          <Textarea
            value={flagEdit?.ids ?? ''}
            onChange={(e) => flagEdit && setFlagEdit({ ...flagEdit, ids: e.target.value })}
            rows={8}
            className="font-mono text-xs"
            aria-label={t('Server-IDs')}
          />
          {!flagIdsValid && (
            <p className="mt-2 text-sm text-destructive">
              {t('Nur Discord-IDs (17–20 Ziffern), eine pro Zeile.')}
            </p>
          )}
        </Dialog>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ Fehler, Audit, Missbrauch */
interface ErrorRow {
  id: string;
  service: string;
  message: string;
  stack: string | null;
  context: unknown;
  createdAt: string;
}

function ErrorsTab() {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<ErrorRow | null>(null);
  const q = useQuery({
    queryKey: ['admin', 'errors', page],
    queryFn: () => api<Page<ErrorRow>>(`/admin/errors?page=${page}&pageSize=50`),
    placeholderData: keepPreviousData,
  });
  return (
    <Card className="p-4">
      {q.data?.items.length === 0 && (
        <EmptyState icon={<ShieldCheck />} title={t('Keine Fehler protokolliert')} />
      )}
      <ul className="divide-y divide-border text-sm">
        {q.data?.items.map((e) => (
          <li key={e.id} className="flex items-center gap-3 py-2">
            <span className="w-36 text-xs text-muted-foreground">
              {new Date(e.createdAt).toLocaleString(intlLocale())}
            </span>
            <Badge variant="destructive">{e.service}</Badge>
            <button
              type="button"
              className="flex-1 truncate text-left hover:text-primary"
              onClick={() => setOpen(e)}
            >
              {e.message}
            </button>
          </li>
        ))}
      </ul>
      {q.data && <Pager page={page} total={q.data.total} pageSize={q.data.pageSize} onPage={setPage} />}
      <Dialog
        open={Boolean(open)}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open?.message ?? ''}
        className="max-w-3xl"
      >
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded bg-muted p-3 text-xs">
          {open?.stack ?? t('Kein Stacktrace')}
        </pre>
        <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-3 text-xs">
          {JSON.stringify(open?.context ?? {}, null, 2)}
        </pre>
      </Dialog>
    </Card>
  );
}

interface AuditRow {
  id: string;
  guildId: string | null;
  actorId: string;
  action: string;
  target: string | null;
  createdAt: string;
}

function AuditTab() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['admin', 'audit', page, q],
    queryFn: () =>
      api<Page<AuditRow>>(`/admin/audit?page=${page}&pageSize=50${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: keepPreviousData,
  });
  const abuse = useQuery({
    queryKey: ['admin', 'abuse'],
    queryFn: () =>
      api<{
        topActors: { actorId: string; actions: number; suspicious: boolean }[];
        rapidLogins: { actorId: string; logins: number }[];
      }>('/admin/abuse'),
  });
  return (
    <div className="space-y-6">
      <Card className="p-4">
        <p className="mb-2 flex items-center gap-2 font-medium">
          <AlertTriangle className="size-4 text-amber-500" /> {t('Auffälligkeiten (24 h)')}
        </p>
        <div className="flex flex-wrap gap-2 text-xs">
          {abuse.data?.topActors
            .filter((a) => a.suspicious)
            .map((a) => (
              <Badge key={a.actorId} variant="destructive">
                {t('{actorId}: {actions} Aktionen', { actorId: a.actorId, actions: a.actions })}
              </Badge>
            ))}
          {abuse.data?.rapidLogins.map((a) => (
            <Badge key={a.actorId} variant="warning">
              {t('{actorId}: {logins} Logins', { actorId: a.actorId, logins: a.logins })}
            </Badge>
          ))}
          {abuse.data &&
            abuse.data.topActors.every((a) => !a.suspicious) &&
            abuse.data.rapidLogins.length === 0 && (
              <span className="text-muted-foreground">{t('Keine Auffälligkeiten.')}</span>
            )}
        </div>
      </Card>
      <Card className="p-4">
        <Input
          value={q}
          onChange={(e) => (setQ(e.target.value), setPage(1))}
          placeholder={t('Benutzer-ID, Server-ID oder Aktionspräfix (z. B. admin.)')}
          className="mb-3 w-96"
          aria-label={t('Audit filtern')}
        />
        <Table>
          <THead>
            <Tr>
              <Th>{t('Zeit')}</Th>
              <Th>{t('Akteur')}</Th>
              <Th>{t('Aktion')}</Th>
              <Th>{t('Server')}</Th>
              <Th>{t('Ziel')}</Th>
            </Tr>
          </THead>
          <TBody>
            {list.data?.items.map((a) => (
              <Tr key={a.id}>
                <Td className="whitespace-nowrap text-xs">
                  {new Date(a.createdAt).toLocaleString(intlLocale())}
                </Td>
                <Td className="font-mono text-xs">{a.actorId}</Td>
                <Td>
                  <Badge variant="secondary">{a.action}</Badge>
                </Td>
                <Td className="font-mono text-xs">{a.guildId ?? '—'}</Td>
                <Td className="font-mono text-xs">{a.target ?? '—'}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
        {list.data && (
          <Pager page={page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
        )}
      </Card>
    </div>
  );
}

type TabKey = 'status' | 'users' | 'guilds' | 'config' | 'contracts' | 'errors' | 'audit';

export function AdminPage() {
  const me = useMe();
  const [tab, setTab] = useState<TabKey>('status');
  if (me.data && !me.data.isPlatformAdmin) {
    return (
      <div className="min-h-dvh">
        <TopBar />
        <div className="mx-auto max-w-xl p-8">
          <Alert variant="error" title={t('Kein Zugriff')}>
            {t('Dieser Bereich ist ausschließlich für Plattform-Administratoren.')}
          </Alert>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-semibold">{t('Administration')}</h1>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            {
              value: 'status',
              label: (
                <span className="flex items-center gap-1.5">
                  <Activity className="size-4" /> {t('Status')}
                </span>
              ),
            },
            {
              value: 'users',
              label: (
                <span className="flex items-center gap-1.5">
                  <Users className="size-4" /> {t('Benutzer')}
                </span>
              ),
            },
            {
              value: 'guilds',
              label: (
                <span className="flex items-center gap-1.5">
                  <Server className="size-4" /> {t('Server')}
                </span>
              ),
            },
            {
              value: 'config',
              label: (
                <span className="flex items-center gap-1.5">
                  <Settings2 className="size-4" /> {t('Konfiguration')}
                </span>
              ),
            },
            {
              value: 'contracts',
              label: (
                <span className="flex items-center gap-1.5">
                  <FileSignature className="size-4" /> {t('Kündigungen')}
                </span>
              ),
            },
            {
              value: 'errors',
              label: (
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="size-4" /> {t('Fehler')}
                </span>
              ),
            },
            {
              value: 'audit',
              label: (
                <span className="flex items-center gap-1.5">
                  <Flag className="size-4" /> {t('Audit & Missbrauch')}
                </span>
              ),
            },
          ]}
        />
        {tab === 'status' && <StatusTab />}
        {tab === 'users' && <UsersTab />}
        {tab === 'guilds' && <GuildsTab />}
        {tab === 'config' && <ConfigTab />}
        {tab === 'contracts' && <DeclarationsTab />}
        {tab === 'errors' && <ErrorsTab />}
        {tab === 'audit' && <AuditTab />}
      </main>
    </div>
  );
}
