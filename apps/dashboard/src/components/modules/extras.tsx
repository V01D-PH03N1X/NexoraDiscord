'use client';
import { FEATURES, PLAN_DISPLAY, TIER_RANK, type FeatureDefinition, type FeatureKey, type PlanTier } from '@nexora/shared';
import { Alert, Badge, Button, Card, Dialog, EmptyState, Input, Switch, TBody, THead, Table, Td, Textarea, Th, Tr, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Crown, Hash, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ChannelMultiSelect, Field, RoleMultiSelect } from '@/components/forms/fields';
import { TIER_LABEL } from '@/components/layout/nav';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { liveStore } from '@/lib/live-store';
import { PageHeader, PremiumGate, Section } from './page';

/* ------------------------------------------------------------------ Befehlsrechte */
interface CommandPerm {
  command: string;
  enabled: boolean;
  allowedRoleIds: string[];
  deniedRoleIds: string[];
  allowedChannelIds: string[];
  deniedChannelIds: string[];
}

export function CommandsPage() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [edit, setEdit] = useState<CommandPerm | null>(null);
  const q = useQuery({ queryKey: ['guild', guildId, 'command-permissions'], queryFn: () => api<CommandPerm[]>(`/guilds/${guildId}/command-permissions`) });
  const save = useMutation({
    mutationFn: (p: CommandPerm) =>
      api(`/guilds/${guildId}/command-permissions/${p.command}`, {
        method: 'PUT',
        body: { enabled: p.enabled, allowedRoleIds: p.allowedRoleIds, deniedRoleIds: p.deniedRoleIds, allowedChannelIds: p.allowedChannelIds, deniedChannelIds: p.deniedChannelIds },
      }),
    onSuccess: () => {
      toast.success('Befehlsrechte gespeichert');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'command-permissions'] });
    },
    onError: (e) => toast.error('Fehler', errorMessage(e)),
  });
  const restricted = (p: CommandPerm) => p.allowedRoleIds.length + p.deniedRoleIds.length + p.allowedChannelIds.length + p.deniedChannelIds.length > 0;
  return (
    <>
      <PageHeader
        title="Befehle & Rechte"
        description="Slash Commands pro Server aktivieren/deaktivieren und auf Rollen oder Kanäle beschränken. Discord-eigene Standardrechte (z. B. „Mitglieder bannen“ für /ban) gelten zusätzlich; Administratoren sind von diesen Einschränkungen ausgenommen."
      />
      <Card>
        <Table>
          <THead>
            <Tr>
              <Th>Befehl</Th>
              <Th>Status</Th>
              <Th>Einschränkungen</Th>
              <Th />
            </Tr>
          </THead>
          <TBody>
            {q.data?.map((p) => (
              <Tr key={p.command}>
                <Td className="font-mono">/{p.command}</Td>
                <Td>
                  <Switch checked={p.enabled} aria-label={`/${p.command} aktiv`} onCheckedChange={(v) => save.mutate({ ...p, enabled: v })} />
                </Td>
                <Td>{restricted(p) ? <Badge variant="warning">eingeschränkt</Badge> : <span className="text-xs text-muted-foreground">keine</span>}</Td>
                <Td className="text-right">
                  <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => setEdit(p)}>
                    <Pencil />
                  </Button>
                </Td>
              </Tr>
            ))}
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
              Speichern
            </Button>
          }
        >
          <div className="space-y-4">
            <Field label="Nur für Rollen" description="Leer = alle">
              <RoleMultiSelect value={edit.allowedRoleIds} onChange={(v) => setEdit({ ...edit, allowedRoleIds: v })} />
            </Field>
            <Field label="Gesperrte Rollen">
              <RoleMultiSelect value={edit.deniedRoleIds} onChange={(v) => setEdit({ ...edit, deniedRoleIds: v })} />
            </Field>
            <Field label="Nur in Kanälen" description="Leer = alle">
              <ChannelMultiSelect value={edit.allowedChannelIds} onChange={(v) => setEdit({ ...edit, allowedChannelIds: v })} />
            </Field>
            <Field label="Gesperrte Kanäle">
              <ChannelMultiSelect value={edit.deniedChannelIds} onChange={(v) => setEdit({ ...edit, deniedChannelIds: v })} />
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
    if (file.size > 2 * 1024 * 1024) return reject(new Error('Bild zu groß (max. 2 MB)'));
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) return reject(new Error('Nur PNG, JPEG, GIF oder WebP'));
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
    r.readAsDataURL(file);
  });
}

