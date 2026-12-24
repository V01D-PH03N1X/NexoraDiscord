'use client';
import { intlLocale } from '@nexora/shared';
import {
  t,
  embedTemplateInputSchema,
  feedInputSchema,
  scheduledMessageInputSchema,
  type EmbedData,
  type FeedInput,
  type MessageTemplate,
} from '@nexora/shared';
import { Alert, Badge, Button, Dialog, EmptyState, Input, NativeSelect, Switch, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ListChecks, Pencil, Plus, Rss, Save, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FormatField } from '@/components/discord/format-field';
import { cleanEmbed, cleanMessage, EmbedEditor, MessageEditor } from '@/components/discord/message-editor';
import { ChannelSelect, Field, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { useCollection, useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, PageHeader, Section, useAtLimit } from './page';

const issuesText = (issues: { path: PropertyKey[]; message: string }[]) =>
  issues.map((i) => `${i.path.map(String).join('.') || 'Eingabe'}: ${i.message}`).join('; ');
const TIMEZONES =
  typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone')
    : ['Europe/Berlin', 'UTC'];

/** ISO-Zeitpunkt ↔ Wert für <input type="datetime-local"> (lokale Zeit des Browsers). */
function toLocalInput(d: string | Date | null | undefined): string {
  if (!d) return '';
  const date = new Date(d);
  const off = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - off).toISOString().slice(0, 16);
}

/* ------------------------------------------------------------------ Geplante Nachrichten */
interface ScheduledRow {
  id: string;
  name: string;
  channelId: string;
  message: MessageTemplate;
  cron: string | null;
  runAt: string | null;
  timezone: string;
  mentionRoleId: string | null;
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
}
type ScheduledDraft = Omit<ScheduledRow, 'id' | 'lastRunAt' | 'nextRunAt'> & {
  id?: string;
  mode: 'cron' | 'once';
};

const CRON_PRESETS = [
  { label: 'Täglich 9:00', value: '0 9 * * *' },
  { label: 'Montags 10:00', value: '0 10 * * 1' },
  { label: 'Stündlich', value: '0 * * * *' },
  { label: 'Monatlich am 1.', value: '0 12 1 * *' },
];

