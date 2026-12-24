'use client';
import {
  GIVEAWAY_MAX_SECONDS,
  GIVEAWAY_MIN_SECONDS,
  intlLocale,
  t,
  type GiveawayInput,
} from '@nexora/shared';
import { Alert, Badge, Button, Dialog, EmptyState, Input, Textarea, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dices, Gift, PartyPopper, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Controller } from 'react-hook-form';
import { renderInline } from '@/components/discord/markdown';
import {
  ChannelSelect,
  DurationInput,
  Field,
  NumberInput,
  RoleMultiSelect,
  RoleSelect,
  ToggleRow,
} from '@/components/forms/fields';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { FormSwitch } from './counting-quiz';
import { ConfirmDialog, LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

interface GiveawayRow {
  id: string;
  channelId: string;
  messageId: string | null;
  prize: string;
  winnerCount: number;
  status: 'RUNNING' | 'ENDED' | 'CANCELLED';
  winnerIds: string[];
  endsAt: string;
  endedAt: string | null;
  entries: number;
}
type Action = 'end' | 'reroll' | 'cancel';

const newGiveaway = (): GiveawayInput => ({
  channelId: '',
  prize: '',
  description: '',
  winnerCount: 1,
  durationSeconds: 86_400,
  requiredRoleId: null,
  minLevel: 0,
});

export function GiveawaysPage() {
  return (
    <>
      <PageHeader
        title={t('Gewinnspiele')}
        description={t(
          'Mitglieder nehmen per Knopf teil, Yukora lost zum gewählten Zeitpunkt aus und gibt das Ergebnis bekannt.',
        )}
        module="giveaways"
      />
      <div className="space-y-6">
        <GiveawayList />
        <ModuleConfigForm module="giveaways">
          {(f) => (
            <Section title={t('Einstellungen')}>
              <Field
                label={t('Rollen, die Gewinnspiele starten dürfen')}
                description={t('Wer den Server verwalten darf, kann es immer.')}
              >
                <Controller
                  control={f.control}
                  name="managerRoleIds"
                  render={({ field }) => (
                    <RoleMultiSelect value={field.value} onChange={field.onChange} max={10} />
                  )}
                />
              </Field>
              <ToggleRow
                label={t('Gewinner per DM benachrichtigen')}
                description={t('Zusätzlich zur Erwähnung im Kanal.')}
              >
                <FormSwitch control={f.control} name="dmWinners" />
              </ToggleRow>
            </Section>
          )}
        </ModuleConfigForm>
      </div>
    </>
  );
}

function GiveawayList() {
  const { guildId } = useGuild();
  const enabled = useSettings().data?.enabled.giveaways ?? false;
  const qc = useQueryClient();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<{ row: GiveawayRow; action: Action } | null>(null);
  const key = ['guild', guildId, 'giveaways'];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<GiveawayRow[]>(`/guilds/${guildId}/giveaways`),
    refetchInterval: 30_000,
  });
  const act = useMutation({
    mutationFn: ({ row, action }: { row: GiveawayRow; action: Action }) =>
      api(`/guilds/${guildId}/giveaways/${row.id}/${action}`, { method: 'POST', body: {} }),
    onSuccess: (_d, v) => {
      toast.success(
        v.action === 'end'
          ? t('Gewinnspiel beendet')
          : v.action === 'reroll'
            ? t('Neu ausgelost')
            : t('Gewinnspiel abgebrochen'),
      );
      setTarget(null);
    },
    onError: (e) => toast.error(t('Aktion fehlgeschlagen'), errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  const active = q.data?.filter((g) => g.status === 'RUNNING').length ?? 0;
  const full = useAtLimit('giveaways.active', active);
  return (
    <Section
      title={t('Deine Gewinnspiele')}
      description={t('Beendete Gewinnspiele samt Teilnahmen löscht Yukora nach 90 Tagen.')}
      actions={
        <div className="flex items-center gap-2">
          <LimitBadge used={active} feature="giveaways.active" />
          <Button size="sm" disabled={!enabled || full} onClick={() => setCreating(true)}>
            <Plus /> {t('Neues Gewinnspiel')}
          </Button>
        </div>
      }
    >
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.length === 0 && (
        <EmptyState
          icon={<Gift />}
          title={t('Noch keine Gewinnspiele')}
          description={t('Starte eines hier oder in Discord mit /giveaway start.')}
        />
      )}
      <ul className="space-y-2">
        {q.data?.map((g) => (
          <li key={g.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{g.prize}</span>
              <Badge variant={g.status === 'RUNNING' ? 'success' : 'secondary'}>
                {g.status === 'RUNNING' ? t('Läuft') : g.status === 'ENDED' ? t('Beendet') : t('Abgebrochen')}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {t('Teilnahmen: {n}', { n: g.entries })} · {t('Plätze: {n}', { n: g.winnerCount })}
              </span>
              <time className="ml-auto text-xs text-muted-foreground" dateTime={g.endedAt ?? g.endsAt}>
                {g.status === 'RUNNING'
                  ? t('Endet am {date}', { date: new Date(g.endsAt).toLocaleString(intlLocale()) })
                  : new Date(g.endedAt ?? g.endsAt).toLocaleString(intlLocale())}
              </time>
            </div>
            {g.status === 'ENDED' && (
              // Die Farben der Erwähnungen sind für die dunkle Discord-Vorschau gemacht
              <p className="mt-2 flex flex-wrap gap-x-2 [&_span]:text-foreground">
                {g.winnerIds.length ? (
                  <>
                    {t('Gewonnen:')}
                    {g.winnerIds.map((id) => (
                      <span key={id}>{renderInline(`<@${id}>`)}</span>
                    ))}
                  </>
                ) : (
                  t('Niemand konnte ausgelost werden.')
                )}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {g.messageId && (
                <a
                  href={`https://discord.com/channels/${guildId}/${g.channelId}/${g.messageId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                  aria-label={t('{name} in Discord öffnen', { name: g.prize })}
                >
                  {t('In Discord öffnen')}
                </a>
              )}
              {g.status === 'RUNNING' && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('{name} jetzt auslosen', { name: g.prize })}
                    onClick={() => setTarget({ row: g, action: 'end' })}
                  >
                    <PartyPopper /> {t('Jetzt auslosen')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('{name} abbrechen', { name: g.prize })}
                    onClick={() => setTarget({ row: g, action: 'cancel' })}
                  >
                    <X /> {t('Abbrechen')}
                  </Button>
                </>
              )}
              {g.status === 'ENDED' && (
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={t('{name}: neu auslosen', { name: g.prize })}
                  onClick={() => setTarget({ row: g, action: 'reroll' })}
                >
                  <Dices /> {t('Neu auslosen')}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={
          target?.action === 'end'
            ? t('Jetzt auslosen?')
            : target?.action === 'reroll'
              ? t('Eine weitere Person auslosen?')
              : t('Gewinnspiel abbrechen?')
        }
        description={
          target?.action === 'end'
            ? t('Das Gewinnspiel endet sofort und das Ergebnis erscheint in Discord.')
            : target?.action === 'reroll'
              ? t(
                  'Wer schon gewonnen hat, wird nicht noch einmal gezogen. Yukora gibt das Ergebnis im Kanal bekannt.',
                )
              : t('Es wird niemand ausgelost. Das lässt sich nicht rückgängig machen.')
        }
        confirmLabel={
          target?.action === 'end'
            ? t('Auslosen')
            : target?.action === 'reroll'
              ? t('Neu auslosen')
              : t('Gewinnspiel beenden')
        }
        loading={act.isPending}
        onConfirm={() => target && act.mutate(target)}
      />
    </Section>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState(newGiveaway);
  const set = (part: Partial<GiveawayInput>) => setV((old) => ({ ...old, ...part }));
  const create = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/giveaways`, { method: 'POST', body: v }),
    onSuccess: () => {
      toast.success(t('Gewinnspiel gestartet'));
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'giveaways'] });
      onClose();
    },
    onError: (e) => toast.error(t('Starten fehlgeschlagen'), errorMessage(e)),
  });
  const inTime = v.durationSeconds >= GIVEAWAY_MIN_SECONDS && v.durationSeconds <= GIVEAWAY_MAX_SECONDS;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('Neues Gewinnspiel')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button
            disabled={!v.prize.trim() || !v.channelId || !inTime}
            loading={create.isPending}
            onClick={() => create.mutate()}
          >
            {t('Starten')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('Was gibt es zu gewinnen?')}>
          <Input
            value={v.prize}
            onChange={(e) => set({ prize: e.target.value })}
            maxLength={200}
            placeholder={t('z. B. 1 Monat Discord Nitro')}
          />
        </Field>
        <Field label={t('Kanal')}>
          <ChannelSelect value={v.channelId || null} onChange={(id) => set({ channelId: id ?? '' })} />
        </Field>
        <Field label={t('Dauer')} error={inTime ? undefined : t('Möglich sind 1 Minute bis 60 Tage.')}>
          <DurationInput value={v.durationSeconds} onChange={(s) => set({ durationSeconds: s ?? 86_400 })} />
        </Field>
        <Field label={t('Anzahl der Gewinner')}>
          <NumberInput
            value={v.winnerCount}
            onChange={(n) => set({ winnerCount: n ?? 1 })}
            min={1}
            max={20}
            className="block w-32"
          />
        </Field>
        <Field label={t('Beschreibung (optional)')}>
          <Textarea
            value={v.description}
            onChange={(e) => set({ description: e.target.value })}
            maxLength={1000}
            rows={3}
          />
        </Field>
        <Field label={t('Nur mit dieser Rolle (optional)')}>
          <RoleSelect
            value={v.requiredRoleId}
            onChange={(id) => set({ requiredRoleId: id })}
            assignableOnly={false}
          />
        </Field>
        <Field label={t('Mindestlevel')} description={t('0 = egal. Braucht das Modul „Levels & XP“.')}>
          <NumberInput
            value={v.minLevel}
            onChange={(n) => set({ minLevel: n ?? 0 })}
            min={0}
            max={500}
            className="block w-32"
          />
        </Field>
      </div>
    </Dialog>
  );
}