export function BrandingPage() {
  return (
    <>
      <PageHeader title="Bot-Branding" description="Nickname, Profilbild, Banner und Bio des Bots nur für diesen Server anpassen (Discord-Funktion für Server-Profile)." />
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
  const q = useQuery({ queryKey: ['guild', guildId, 'branding'], queryFn: () => api<Branding>(`/guilds/${guildId}/branding`) });
  const [draft, setDraft] = useState<Branding | null>(null);
  const v = draft ?? q.data;
  const save = useMutation({
    mutationFn: (b: Branding) => api<Branding>(`/guilds/${guildId}/branding`, { method: 'PUT', body: { nickname: b.nickname || null, bio: b.bio || null, avatar: b.avatar, banner: b.banner } }),
    onSuccess: () => {
      toast.success('Branding angewendet');
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'branding'] });
    },
    onError: (e) => toast.error('Fehler', errorMessage(e)),
  });
  if (!v) return null;
  const pick = (key: 'avatar' | 'banner') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setDraft({ ...v, [key]: await readImage(file) });
    } catch (err) {
      toast.error('Bild ungültig', (err as Error).message);
    }
  };
  return (
    <Section title="Server-Profil des Bots" description={v.appliedAt ? `Zuletzt angewendet: ${new Date(v.appliedAt).toLocaleString('de-DE')}` : undefined}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nickname">
          <Input value={v.nickname ?? ''} onChange={(e) => setDraft({ ...v, nickname: e.target.value })} maxLength={32} />
        </Field>
        <Field label="Bio">
          <Textarea value={v.bio ?? ''} onChange={(e) => setDraft({ ...v, bio: e.target.value })} maxLength={190} rows={2} />
        </Field>
        {(['avatar', 'banner'] as const).map((k) => (
          <Field key={k} label={k === 'avatar' ? 'Profilbild' : 'Banner'} description="PNG/JPEG/GIF/WebP, max. 2 MB">
            <div className="flex items-center gap-3">
              {v[k] && <img src={v[k]!} alt="" className={k === 'avatar' ? 'size-14 rounded-full' : 'h-14 w-32 rounded object-cover'} />}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted">
                <ImagePlus className="size-4" /> Auswählen
                <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={pick(k)} />
              </label>
              {v[k] && (
                <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => setDraft({ ...v, [k]: null })}>
                  <Trash2 />
                </Button>
              )}
            </div>
          </Field>
        ))}
      </div>
      <Button onClick={() => save.mutate(v)} loading={save.isPending} disabled={!draft}>
        <Check /> Anwenden
      </Button>
    </Section>
  );
}

/* ------------------------------------------------------------------ Premium (Server) */
function fmtLimit(v: number | boolean | undefined) {
  if (typeof v === 'boolean') return v ? <Check className="size-4 text-emerald-500" /> : '—';
  if (v === undefined) return '—';
  if (!Number.isFinite(v) || v < 0) return '∞';
  return v === 0 ? '—' : v.toLocaleString('de-DE');
}

