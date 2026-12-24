'use client';
import { intlLocale } from '@nexora/shared';
import {
  t,
  FEATURES,
  PLAN_DISPLAY,
  TIER_RANK,
  moduleOfCommand,
  type FeatureDefinition,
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
  Switch,
  TBody,
  THead,
  Table,
  Td,
  Textarea,
  Th,
  Tr,
  useToast,
} from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Crown, Hash, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ChannelMultiSelect, Field, RoleMultiSelect } from '@/components/forms/fields';
import { NAV, TIER_LABEL } from '@/components/layout/nav';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { liveStore } from '@/lib/live-store';
import { moduleName, PageHeader, PremiumGate, Section } from './page';

/* ------------------------------------------------------------------ Befehlsrechte */
interface CommandPerm {
  command: string;
  enabled: boolean;
  allowedRoleIds: string[];
  deniedRoleIds: string[];
  allowedChannelIds: string[];
  deniedChannelIds: string[];
}

const pageOf = (module: ModuleKey) =>
  NAV.flatMap((s) => s.items).find((i) => i.module === module)?.slug ?? module;

export function CommandsPage() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [edit, setEdit] = useState<CommandPerm | null>(null);
  const settings = useSettings();
  /** Ausgeschaltetes Modul des Befehls: Dann antwortet er trotz eingeschaltetem Schalter nicht. */
  const moduleOff = (command: string) => {
    const module = moduleOfCommand(command);
    return module && settings.data?.enabled[module] === false ? module : undefined;
  };
  const q = useQuery({
    queryKey: ['guild', guildId, 'command-permissions'],
    queryFn: () => api<CommandPerm[]>(`/guilds/${guildId}/command-permissions`),
  });
  const save = useMutation({
    mutationFn: (p: CommandPerm) =>
      api(`/guilds/${guildId}/command-permissions/${p.command}`, {
        method: 'PUT',
        body: {
          enabled: p.enabled,
          allowedRoleIds: p.allowedRoleIds,
          deniedRoleIds: p.deniedRoleIds,
          allowedChannelIds: p.allowedChannelIds,
          deniedChannelIds: p.deniedChannelIds,
        },
      }),
    onSuccess: () => {
      toast.success(t('Befehlsrechte gespeichert'));
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'command-permissions'] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  const restricted = (p: CommandPerm) =>
    p.allowedRoleIds.length +
      p.deniedRoleIds.length +
      p.allowedChannelIds.length +
      p.deniedChannelIds.length >
    0;
  return (
    <>
      <PageHeader
        title={t('Befehle & Rechte')}
        description={t(
          'Slash Commands pro Server aktivieren/deaktivieren und auf Rollen oder Kanäle beschränken. Discord-eigene Standardrechte (z. B. „Mitglieder bannen“ für /ban) gelten zusätzlich; Administratoren sind von diesen Einschränkungen ausgenommen.',
        )}
      />
      <Card>
        <Table>
          <THead>
            <Tr>
              <Th>{t('Befehl')}</Th>
              <Th>{t('Status')}</Th>
              <Th>{t('Einschränkungen')}</Th>
              <Th />
            </Tr>
          </THead>
          <TBody>
            {q.data?.map((p) => {
              const off = moduleOff(p.command);
              return (
                <Tr key={p.command}>
                  <Td className="font-mono">/{p.command}</Td>
                  <Td>
                    <Switch
                      checked={p.enabled}
                      aria-label={`/${p.command} aktiv`}
                      onCheckedChange={(v) => save.mutate({ ...p, enabled: v })}
                    />
                    {off && (
                      <Link
                        href={`/servers/${guildId}/${pageOf(off)}`}
                        className="ml-2 inline-block hover:underline"
                      >
                        <Badge variant="warning">
                          {t('Modul „{name}“ ist aus', { name: moduleName(off) })}
                        </Badge>
                      </Link>
                    )}
                  </Td>
                  <Td>
                    {restricted(p) ? (
                      <Badge variant="warning">{t('eingeschränkt')}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t('keine')}</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t('Bearbeiten')}
                      onClick={() => setEdit(p)}
                    >
                      <Pencil />
                    </Button>
                  </Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </Card>
      {edit && (
        <Dialog
          open
          onOpenChange={(o) => !o && setEdit(null)}
          title={`/${edit.command}`}
          footer={
            <Button onClick={() => save.mutate(edit)} loading={save.isPending}>
              {t('Speichern')}
            </Button>
          }
        >
          <div className="space-y-4">
            <Field label={t('Nur für Rollen')} description={t('Leer = alle')}>
              <RoleMultiSelect
                value={edit.allowedRoleIds}
                onChange={(v) => setEdit({ ...edit, allowedRoleIds: v })}
              />
            </Field>
            <Field label={t('Gesperrte Rollen')}>
              <RoleMultiSelect
                value={edit.deniedRoleIds}
                onChange={(v) => setEdit({ ...edit, deniedRoleIds: v })}
              />
            </Field>
            <Field label={t('Nur in Kanälen')} description={t('Leer = alle')}>
              <ChannelMultiSelect
                value={edit.allowedChannelIds}
                onChange={(v) => setEdit({ ...edit, allowedChannelIds: v })}
              />
            </Field>
            <Field label={t('Gesperrte Kanäle')}>
              <ChannelMultiSelect
                value={edit.deniedChannelIds}
                onChange={(v) => setEdit({ ...edit, deniedChannelIds: v })}
              />
            </Field>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ Branding (Premium Plus) */
interface Branding {
  nickname: string | null;
  bio: string | null;
  avatar: string | null;
  banner: string | null;
  appliedAt: string | null;
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) return reject(new Error(t('Bild zu groß (max. 2 MB)')));
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type))
      return reject(new Error(t('Nur PNG, JPEG, GIF oder WebP')));
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error(t('Datei konnte nicht gelesen werden')));
    r.readAsDataURL(file);
  });
}

export function BrandingPage() {
  return (
    <>
      <PageHeader
        title={t('Bot-Branding')}
        description={t(
          'Nickname, Profilbild, Banner und Bio des Bots nur für diesen Server anpassen (Discord-Funktion für Server-Profile).',
        )}
      />
      <PremiumGate tier="PREMIUM_PLUS" feature="Individuelles Bot-Branding">
        <BrandingForm />
      </PremiumGate>
    </>
  );
}

function BrandingForm() {
  const { guildId } = useGuild();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['guild', guildId, 'branding'],
    queryFn: () => api<Branding>(`/guilds/${guildId}/branding`),
  });
  const [draft, setDraft] = useState<Branding | null>(null);
  const v = draft ?? q.data;
  const save = useMutation({
    mutationFn: (b: Branding) =>
      api<Branding>(`/guilds/${guildId}/branding`, {
        method: 'PUT',
        body: { nickname: b.nickname || null, bio: b.bio || null, avatar: b.avatar, banner: b.banner },
      }),
    onSuccess: () => {
      toast.success(t('Branding angewendet'));
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'branding'] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  if (!v) return null;
  const pick = (key: 'avatar' | 'banner') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setDraft({ ...v, [key]: await readImage(file) });
    } catch (err) {
      toast.error(t('Bild ungültig'), (err as Error).message);
    }
  };
  return (
    <Section
      title={t('Server-Profil des Bots')}
      description={
        v.appliedAt
          ? t('Zuletzt angewendet: {v}', { v: new Date(v.appliedAt).toLocaleString(intlLocale()) })
          : undefined
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Nickname')}>
          <Input
            value={v.nickname ?? ''}
            onChange={(e) => setDraft({ ...v, nickname: e.target.value })}
            maxLength={32}
          />
        </Field>
        <Field label={t('Bio')}>
          <Textarea
            value={v.bio ?? ''}
            onChange={(e) => setDraft({ ...v, bio: e.target.value })}
            maxLength={190}
            rows={2}
          />
        </Field>
        {(['avatar', 'banner'] as const).map((k) => (
          <Field
            key={k}
            label={k === 'avatar' ? t('Profilbild') : t('Banner')}
            description={t('PNG/JPEG/GIF/WebP, max. 2 MB')}
          >
            <div className="flex items-center gap-3">
              {v[k] && (
                <img
                  src={v[k]!}
                  alt=""
                  className={k === 'avatar' ? 'size-14 rounded-full' : 'h-14 w-32 rounded object-cover'}
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted">
                <ImagePlus className="size-4" /> {t('Auswählen')}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  className="sr-only"
                  onChange={pick(k)}
                />
              </label>
              {v[k] && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('Entfernen')}
                  onClick={() => setDraft({ ...v, [k]: null })}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          </Field>
        ))}
      </div>
      <Button onClick={() => save.mutate(v)} loading={save.isPending} disabled={!draft}>
        <Check /> {t('Anwenden')}
      </Button>
    </Section>
  );
}

/* ------------------------------------------------------------------ Premium (Server) */
function fmtLimit(v: number | boolean | undefined) {
  if (typeof v === 'boolean') return v ? <Check className="size-4 text-emerald-500" /> : '—';
  if (v === undefined) return '—';
  if (!Number.isFinite(v) || v < 0) return '∞';
  return v === 0 ? '—' : v.toLocaleString(intlLocale());
}

export function PremiumPage() {
  const { meta } = useGuild();
  const tier = meta.entitlements.tier;
  return (
    <>
      <PageHeader
        title={t('Premium')}
        description={t(
          'Premium wird pro Server über ein Abonnement in deinem Konto zugewiesen. Alle Limits werden serverseitig durchgesetzt.',
        )}
      />
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center gap-4 p-5">
          <Crown className="size-8 text-amber-500" />
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">{t('Aktuelle Stufe dieses Servers')}</p>
            <p className="text-xl font-semibold">{TIER_LABEL[tier]}</p>
          </div>
          <Link
            href="/account#billing"
            className="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-medium text-white"
          >
            {tier === 'FREE' ? t('Upgrade') : t('Abonnement verwalten')}
          </Link>
        </Card>
        <Card>
          <Table>
            <THead>
              <Tr>
                <Th>{t('Funktion')}</Th>
                <Th>{t('Dieser Server')}</Th>
                <Th>{t('Free')}</Th>
                <Th>{t('Premium')}</Th>
                <Th>{t('Premium Plus')}</Th>
              </Tr>
            </THead>
            <TBody>
              {(Object.keys(FEATURES) as FeatureKey[]).map((k) => {
                const def: FeatureDefinition = FEATURES[k];
                const cell = (item: PlanTier) =>
                  def.limits
                    ? fmtLimit(TIER_RANK[item] >= TIER_RANK[def.minTier] ? def.limits[item] : 0)
                    : fmtLimit(TIER_RANK[item] >= TIER_RANK[def.minTier]);
                return (
                  <Tr key={k}>
                    <Td title={t(def.description)}>{t(def.label)}</Td>
                    <Td className="font-medium">
                      {def.limits
                        ? fmtLimit(meta.entitlements.limits[k])
                        : fmtLimit(meta.entitlements.features[k])}
                    </Td>
                    <Td>{cell('FREE')}</Td>
                    <Td>{cell('PREMIUM')}</Td>
                    <Td>{cell('PREMIUM_PLUS')}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </Card>
        <p className="text-xs text-muted-foreground">
          {t('Preise: Premium')} {PLAN_DISPLAY.PREMIUM.monthlyEur.toLocaleString(intlLocale())}{' '}
          {t('€/Monat, Premium Plus')} {PLAN_DISPLAY.PREMIUM_PLUS.monthlyEur.toLocaleString(intlLocale())}{' '}
          {t('€/Monat (inkl. MwSt., jährliche Zahlung günstiger).')}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Audit-Log */
interface AuditRow {
  id: string;
  actorId: string;
  action: string;
  target: string | null;
  metadata: unknown;
  createdAt: string;
}

export function AuditPage() {
  const { guildId } = useGuild();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['guild', guildId, 'audit', page],
    queryFn: () =>
      api<{ items: AuditRow[]; total: number; pageSize: number }>(
        `/guilds/${guildId}/audit?page=${page}&pageSize=50`,
      ),
  });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  return (
    <>
      <PageHeader
        title={t('Audit-Log')}
        description={t(
          'Alle Änderungen über das Dashboard und die API für diesen Server – wer hat wann was geändert.',
        )}
      />
      <Card className="p-4">
        {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
        {q.data?.items.length === 0 && <EmptyState icon={<Hash />} title={t('Noch keine Einträge')} />}
        {q.data && q.data.items.length > 0 && (
          <Table>
            <THead>
              <Tr>
                <Th>{t('Zeit')}</Th>
                <Th>{t('Benutzer')}</Th>
                <Th>{t('Aktion')}</Th>
                <Th>{t('Ziel')}</Th>
              </Tr>
            </THead>
            <TBody>
              {q.data.items.map((a) => (
                <Tr key={a.id}>
                  <Td className="whitespace-nowrap text-xs">
                    {new Date(a.createdAt).toLocaleString(intlLocale())}
                  </Td>
                  <Td className="font-mono text-xs">{a.actorId}</Td>
                  <Td>
                    <Badge variant="secondary">{a.action}</Badge>
                  </Td>
                  <Td className="font-mono text-xs">{a.target ?? '—'}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <div className="mt-3 flex justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('Zurück')}
          </Button>
          <span className="self-center">
            {page} / {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {t('Weiter')}
          </Button>
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ Live-Ereignisse */
const EVENT_LABEL: Record<string, string> = {
  'case.created': 'Neuer Moderationsfall',
  'config.updated': 'Konfiguration geändert',
  'stats.tick': 'Statistik aktualisiert',
  'suggestion.updated': 'Vorschlag aktualisiert',
  'ticket.updated': 'Ticket aktualisiert',
  'giveaway.updated': 'Gewinnspiel aktualisiert',
  'backup.updated': 'Backup aktualisiert',
  'lfg.updated': 'Mitspielersuche aktualisiert',
};

export function LiveEventsPage() {
  const events = useSyncExternalStore(liveStore.subscribe, liveStore.get, liveStore.get);
  const shown = events.filter((e) => e.type !== 'stats.tick');
  return (
    <>
      <PageHeader
        title={t('Live-Ereignisse')}
        description={t(
          'Echtzeit-Ereignisse dieses Servers über WebSocket, seit diese Seite geöffnet ist (z. B. neue Fälle oder Änderungen anderer Admins).',
        )}
        actions={
          <Button size="sm" variant="outline" onClick={() => liveStore.clear()}>
            {t('Leeren')}
          </Button>
        }
      />
      <Card className="p-4">
        {shown.length === 0 ? (
          <EmptyState
            icon={<Bell />}
            title={t('Noch keine Ereignisse')}
            description={t('Neue Ereignisse erscheinen hier automatisch.')}
          />
        ) : (
          <ul className="divide-y divide-border text-sm">
            {shown.map((e, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <span className="w-20 text-xs text-muted-foreground">
                  {new Date(e.receivedAt).toLocaleTimeString(intlLocale())}
                </span>
                <Badge variant="secondary">{t(EVENT_LABEL[e.type] ?? e.type)}</Badge>
                <span className="text-xs text-muted-foreground">
                  {e.type === 'case.created' && t('Fall #{caseId}', { caseId: e.caseId })}
                  {e.type === 'config.updated' &&
                    t('Modul {module} von {by}', { module: e.module, by: e.by })}
                  {e.type === 'suggestion.updated' && `Vorschlag ${e.suggestionId}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
