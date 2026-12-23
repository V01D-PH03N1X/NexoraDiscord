'use client';
import { t, MONTH_NAMES_DE, formatBirthday, validateBirthday, type ModuleConfigs } from '@nexora/shared';
import { Alert, Badge, Button, Dialog, EmptyState, Input, NativeSelect, Switch, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cake, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { MessageEditor } from '@/components/discord/message-editor';
import { ChannelSelect, Field, RoleMultiSelect, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, ModuleConfigForm, PageHeader, Section, useConfirm } from './page';

type Form = UseFormReturn<ModuleConfigs['birthdays']>;

interface BirthdayRow {
  userId: string;
  username: string;
  month: number;
  day: number;
  hasYear: boolean;
  timezone: string | null;
  daysUntil: number;
}

function Hint() {
  return (
    <>
      {t('Variablen:')} <code>{'{user(mention)}'}</code>, <code>{'{user(name)}'}</code>,{' '}
      <code>{'{age}'}</code> ({t('leer, wenn kein Jahr angegeben ist')}), <code>{'{server(name)}'}</code>
    </>
  );
}

export function BirthdaysPage() {
  return (
    <>
      <PageHeader
        title={t('Geburtstage')}
        description={t(
          'Mitglieder tragen ihren Geburtstag mit /birthday set ein. Am Geburtstag gratuliert der Bot im gewählten Kanal und vergibt optional für 24 Stunden eine Geburtstagsrolle.',
        )}
        module="birthdays"
      />
      <div className="space-y-6">
        <ModuleConfigForm module="birthdays">{(f) => <ConfigSections f={f} />}</ModuleConfigForm>
        <BirthdayList />
      </div>
    </>
  );
}

function ConfigSections({ f }: { f: Form }) {
  const sw = (name: 'useMemberTimezone' | 'allowYear' | 'pingMember' | 'listEnabled') => (
    <Controller
      control={f.control}
      name={name}
      render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
    />
  );
  return (
    <>
      <Section title={t('Gratulation')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Kanal')} description={t('Leer = keine Nachricht (nur Rolle)')}>
            <Controller
              control={f.control}
              name="channelId"
              render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label={t('Geburtstagsrolle')} description={t('Wird für 24 Stunden vergeben')}>
            <Controller
              control={f.control}
              name="roleId"
              render={({ field }) => <RoleSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field
            label={t('Uhrzeit')}
            description={t('In der Zeitzone des Mitglieds bzw. des Servers (Allgemein → Zeitzone)')}
          >
            <Controller
              control={f.control}
              name="announceHour"
              render={({ field }) => (
                <NativeSelect value={field.value} onChange={(e) => field.onChange(Number(e.target.value))}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {t('{v}:00 Uhr', { v: String(h).padStart(2, '0') })}
                    </option>
                  ))}
                </NativeSelect>
              )}
            />
          </Field>
          <ToggleRow
            label={t('Mitglied erwähnen')}
            description={t('Pingt das Geburtstagskind in der Nachricht')}
          >
            {sw('pingMember')}
          </ToggleRow>
        </div>
        <div className="mt-4">
          <Controller
            control={f.control}
            name="message"
            render={({ field }) => (
              <MessageEditor
                value={field.value}
                onChange={field.onChange}
                hint={<Hint />}
                variables={['user', 'server', 'age']}
              />
            )}
          />
        </div>
      </Section>
      <Section title={t('Geburtstagsliste')}>
        <ToggleRow
          label={t('Aktuelle Liste im Kanal anzeigen')}
          description={t(
            'Zeigt alle eingetragenen Geburtstage zum Durchblättern im Kanal oben. Die Liste bleibt immer ganz unten und aktualisiert sich von selbst.',
          )}
        >
          {sw('listEnabled')}
        </ToggleRow>
        {f.watch('listEnabled') && !f.watch('channelId') && (
          <Alert variant="warning" title={t('Kanal fehlt')}>
            {t('Wähle oben unter „Gratulation“ einen Kanal, sonst kann die Liste nicht erscheinen.')}
          </Alert>
        )}
      </Section>
      <Section title={t('Eintragen')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ToggleRow
            label={t('Persönliche Zeitzone')}
            description={t('Mitglieder können bei /birthday set ihre Zeitzone angeben')}
          >
            {sw('useMemberTimezone')}
          </ToggleRow>
          <ToggleRow
            label={t('Geburtsjahr erlauben')}
            description={t('Für die Altersanzeige; andere Mitglieder sehen das Jahr nicht')}
          >
            {sw('allowYear')}
          </ToggleRow>
          <Field
            label={t('Erlaubte Rollen')}
            description={t('Nur diese Rollen dürfen einen Geburtstag eintragen (leer = alle)')}
          >
            <Controller
              control={f.control}
              name="allowedRoleIds"
              render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
        </div>
      </Section>
    </>
  );
}

function BirthdayList() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const key = ['guild', guildId, 'birthdays'];
  const list = useQuery({ queryKey: key, queryFn: () => api<BirthdayRow[]>(`/guilds/${guildId}/birthdays`) });
  const remove = useMutation({
    mutationFn: (userId: string) => api(`/guilds/${guildId}/birthdays/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      toast.success(t('Geburtstag gelöscht'));
      confirm.close();
    },
    onError: (e) => toast.error(t('Löschen fehlgeschlagen'), errorMessage(e)),
  });
  const target = list.data?.find((b) => b.userId === confirm.target);

  return (
    <Section
      title={t('Eingetragene Geburtstage')}
      description={
        list.data
          ? t('{count} eingetragen, sortiert nach dem nächsten Geburtstag', { count: list.data.length })
          : undefined
      }
      actions={
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
          <Plus /> {t('Eintragen')}
        </Button>
      }
    >
      {list.data?.length === 0 && (
        <EmptyState
          icon={<Cake />}
          title={t('Noch keine Geburtstage')}
          description={t('Mitglieder tragen ihren Geburtstag mit /birthday set ein.')}
        />
      )}
      <ul className="divide-y divide-border text-sm">
        {list.data?.map((b) => (
          <li key={b.userId} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="w-28 font-medium">{formatBirthday(b.month, b.day)}</span>
            <span className="min-w-32 flex-1">
              {b.username} <span className="font-mono text-xs text-muted-foreground">{b.userId}</span>
            </span>
            {b.daysUntil === 0 ? (
              <Badge variant="success">{t('🎉 heute')}</Badge>
            ) : (
              <span className="text-xs text-muted-foreground">
                {t('in {daysUntil}', { daysUntil: b.daysUntil })} {b.daysUntil === 1 ? t('Tag') : t('Tagen')}
              </span>
            )}
            {b.timezone && <Badge variant="secondary">{b.timezone}</Badge>}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => confirm.ask(b.userId)}
              aria-label={t('Geburtstag löschen')}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={confirm.target !== null}
        onOpenChange={(v) => !v && confirm.close()}
        title={t('Geburtstag löschen?')}
        description={
          target
            ? t('Der Geburtstag von {username} wird entfernt.', { username: target.username })
            : undefined
        }
        loading={remove.isPending}
        onConfirm={() => confirm.target && remove.mutate(confirm.target)}
      />
      <AddBirthdayDialog
        open={adding}
        onOpenChange={setAdding}
        onSaved={() => void qc.invalidateQueries({ queryKey: key })}
      />
    </Section>
  );
}

function AddBirthdayDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const { guildId } = useGuild();
  const toast = useToast();
  const [userId, setUserId] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('1');
  const [year, setYear] = useState('');
  const yearNum = year.trim() === '' ? null : Number(year);
  const idOk = /^\d{17,20}$/.test(userId.trim());
  const dateError = day === '' ? null : validateBirthday(Number(month), Number(day), yearNum);
  const save = useMutation({
    mutationFn: () =>
      api(`/guilds/${guildId}/birthdays/${userId.trim()}`, {
        method: 'PUT',
        body: { month: Number(month), day: Number(day), year: yearNum },
      }),
    onSuccess: () => {
      toast.success(t('Geburtstag gespeichert'));
      onSaved();
      onOpenChange(false);
      setUserId('');
      setDay('');
      setYear('');
    },
    onError: (e) => toast.error(t('Speichern fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('Geburtstag eintragen')}
      description={t(
        'Für ein Mitglied dieses Servers. Die Benutzer-ID findest du in Discord per Rechtsklick → „Benutzer-ID kopieren“ (Entwicklermodus).',
      )}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('Abbrechen')}
          </Button>
          <Button
            disabled={!idOk || day === '' || Boolean(dateError)}
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            {t('Speichern')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <Field label={t('Benutzer-ID')} error={userId && !idOk ? t('Ungültige Discord-ID') : undefined}>
            <Input
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              inputMode="numeric"
              placeholder="123456789012345678"
            />
          </Field>
        </div>
        <Field label={t('Tag (1–31)')}>
          <Input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label={t('Monat')}>
          <NativeSelect value={month} onChange={(e) => setMonth(e.target.value)}>
            {MONTH_NAMES_DE.map((m, i) => (
              <option key={m} value={i + 1}>
                {t(m)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t('Jahr (optional)')}>
          <Input
            type="number"
            min={1900}
            max={new Date().getFullYear()}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </Field>
        {dateError && <p className="text-sm text-destructive sm:col-span-3">{dateError}</p>}
      </div>
    </Dialog>
  );
}
