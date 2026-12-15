'use client';
import { Alert, Badge, Button, Dialog, EmptyState, NativeSelect, Switch, TBody, THead, Table, Td, Textarea, Th, Tr, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Trash2, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { ChannelMultiSelect, ChannelSelect, Field, NumberInput, RoleMultiSelect, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, ModuleConfigForm, PageHeader, Section } from './page';

interface LeaderRow {
  rank: number;
  userId: string;
  xp: number;
  messages: number;
  level: number;
  current: number;
  needed: number;
}

export function LevelsPage() {
  const { meta } = useGuild();
  const rewardLimit = meta.entitlements.limits['levels.roleRewards'] ?? 5;
  const multipliers = meta.entitlements.features['levels.multipliers'] ?? false;
  return (
    <>
      <PageHeader title="Levels & XP" description="Mitglieder sammeln XP für Nachrichten (mit Cooldown) und erhalten Level-Belohnungen." module="levels" />
      <div className="space-y-6">
        <ModuleConfigForm module="levels">{(f) => <LevelsForm f={f} rewardLimit={rewardLimit} multipliers={multipliers} />}</ModuleConfigForm>
        <Leaderboard />
      </div>
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function LevelsForm({ f, rewardLimit, multipliers }: { f: any; rewardLimit: number; multipliers: boolean }) {
  const rewards = useFieldArray({ control: f.control, name: 'roleRewards' });
  const chMult = useFieldArray({ control: f.control, name: 'channelMultipliers' });
  const roleMult = useFieldArray({ control: f.control, name: 'roleMultipliers' });
  const mode = f.watch('announce.mode');
  const num = (name: string, min: number, max: number, step = 1, className?: string) => (
    <Controller control={f.control} name={name} render={({ field }) => <NumberInput value={field.value} onChange={field.onChange} min={min} max={max} step={step} className={className} />} />
  );
  return (
    <>
      <Section title="XP-Vergabe">
        <div className="flex flex-wrap gap-4">
          <Field label="XP min.">{num('xpMin', 1, 500)}</Field>
          <Field label="XP max.">{num('xpMax', 1, 1000)}</Field>
          <Field label="Cooldown (Sekunden)">{num('cooldownSeconds', 0, 3600)}</Field>
          <Field label="Kurve: Basis" description="XP für Level 1">{num('curve.base', 10, 10000)}</Field>
          <Field label="Kurve: Zuwachs" description="zusätzliche XP je Level">{num('curve.factor', 0, 1000)}</Field>
        </div>
        <Field label="Ignorierte Kanäle">
          <Controller control={f.control} name="ignoredChannelIds" render={({ field }) => <ChannelMultiSelect value={field.value} onChange={field.onChange} />} />
        </Field>
        <Field label="Ignorierte Rollen">
          <Controller control={f.control} name="ignoredRoleIds" render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />} />
        </Field>
      </Section>
      <Section title="Level-Up-Nachricht">
        <Field label="Ankündigung">
          <NativeSelect {...f.register('announce.mode')}>
            <option value="off">Aus</option>
            <option value="current">Im aktuellen Kanal</option>
            <option value="channel">In festem Kanal</option>
            <option value="dm">Per DM</option>
          </NativeSelect>
        </Field>
        {mode === 'channel' && (
          <Field label="Kanal">
            <Controller control={f.control} name="announce.channelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} />
          </Field>
        )}
        {mode !== 'off' && (
          <Field label="Nachricht" description="{user(mention)}, {level}">
            <Textarea {...f.register('announce.message')} rows={2} maxLength={2000} />
          </Field>
        )}
      </Section>
      <Section
        title="Rollenbelohnungen"
        description={`${rewards.fields.length} / ${rewardLimit < 0 ? '∞' : rewardLimit}`}
        actions={
          <Button size="sm" variant="outline" disabled={rewardLimit >= 0 && rewards.fields.length >= rewardLimit} onClick={() => rewards.append({ level: 5, roleId: '' })}>
            <Plus /> Belohnung
          </Button>
        }
      >
        {rewards.fields.map((r, i) => (
          <div key={r.id} className="flex flex-wrap items-end gap-3">
            <Field label="Level">{num(`roleRewards.${i}.level`, 1, 1000, 1, 'w-24')}</Field>
            <Field label="Rolle" className="min-w-56 flex-1">
              <Controller control={f.control} name={`roleRewards.${i}.roleId`} render={({ field }) => <RoleSelect value={field.value || null} onChange={(v) => field.onChange(v ?? '')} nullable={false} />} />
            </Field>
            <Button variant="ghost" size="icon" aria-label="Entfernen" onClick={() => rewards.remove(i)}>
              <Trash2 />
            </Button>
          </div>
        ))}
        <ToggleRow label="Belohnungen stapeln" description="Aus = nur die höchste erreichte Belohnungsrolle behalten.">
          <Controller control={f.control} name="stackRewards" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
        </ToggleRow>
      </Section>
      <Section title="XP-Multiplikatoren" description={multipliers ? 'Kanal- und Rollenmultiplikatoren (höchster Rollenwert zählt).' : 'Ab Premium verfügbar.'}>
        {!multipliers ? (
          <Alert variant="info">Multiplikatoren sind ein Premium-Feature. Gespeicherte Werte werden ohne Premium vom Bot ignoriert.</Alert>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              {chMult.fields.map((m, i) => (
                <div key={m.id} className="flex items-end gap-2">
                  <Field label="Kanal" className="flex-1">
                    <Controller control={f.control} name={`channelMultipliers.${i}.channelId`} render={({ field }) => <ChannelSelect value={field.value || null} onChange={(v) => field.onChange(v ?? '')} nullable={false} />} />
                  </Field>
                  <Field label="Faktor">{num(`channelMultipliers.${i}.multiplier`, 0, 10, 0.1, 'w-20')}</Field>
                  <Button variant="ghost" size="icon" aria-label="Entfernen" onClick={() => chMult.remove(i)}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button size="sm" variant="outline" onClick={() => chMult.append({ channelId: '', multiplier: 2 })}>
                <Plus /> Kanal
              </Button>
            </div>
            <div className="space-y-2">
              {roleMult.fields.map((m, i) => (
                <div key={m.id} className="flex items-end gap-2">
                  <Field label="Rolle" className="flex-1">
                    <Controller control={f.control} name={`roleMultipliers.${i}.roleId`} render={({ field }) => <RoleSelect value={field.value || null} onChange={(v) => field.onChange(v ?? '')} nullable={false} assignableOnly={false} />} />
                  </Field>
                  <Field label="Faktor">{num(`roleMultipliers.${i}.multiplier`, 0, 10, 0.1, 'w-20')}</Field>
                  <Button variant="ghost" size="icon" aria-label="Entfernen" onClick={() => roleMult.remove(i)}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button size="sm" variant="outline" onClick={() => roleMult.append({ roleId: '', multiplier: 2 })}>
                <Plus /> Rolle
              </Button>
            </div>
          </div>
        )}
      </Section>
    </>
  );
}

function Leaderboard() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<LeaderRow | null>(null);
  const [xp, setXp] = useState(0);
  const [reset, setReset] = useState(false);
  const q = useQuery({
    queryKey: ['guild', guildId, 'leaderboard', page],
    queryFn: () => api<{ items: LeaderRow[]; total: number; pageSize: number }>(`/guilds/${guildId}/levels/leaderboard?page=${page}&pageSize=25`),
  });
  const inv = () => qc.invalidateQueries({ queryKey: ['guild', guildId, 'leaderboard'] });
  const patch = useMutation({
    mutationFn: (body: { setXp?: number; excluded?: boolean; userId: string }) =>
      api(`/guilds/${guildId}/levels/members/${body.userId}`, { method: 'PATCH', body: { setXp: body.setXp, excluded: body.excluded } }),
    onSuccess: () => {
      toast.success('Gespeichert');
      setEdit(null);
      void inv();
    },
    onError: (e) => toast.error('Fehler', errorMessage(e)),
  });
  const resetAll = useMutation({
    mutationFn: () => api<{ deleted: number }>(`/guilds/${guildId}/levels/reset`, { method: 'POST', body: {} }),
    onSuccess: (r) => {
      toast.success(`${r.deleted} Einträge zurückgesetzt`);
      setReset(false);
      void inv();
    },
    onError: (e) => toast.error('Fehler', errorMessage(e)),
  });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  return (
    <Section
      title="Rangliste"
      actions={
        <Button size="sm" variant="destructive" onClick={() => setReset(true)}>
          <RotateCcw /> Alle XP zurücksetzen
        </Button>
      }
    >
      {q.data?.items.length === 0 ? (
        <EmptyState icon={<TrendingUp />} title="Noch keine XP vergeben" />
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>#</Th>
              <Th>Benutzer-ID</Th>
              <Th>Level</Th>
              <Th>XP</Th>
              <Th>Nachrichten</Th>
              <Th />
            </Tr>
          </THead>
          <TBody>
            {q.data?.items.map((r) => (
              <Tr key={r.userId}>
                <Td className="font-semibold">{r.rank}</Td>
                <Td className="font-mono text-xs">{r.userId}</Td>
                <Td>
                  <Badge>{r.level}</Badge>
                </Td>
                <Td className="tabular-nums">{r.xp.toLocaleString('de-DE')}</Td>
                <Td className="tabular-nums">{r.messages.toLocaleString('de-DE')}</Td>
                <Td className="text-right">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="XP bearbeiten"
                    onClick={() => {
                      setEdit(r);
                      setXp(r.xp);
                    }}
                  >
                    <Pencil />
                  </Button>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
      <div className="flex justify-end gap-2 text-sm">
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
      <Dialog
        open={Boolean(edit)}
        onOpenChange={(o) => !o && setEdit(null)}
        title="XP bearbeiten"
        description={edit?.userId}
        footer={
          <>
            <Button variant="outline" onClick={() => patch.mutate({ userId: edit!.userId, excluded: true })}>
              Von Rangliste ausschließen
            </Button>
            <Button onClick={() => patch.mutate({ userId: edit!.userId, setXp: xp })} loading={patch.isPending}>
              Speichern
            </Button>
          </>
        }
      >
        <Field label="XP">
          <NumberInput value={xp} onChange={setXp} min={0} max={100000000} className="w-48" />
        </Field>
      </Dialog>
      <ConfirmDialog
        open={reset}
        onOpenChange={setReset}
        title="Alle XP zurücksetzen?"
        description="Dies kann nicht rückgängig gemacht werden."
        confirmLabel="Zurücksetzen"
        onConfirm={() => resetAll.mutate()}
        loading={resetAll.isPending}
      />
    </Section>
  );
}