export function ScheduledPage() {
  const { meta } = useGuild();
  const settings = useSettings();
  const { list, create, update, remove } = useCollection<ScheduledRow>('/scheduled');
  const [edit, setEdit] = useState<ScheduledDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const items = list.data ?? [];
  const atLimit = useAtLimit('scheduled.count', items.length);
  const toBody = (d: ScheduledDraft) => ({
    name: d.name,
    channelId: d.channelId,
    message: cleanMessage(d.message),
    cron: d.mode === 'cron' ? d.cron : null,
    runAt: d.mode === 'once' && d.runAt ? new Date(d.runAt).toISOString() : null,
    timezone: d.timezone,
    mentionRoleId: d.mentionRoleId,
    enabled: d.enabled,
  });
  const save = () => {
    if (!edit) return;
    const body = toBody(edit);
    const parsed = scheduledMessageInputSchema.safeParse(body);
    if (!parsed.success) return setError(issuesText(parsed.error.issues));
    setError(null);
    const opts = { onSuccess: () => setEdit(null) };
    if (edit.id) update.mutate({ id: edit.id, body }, opts);
    else create.mutate(body, opts);
  };
  const fromRow = (r: ScheduledRow): ScheduledDraft => ({ ...r, mode: r.cron ? 'cron' : 'once' });
  return (
    <>
      <PageHeader
        title={t('Geplante Nachrichten')}
        description={t(
          'Einmalige oder wiederkehrende Ankündigungen (Cron, mindestens alle 10 Minuten) in der gewählten Zeitzone.',
        )}
        module="scheduled"
      />
      <Section
        title={t('Zeitpläne')}
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={items.length} feature="scheduled.count" />
            <Button
              size="sm"
              disabled={atLimit}
              onClick={() =>
                setEdit({
                  name: t('Ankündigung'),
                  channelId: '',
                  message: { content: '' },
                  cron: '0 9 * * *',
                  runAt: null,
                  timezone: settings.data?.configs.general.timezone ?? 'Europe/Berlin',
                  mentionRoleId: null,
                  enabled: true,
                  mode: 'cron',
                })
              }
            >
              <Plus /> {t('Neu')}
            </Button>
          </div>
        }
      >
        {items.length === 0 && !list.isPending && (
          <EmptyState icon={<CalendarClock />} title={t('Keine geplanten Nachrichten')} />
        )}
        <ul className="divide-y divide-border">
          {items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  #{meta.channels.find((c) => c.id === s.channelId)?.name ?? 'unbekannt'} ·{' '}
                  {s.cron ? <code>{s.cron}</code> : 'einmalig'}{' '}
                  {t('({timezone}) · nächste Ausführung:', { timezone: s.timezone })}{' '}
                  {s.nextRunAt ? new Date(s.nextRunAt).toLocaleString(intlLocale()) : '—'}
                </p>
              </div>
              <Switch
                checked={s.enabled}
                aria-label={t('Aktiv')}
                onCheckedChange={(x) =>
                  update.mutate({ id: s.id, body: { ...toBody(fromRow(s)), enabled: x } })
                }
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Bearbeiten')}
                onClick={() => setEdit(fromRow(s))}
              >
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(s.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {edit && (
        <Dialog
          open
          onOpenChange={(o) => !o && setEdit(null)}
          title={t('Geplante Nachricht')}
          className="max-w-5xl"
          footer={
            <Button onClick={save} loading={create.isPending || update.isPending}>
              {t('Speichern')}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('Name')}>
                <Input
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  maxLength={64}
                />
              </Field>
              <Field label={t('Kanal')}>
                <ChannelSelect
                  value={edit.channelId || null}
                  onChange={(v) => setEdit({ ...edit, channelId: v ?? '' })}
                  nullable={false}
                />
              </Field>
              <Field label={t('Rolle erwähnen')}>
                <RoleSelect
                  value={edit.mentionRoleId}
                  onChange={(v) => setEdit({ ...edit, mentionRoleId: v })}
                  assignableOnly={false}
                  placeholder={t('Keine')}
                />
              </Field>
              <Field label={t('Art')}>
                <NativeSelect
                  value={edit.mode}
                  onChange={(e) => setEdit({ ...edit, mode: e.target.value as 'cron' | 'once' })}
                >
                  <option value="cron">{t('Wiederkehrend (Cron)')}</option>
                  <option value="once">{t('Einmalig')}</option>
                </NativeSelect>
              </Field>
              {edit.mode === 'cron' ? (
                <Field label={t('Cron-Ausdruck')} description={t('Minute Stunde Tag Monat Wochentag')}>
                  <Input
                    value={edit.cron ?? ''}
                    onChange={(e) => setEdit({ ...edit, cron: e.target.value })}
                    className="font-mono"
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {CRON_PRESETS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        className="rounded bg-muted px-1.5 py-0.5 text-[11px] hover:bg-primary/20"
                        onClick={() => setEdit({ ...edit, cron: p.value })}
                      >
                        {t(p.label)}
                      </button>
                    ))}
                  </div>
                </Field>
              ) : (
                <Field label={t('Zeitpunkt')} description={t('In deiner lokalen Browser-Zeit')}>
                  <Input
                    type="datetime-local"
                    value={toLocalInput(edit.runAt)}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        runAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                      })
                    }
                  />
                </Field>
              )}
              <Field label={t('Zeitzone')}>
                <NativeSelect
                  value={edit.timezone}
                  onChange={(e) => setEdit({ ...edit, timezone: e.target.value })}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <MessageEditor
              value={edit.message}
              onChange={(m) => setEdit({ ...edit, message: m })}
              variables={['server']}
            />
            {error && <Alert variant="error">{error}</Alert>}
          </div>
        </Dialog>
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Zeitplan löschen?')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}

/* ------------------------------------------------------------------ Reminders */
interface ReminderRow {
  id: string;
  userId: string;
  channelId: string | null;
  content: string;
  remindAt: string;
  repeatSeconds: number;
}