export function PremiumPage() {
  const { meta } = useGuild();
  const tier = meta.entitlements.tier;
  return (
    <>
      <PageHeader title="Premium" description="Premium wird pro Server über ein Abonnement in deinem Konto zugewiesen. Alle Limits werden serverseitig durchgesetzt." />
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center gap-4 p-5">
          <Crown className="size-8 text-amber-500" />
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">Aktuelle Stufe dieses Servers</p>
            <p className="text-xl font-semibold">{TIER_LABEL[tier]}</p>
          </div>
          <Link href="/account#billing" className="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-medium text-white">
            {tier === 'FREE' ? 'Upgrade' : 'Abonnement verwalten'}
          </Link>
        </Card>
        <Card>
          <Table>
            <THead>
              <Tr>
                <Th>Funktion</Th>
                <Th>Dieser Server</Th>
                <Th>Free</Th>
                <Th>Premium</Th>
                <Th>Premium Plus</Th>
              </Tr>
            </THead>
            <TBody>
              {(Object.keys(FEATURES) as FeatureKey[]).map((k) => {
                const def: FeatureDefinition = FEATURES[k];
                const cell = (t: PlanTier) => (def.limits ? fmtLimit(TIER_RANK[t] >= TIER_RANK[def.minTier] ? def.limits[t] : 0) : fmtLimit(TIER_RANK[t] >= TIER_RANK[def.minTier]));
                return (
                  <Tr key={k}>
                    <Td title={def.description}>{def.label}</Td>
                    <Td className="font-medium">{def.limits ? fmtLimit(meta.entitlements.limits[k]) : fmtLimit(meta.entitlements.features[k])}</Td>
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
          Preise: Premium {PLAN_DISPLAY.PREMIUM.monthlyEur.toLocaleString('de-DE')} €/Monat, Premium Plus {PLAN_DISPLAY.PREMIUM_PLUS.monthlyEur.toLocaleString('de-DE')} €/Monat (inkl. MwSt., jährliche Zahlung günstiger).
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
  const q = useQuery({ queryKey: ['guild', guildId, 'audit', page], queryFn: () => api<{ items: AuditRow[]; total: number; pageSize: number }>(`/guilds/${guildId}/audit?page=${page}&pageSize=50`) });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  return (
    <>
      <PageHeader title="Audit-Log" description="Alle Änderungen über das Dashboard und die API für diesen Server – wer hat wann was geändert." />
      <Card className="p-4">
        {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
        {q.data?.items.length === 0 && <EmptyState icon={<Hash />} title="Noch keine Einträge" />}
        {q.data && q.data.items.length > 0 && (
          <Table>
            <THead>
              <Tr>
                <Th>Zeit</Th>
                <Th>Benutzer</Th>
                <Th>Aktion</Th>
                <Th>Ziel</Th>
              </Tr>
            </THead>
            <TBody>
              {q.data.items.map((a) => (
                <Tr key={a.id}>
                  <Td className="whitespace-nowrap text-xs">{new Date(a.createdAt).toLocaleString('de-DE')}</Td>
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
            Zurück
          </Button>
          <span className="self-center">
            {page} / {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Weiter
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
};

export function LiveEventsPage() {
  const events = useSyncExternalStore(liveStore.subscribe, liveStore.get, liveStore.get);
  const shown = events.filter((e) => e.type !== 'stats.tick');
  return (
    <>
      <PageHeader
        title="Live-Ereignisse"
        description="Echtzeit-Ereignisse dieses Servers über WebSocket, seit diese Seite geöffnet ist (z. B. neue Fälle oder Änderungen anderer Admins)."
        actions={
          <Button size="sm" variant="outline" onClick={() => liveStore.clear()}>
            Leeren
          </Button>
        }
      />
      <Card className="p-4">
        {shown.length === 0 ? (
          <EmptyState icon={<Bell />} title="Noch keine Ereignisse" description="Neue Ereignisse erscheinen hier automatisch." />
        ) : (
          <ul className="divide-y divide-border text-sm">
            {shown.map((e, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <span className="w-20 text-xs text-muted-foreground">{new Date(e.receivedAt).toLocaleTimeString('de-DE')}</span>
                <Badge variant="secondary">{EVENT_LABEL[e.type] ?? e.type}</Badge>
                <span className="text-xs text-muted-foreground">
                  {e.type === 'case.created' && `Fall #${e.caseId}`}
                  {e.type === 'config.updated' && `Modul ${e.module} von ${e.by}`}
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