export function RemindersPage() {
  const { guildId, meta } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['guild', guildId, 'reminders'],
    queryFn: () => api<ReminderRow[]>(`/guilds/${guildId}/reminders`),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/guilds/${guildId}/reminders/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Erinnerung gelöscht'));
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'reminders'] });
    },
    onError: (e) => toast.error(t('Fehler'), errorMessage(e)),
  });
  return (
    <>
      <PageHeader
        title={t('Reminders')}
        description={t(
          'Mitglieder erstellen Erinnerungen mit /remind. Hier siehst du alle offenen Erinnerungen dieses Servers und kannst sie entfernen.',
        )}
        module="reminders"
      />
      <Section title={t('Offene Erinnerungen')}>
        {q.data?.length === 0 && <EmptyState icon={<ListChecks />} title={t('Keine offenen Erinnerungen')} />}
        <ul className="divide-y divide-border">
          {q.data?.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate">{r.content}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(r.remindAt).toLocaleString(intlLocale())}{' '}
                  {t('· Benutzer {userId} ·', { userId: r.userId })}{' '}
                  {r.channelId
                    ? `#${meta.channels.find((c) => c.id === r.channelId)?.name ?? t('Kanal')}`
                    : t('per DM')}
                  {r.repeatSeconds > 0 &&
                    t(' · wiederholt alle {v} h', { v: Math.round(r.repeatSeconds / 3600) })}
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Löschen')}
                loading={del.isPending && del.variables === r.id}
                onClick={() => del.mutate(r.id)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ Embed Builder */
interface TemplateRow {
  id: string;
  name: string;
  message: MessageTemplate;
}

export function EmbedsPage() {
  const { guildId } = useGuild();
  const toast = useToast();
  const { list, create, update, remove } = useCollection<TemplateRow>('/embeds');
  const [message, setMessage] = useState<MessageTemplate>({
    content: '',
    embed: {
      title: t('Titel'),
      description: t('Beschreibung'),
      color: '#6366f1',
      fields: [],
      timestamp: false,
    },
  });
  const [name, setName] = useState(t('Neue Vorlage'));
  const [current, setCurrent] = useState<string | null>(null);
  const [channel, setChannel] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const items = list.data ?? [];
  const atLimit = useAtLimit('embeds.templates', items.length);
  const send = useMutation({
    mutationFn: () =>
      api(`/guilds/${guildId}/embeds/send`, {
        method: 'POST',
        body: { channelId: channel, message: cleanMessage(message) },
      }),
    onSuccess: () => toast.success(t('Nachricht gesendet')),
    onError: (e) => toast.error(t('Senden fehlgeschlagen'), errorMessage(e)),
  });
  const saveTemplate = () => {
    const body = { name, message: cleanMessage(message) };
    const parsed = embedTemplateInputSchema.safeParse(body);
    if (!parsed.success) return toast.error(t('Ungültige Vorlage'), issuesText(parsed.error.issues));
    if (current) update.mutate({ id: current, body });
    else create.mutate(body, { onSuccess: (row) => setCurrent(row.id) });
  };
  return (
    <>
      <PageHeader
        title={t('Embed Builder')}
        description={t(
          'Nachrichten mit Embeds gestalten, als Vorlage speichern (auch für /embed im Discord) und direkt in einen Kanal senden. JSON-Import und -Export im Tab „JSON“.',
        )}
      />
      <div className="grid gap-6 xl:grid-cols-[16rem_1fr]">
        <Section
          title={t('Vorlagen')}
          actions={<LimitBadge used={items.length} feature="embeds.templates" />}
        >
          {items.length === 0 && <p className="text-sm text-muted-foreground">{t('Noch keine Vorlagen.')}</p>}
          <ul className="space-y-1">
            {items.map((item) => (
              <li
                key={item.id}
                className={`flex items-center gap-1 rounded-md ${current === item.id ? 'bg-primary/10' : ''}`}
              >
                <button
                  type="button"
                  className="flex-1 truncate px-2 py-1.5 text-left text-sm"
                  onClick={() => {
                    setCurrent(item.id);
                    setName(item.name);
                    setMessage(item.message);
                  }}
                >
                  {item.name}
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('Vorlage löschen')}
                  onClick={() => setDel(item.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => {
              setCurrent(null);
              setName('Neue Vorlage');
              setMessage({ content: '', embed: { fields: [], timestamp: false, color: '#6366f1' } });
            }}
          >
            <Plus /> {t('Neu')}
          </Button>
        </Section>
        <div className="space-y-4">
          <Section title={t('Editor')}>
            <MessageEditor value={message} onChange={setMessage} />
          </Section>
          <Section title={t('Speichern & Senden')}>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t('Vorlagenname')} className="min-w-56 flex-1">
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} />
              </Field>
              <Button
                variant="outline"
                onClick={saveTemplate}
                disabled={!current && atLimit}
                loading={create.isPending || update.isPending}
              >
                <Save /> {current ? t('Vorlage aktualisieren') : t('Als Vorlage speichern')}
              </Button>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t('Kanal')} className="min-w-56 flex-1">
                <ChannelSelect value={channel} onChange={setChannel} />
              </Field>
              <Button onClick={() => send.mutate()} disabled={!channel} loading={send.isPending}>
                <Send /> {t('Jetzt senden')}
              </Button>
            </div>
          </Section>
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Vorlage löschen?')}
        onConfirm={() =>
          remove.mutate(del!, {
            onSuccess: () => {
              if (current === del) setCurrent(null);
              setDel(null);
            },
          })
        }
        loading={remove.isPending}
      />
    </>
  );
}

/* ------------------------------------------------------------------ Feeds */
interface FeedRow extends FeedInput {
  id: string;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export const FEED_LABEL: Record<
  FeedInput['type'],
  { label: string; source: string; placeholder: string; help: string }
> = {
  twitch: {
    label: 'Twitch',
    source: 'Twitch-Login',
    placeholder: 'kanalname',
    help: 'Benachrichtigung, wenn der Kanal live geht (Twitch Helix API).',
  },
  youtube: {
    label: 'YouTube',
    source: 'Kanal-ID',
    placeholder: 'UCxxxxxxxxxxxxxxxxxxxxxx',
    help: 'Neue Videos über den offiziellen RSS-Feed des Kanals.',
  },
  rss: {
    label: 'RSS/Atom',
    source: 'Feed-URL',
    placeholder: 'https://example.com/feed.xml',
    help: 'Neue Einträge eines beliebigen RSS- oder Atom-Feeds.',
  },
  freeGames: {
    label: 'Gratis-Spiele',
    source: 'Plattform',
    placeholder: 'all',
    help: 'Kostenlose Spiele-Aktionen über die GamerPower-API (mit Quellenangabe).',
  },
};

export function FeedsPage() {
  const { meta } = useGuild();
  const { list, create, update, remove } = useCollection<FeedRow>('/feeds');
  const [edit, setEdit] = useState<(FeedInput & { id?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const items = list.data ?? [];
  const atLimit = useAtLimit('feeds.count', items.length);
  const toInput = (f: FeedRow & { id?: string }): FeedInput & { id?: string } => ({
    id: f.id,
    type: f.type,
    source: f.source,
    channelId: f.channelId,
    mentionRoleId: f.mentionRoleId,
    message: f.message,
    embed: f.embed ?? undefined,
    enabled: f.enabled,
  });
  const save = () => {
    if (!edit) return;
    const { id, ...body } = { ...edit, embed: edit.embed ? cleanEmbed(edit.embed) : undefined };
    const parsed = feedInputSchema.safeParse(body);
    if (!parsed.success) return setError(issuesText(parsed.error.issues));
    setError(null);
    const opts = { onSuccess: () => setEdit(null) };
    if (id) update.mutate({ id, body: parsed.data }, opts);
    else create.mutate(parsed.data, opts);
  };
  return (
    <>
      <PageHeader
        title={t('Feeds')}
        description={t(
          'Benachrichtigungen für Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele. Abfrage alle paar Minuten durch den Worker.',
        )}
        module="feeds"
      />
      <Section
        title={t('Feeds')}
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={items.length} feature="feeds.count" />
            <Button
              size="sm"
              disabled={atLimit}
              onClick={() =>
                setEdit({
                  type: 'rss',
                  source: '',
                  channelId: '',
                  mentionRoleId: null,
                  message: '',
                  enabled: true,
                })
              }
            >
              <Plus /> {t('Neu')}
            </Button>
          </div>
        }
      >
        {items.length === 0 && !list.isPending && <EmptyState icon={<Rss />} title={t('Keine Feeds')} />}
        <ul className="divide-y divide-border">
          {items.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 py-2">
              <Badge variant="secondary">{t(FEED_LABEL[f.type].label)}</Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.source}</p>
                <p className="text-xs text-muted-foreground">
                  #{meta.channels.find((c) => c.id === f.channelId)?.name ?? 'unbekannt'}{' '}
                  {t('· zuletzt geprüft:')}{' '}
                  {f.lastCheckedAt ? new Date(f.lastCheckedAt).toLocaleString(intlLocale()) : t('noch nie')}
                </p>
                {f.lastError && (
                  <p className="text-xs text-destructive">
                    {t('Fehler: {lastError}', { lastError: f.lastError })}
                  </p>
                )}
              </div>
              <Switch
                checked={f.enabled}
                aria-label={t('Aktiv')}
                onCheckedChange={(x) => {
                  const { id, ...b } = toInput(f);
                  update.mutate({ id: id!, body: { ...b, enabled: x } });
                }}
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Bearbeiten')}
                onClick={() => setEdit(toInput(f))}
              >
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(f.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {edit && (
        <Dialog
          open
          onOpenChange={(o) => !o && setEdit(null)}
          title={t('Feed')}
          description={t(FEED_LABEL[edit.type].help)}
          className="max-w-3xl"
          footer={
            <Button onClick={save} loading={create.isPending || update.isPending}>
              {t('Speichern')}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Typ')}>
                <NativeSelect
                  value={edit.type}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      type: e.target.value as FeedInput['type'],
                      source: e.target.value === 'freeGames' ? 'all' : '',
                    })
                  }
                >
                  {Object.entries(FEED_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {t(v.label)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t(FEED_LABEL[edit.type].source)}>
                {edit.type === 'freeGames' ? (
                  <NativeSelect
                    value={edit.source}
                    onChange={(e) => setEdit({ ...edit, source: e.target.value })}
                  >
                    <option value="all">{t('Alle')}</option>
                    <option value="pc">{t('PC')}</option>
                    <option value="steam">{t('Steam')}</option>
                    <option value="epic-games-store">{t('Epic Games Store')}</option>
                    <option value="gog">{t('GOG')}</option>
                  </NativeSelect>
                ) : (
                  <Input
                    value={edit.source}
                    onChange={(e) => setEdit({ ...edit, source: e.target.value.trim() })}
                    placeholder={FEED_LABEL[edit.type].placeholder}
                  />
                )}
              </Field>
              <Field label={t('Kanal')}>
                <ChannelSelect
                  value={edit.channelId || null}
                  onChange={(v) => setEdit({ ...edit, channelId: v ?? '' })}
                  nullable={false}
                />
              </Field>
              <Field label={t('Rolle erwähnen')}>
                <RoleSelect
                  value={edit.mentionRoleId}
                  onChange={(v) => setEdit({ ...edit, mentionRoleId: v })}
                  assignableOnly={false}
                  placeholder={t('Keine')}
                />
              </Field>
            </div>
            <Field label={t('Nachricht (optional)')} description={t('Variablen: {title}, {url}, {author}')}>
              <FormatField
                value={edit.message}
                onChange={(message) => setEdit({ ...edit, message })}
                variables={['feed', 'server']}
                rows={2}
                max={2000}
              />
            </Field>
            <ToggleRow
              label={t('Eigenes Embed verwenden')}
              description={t('Ohne eigenes Embed nutzt der Bot ein Standard-Embed.')}
            >
              <Switch
                checked={Boolean(edit.embed)}
                onCheckedChange={(x) =>
                  setEdit({
                    ...edit,
                    embed: x
                      ? ({ title: '{title}', url: '{url}', fields: [], timestamp: true } as EmbedData)
                      : undefined,
                  })
                }
              />
            </ToggleRow>
            {edit.embed && (
              <EmbedEditor
                value={edit.embed}
                onChange={(e) => setEdit({ ...edit, embed: e })}
                variables={['feed', 'server']}
              />
            )}
            {error && <Alert variant="error">{error}</Alert>}
          </div>
        </Dialog>
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Feed löschen?')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}
