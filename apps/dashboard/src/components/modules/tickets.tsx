'use client';
import { intlLocale, t, TICKET_CATEGORY_MAX, type ModuleConfigs, type TicketCategory } from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Input,
  NativeSelect,
  Switch,
  Textarea,
  useToast,
} from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, LifeBuoy, Lock, Plus, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, type Control, type UseFormReturn } from 'react-hook-form';
import { EmojiSelect } from '@/components/discord/emoji-select';
import { renderInline } from '@/components/discord/markdown';
import { MessageEditor } from '@/components/discord/message-editor';
import { MessagePreview } from '@/components/discord/message-preview';
import { ChannelSelect, Field, NumberInput, RoleMultiSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ModuleConfigForm, PageHeader, Section } from './page';

type Config = ModuleConfigs['tickets'];
type Form = UseFormReturn<Config>;

export const newTicketCategory = (name = ''): TicketCategory => ({
  id: crypto.randomUUID().slice(0, 12),
  name,
  emoji: '',
  description: '',
  parentId: null,
  roleIds: [],
  question: '',
});

/** Liste der Ticket-Arten; Modulseite und Einrichtungsassistent nutzen dieselbe. */
export function TicketCategories({
  control: formControl,
  name,
  limit,
  simple = false,
}: {
  /** `control` des umgebenden Formulars; dessen Typ unterscheidet sich je nach Seite. */
  control: object;
  name: string;
  limit: number;
  /** Nur das Nötigste zeigen (Assistent). */
  simple?: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const control = formControl as Control<any>;
  const list = useFieldArray({ control, name, keyName: 'key' });
  const max = limit < 0 ? TICKET_CATEGORY_MAX : Math.min(limit, TICKET_CATEGORY_MAX);
  return (
    <div className="space-y-3">
      {list.fields.map((c, i) => (
        <fieldset key={c.key} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
          <legend className="sr-only">{t('Ticket-Art {n}', { n: i + 1 })}</legend>
          <div className="flex items-end gap-3 sm:col-span-2">
            <Field label={t('Name')} className="min-w-0 flex-1">
              <Controller
                control={control}
                name={`${name}.${i}.name`}
                render={({ field }) => (
                  <Input
                    value={field.value}
                    onChange={field.onChange}
                    maxLength={80}
                    placeholder={t('z. B. Allgemeine Frage')}
                  />
                )}
              />
            </Field>
            <Field label={t('Emoji (optional)')}>
              <Controller
                control={control}
                name={`${name}.${i}.emoji`}
                render={({ field }) => <EmojiSelect value={field.value} onChange={field.onChange} nullable />}
              />
            </Field>
            {(!simple || list.fields.length > 1) && (
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Ticket-Art {n} entfernen', { n: i + 1 })}
                onClick={() => list.remove(i)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          <Field
            label={t('Frage vor dem Öffnen (optional)')}
            description={t(
              'Erscheint in einem Fenster, zum Beispiel „Worum geht es?“. Leer = sofort öffnen.',
            )}
          >
            <Controller
              control={control}
              name={`${name}.${i}.question`}
              render={({ field }) => <Input value={field.value} onChange={field.onChange} maxLength={45} />}
            />
          </Field>
          <Field
            label={t('Kategorie für neue Kanäle')}
            description={t('Unter dieser Discord-Kategorie entstehen die Tickets.')}
          >
            <Controller
              control={control}
              name={`${name}.${i}.parentId`}
              render={({ field }) => (
                <ChannelSelect kind="category" value={field.value} onChange={field.onChange} />
              )}
            />
          </Field>
          {!simple && (
            <>
              <Field label={t('Beschreibung')} description={t('Nur im Auswahlmenü sichtbar.')}>
                <Controller
                  control={control}
                  name={`${name}.${i}.description`}
                  render={({ field }) => (
                    <Input value={field.value} onChange={field.onChange} maxLength={100} />
                  )}
                />
              </Field>
              <Field
                label={t('Zusätzliche Teamrollen')}
                description={t('Sehen nur Tickets dieser Art. Die allgemeinen Teamrollen sehen immer alle.')}
              >
                <Controller
                  control={control}
                  name={`${name}.${i}.roleIds`}
                  render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
                />
              </Field>
            </>
          )}
        </fieldset>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={list.fields.length >= max}
        onClick={() => list.append(newTicketCategory())}
      >
        <Plus /> {t('Ticket-Art hinzufügen')}
      </Button>
      {list.fields.length >= max && max < TICKET_CATEGORY_MAX && (
        <p className="text-xs text-muted-foreground">
          {t('Dein Tarif erlaubt {max} Ticket-Arten.', { max })}
        </p>
      )}
    </div>
  );
}

/** So sieht die Nachricht samt Knöpfen oder Auswahlmenü in Discord aus. */
export function TicketPanelPreview({
  config,
}: {
  config: Pick<Config, 'panelMessage' | 'panelChannelId' | 'panelStyle' | 'categories'>;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{t('Vorschau mit Komponenten')}</p>
      <MessagePreview message={config.panelMessage} channelId={config.panelChannelId}>
        {config.panelStyle === 'menu' ? (
          <div
            className="mt-2 flex max-w-md items-center justify-between rounded bg-[#1e1f22] px-3 py-2 text-sm"
            style={{ color: 'var(--dp-muted)' }}
          >
            {t('Worum geht es?')} <ChevronDown className="size-4" />
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {config.categories
              .filter((c) => c.name.trim())
              .map((c) => (
                <span key={c.id} className="rounded bg-[#4752c4] px-3 py-1.5 text-sm font-medium text-white">
                  {renderInline(c.emoji)} {c.name}
                </span>
              ))}
          </div>
        )}
      </MessagePreview>
    </div>
  );
}

/** `ToggleRow` reicht Beschriftung und Beschreibung als aria-Attribute herein. */
function SwitchField({
  f,
  name,
  ...a11y
}: {
  f: Form;
  name: 'pingSupport' | 'allowUserClose' | 'dmTranscript';
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}) {
  return (
    <Controller
      control={f.control}
      name={name}
      render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} {...a11y} />}
    />
  );
}

export function TicketsPage() {
  return (
    <>
      <PageHeader
        title={t('Tickets')}
        description={t(
          'Mitglieder öffnen per Knopf einen privaten Kanal mit deinem Team. Beim Schließen landet das Gespräch auf Wunsch als Protokoll in einem Kanal deiner Wahl.',
        )}
        module="tickets"
      />
      <div className="space-y-6">
        <ModuleConfigForm module="tickets">
          {(f) =>
            // Beim ersten Durchlauf ist das Formular noch leer
            f.watch('categories') && (
              <>
                <PanelSection f={f} />
                <CategoriesSection f={f} />
                <TeamSection f={f} />
                <ClosingSection f={f} />
              </>
            )
          }
        </ModuleConfigForm>
        <TicketList />
      </div>
    </>
  );
}

function PanelSection({ f }: { f: Form }) {
  const { guildId } = useGuild();
  const toast = useToast();
  const enabled = useSettings().data?.enabled.tickets ?? false;
  const cfg = f.watch();
  const send = useMutation({
    mutationFn: () => api<{ url: string }>(`/guilds/${guildId}/tickets/panel`, { method: 'POST', body: {} }),
    onSuccess: () => toast.success(t('Nachricht gesendet')),
    onError: (e) => toast.error(t('Senden fehlgeschlagen'), errorMessage(e)),
  });
  const ready = enabled && !f.formState.isDirty && cfg.panelChannelId && cfg.categories.length > 0;
  return (
    <Section
      title={t('Nachricht zum Öffnen')}
      description={t(
        'Yukora sendet sie beim Speichern in den gewählten Kanal und hält sie danach aktuell. Das Modul muss dafür eingeschaltet sein.',
      )}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Ticket-Kanal')} description={t('Hier klicken Mitglieder, um ein Ticket zu öffnen.')}>
          <Controller
            control={f.control}
            name="panelChannelId"
            render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label={t('Darstellung')}>
          <NativeSelect {...f.register('panelStyle')}>
            <option value="buttons">{t('Ein Knopf je Ticket-Art')}</option>
            <option value="menu">{t('Auswahlmenü')}</option>
          </NativeSelect>
        </Field>
      </div>
      <Controller
        control={f.control}
        name="panelMessage"
        render={({ field }) => (
          <MessageEditor
            value={field.value}
            onChange={field.onChange}
            variables={['server', 'channel']}
            channelId={cfg.panelChannelId}
            initialTab={field.value.content ? 'text' : 'embed'}
          />
        )}
      />
      <TicketPanelPreview config={cfg} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={!ready}
          loading={send.isPending}
          onClick={() => send.mutate()}
        >
          <Send /> {t('Neu senden')}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t(
            'Nötig, wenn die Nachricht gelöscht wurde oder nicht erscheint. Fehlende Rechte werden dann hier angezeigt.',
          )}
        </p>
      </div>
    </Section>
  );
}

function CategoriesSection({ f }: { f: Form }) {
  const { meta } = useGuild();
  return (
    <Section
      title={t('Ticket-Arten')}
      description={t('Zwischen diesen Möglichkeiten wählen Mitglieder beim Öffnen.')}
    >
      <TicketCategories
        control={f.control}
        name="categories"
        limit={meta.entitlements.limits['tickets.categories'] ?? 3}
      />
    </Section>
  );
}

function TeamSection({ f }: { f: Form }) {
  return (
    <Section title={t('Im Ticket')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('Teamrollen')}
          description={t('Sehen und bearbeiten alle Tickets. Administratoren sehen sie immer.')}
        >
          <Controller
            control={f.control}
            name="supportRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label={t('Gesperrte Rollen')} description={t('Können keine Tickets öffnen.')}>
          <Controller
            control={f.control}
            name="blockedRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label={t('Offene Tickets pro Mitglied')}>
          <Controller
            control={f.control}
            name="maxOpenPerUser"
            render={({ field }) => (
              <NumberInput
                value={field.value}
                onChange={field.onChange}
                min={1}
                max={10}
                className="block w-32"
              />
            )}
          />
        </Field>
      </div>
      <ToggleRow
        label={t('Teamrollen beim Öffnen erwähnen')}
        description={t(
          'Das Team bekommt bei jedem neuen Ticket eine Benachrichtigung. Dafür muss die Rolle in Discord erwähnbar sein (Servereinstellungen → Rollen).',
        )}
      >
        <SwitchField f={f} name="pingSupport" />
      </ToggleRow>
      <p className="text-sm font-medium">{t('Erste Nachricht im Ticket')}</p>
      <Controller
        control={f.control}
        name="openMessage"
        render={({ field }) => (
          <MessageEditor
            value={field.value}
            onChange={field.onChange}
            variables={['user', 'server', 'channel']}
          />
        )}
      />
    </Section>
  );
}

function ClosingSection({ f }: { f: Form }) {
  const { meta } = useGuild();
  return (
    <Section
      title={t('Schließen und Protokoll')}
      description={t(
        'Beim Schließen löscht Yukora den Ticketkanal. Ohne Protokoll ist das Gespräch dann weg.',
      )}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('Protokollkanal')}
          description={t(
            'Hier landet jedes Gespräch als Textdatei, höchstens die neuesten {count} Nachrichten. Yukora selbst speichert den Inhalt nicht.',
            { count: meta.entitlements.limits['tickets.transcriptMessages'] ?? 500 },
          )}
        >
          <Controller
            control={f.control}
            name="logChannelId"
            render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field
          label={t('Automatisch schließen nach (Stunden)')}
          description={t('Gezählt ab der letzten Nachricht. 0 = nie')}
        >
          <Controller
            control={f.control}
            name="autoCloseHours"
            render={({ field }) => (
              <NumberInput
                value={field.value}
                onChange={field.onChange}
                min={0}
                max={720}
                className="block w-32"
              />
            )}
          />
        </Field>
      </div>
      <ToggleRow label={t('Mitglieder dürfen ihr eigenes Ticket schließen')}>
        <SwitchField f={f} name="allowUserClose" />
      </ToggleRow>
      <ToggleRow
        label={t('Mitglied per DM informieren')}
        description={t('Schickt beim Schließen den Grund und das Protokoll.')}
      >
        <SwitchField f={f} name="dmTranscript" />
      </ToggleRow>
    </Section>
  );
}

interface TicketRow {
  id: string;
  number: number;
  openerId: string;
  categoryName: string;
  answer: string | null;
  status: 'OPEN' | 'CLOSED';
  claimedById: string | null;
  closedById: string | null;
  closeReason: string | null;
  createdAt: string;
  closedAt: string | null;
  channelId: string;
}

function TicketList() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<'OPEN' | 'CLOSED'>('OPEN');
  const [target, setTarget] = useState<TicketRow | null>(null);
  const [reason, setReason] = useState('');
  const key = ['guild', guildId, 'tickets'];
  const q = useQuery({
    queryKey: [...key, status],
    queryFn: () => api<TicketRow[]>(`/guilds/${guildId}/tickets?status=${status}`),
    refetchInterval: 30_000,
  });
  const close = useMutation({
    mutationFn: (id: string) =>
      api(`/guilds/${guildId}/tickets/${id}/close`, { method: 'POST', body: { reason: reason || null } }),
    onSuccess: () => {
      toast.success(t('Ticket wird geschlossen'));
      setTarget(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(t('Schließen fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Tickets')}
      actions={
        <NativeSelect
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="w-44"
          aria-label={t('Status filtern')}
        >
          <option value="OPEN">{t('Offen')}</option>
          <option value="CLOSED">{t('Geschlossen')}</option>
        </NativeSelect>
      }
    >
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.length === 0 && (
        <EmptyState
          icon={<LifeBuoy />}
          title={status === 'OPEN' ? t('Keine offenen Tickets') : t('Noch keine geschlossenen Tickets')}
        />
      )}
      <ul className="space-y-2">
        {q.data?.map((x) => (
          <li key={x.id} className="rounded-lg border border-border p-3 text-sm">
            {/* Die Farben der Erwähnungen sind für die dunkle Discord-Vorschau gemacht */}
            <div className="flex flex-wrap items-center gap-2 [&_span]:text-foreground">
              <span className="font-mono">#{x.number}</span>
              <Badge variant="secondary">{x.categoryName}</Badge>
              {/* „0“ steht für ein gelöschtes Konto */}
              <span>{x.openerId === '0' ? t('Gelöschtes Konto') : renderInline(`<@${x.openerId}>`)}</span>
              {x.claimedById && (
                <span className="text-muted-foreground">
                  {t('Bearbeitet von')} {renderInline(`<@${x.claimedById}>`)}
                </span>
              )}
              <time className="ml-auto text-xs text-muted-foreground" dateTime={x.closedAt ?? x.createdAt}>
                {new Date(x.closedAt ?? x.createdAt).toLocaleString(intlLocale())}
              </time>
              {x.status === 'OPEN' && (
                <>
                  <a
                    href={`https://discord.com/channels/${guildId}/${x.channelId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                    aria-label={t('Ticket #{number} in Discord öffnen', { number: x.number })}
                  >
                    {t('In Discord öffnen')}
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('Ticket #{number} schließen', { number: x.number })}
                    onClick={() => setTarget(x)}
                  >
                    <Lock /> {t('Schließen')}
                  </Button>
                </>
              )}
            </div>
            {x.answer && <p className="mt-2 line-clamp-3 whitespace-pre-wrap">{x.answer}</p>}
            {x.closeReason && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t('Grund: {reason}', { reason: x.closeReason })}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Dialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={t('Ticket #{number} schließen?', { number: target?.number ?? '' })}
        description={t('Yukora legt das Protokoll ab, falls eingerichtet, und löscht den Kanal.')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              {t('Abbrechen')}
            </Button>
            <Button
              variant="destructive"
              loading={close.isPending}
              onClick={() => target && close.mutate(target.id)}
            >
              {t('Schließen')}
            </Button>
          </>
        }
      >
        <Field label={t('Grund (optional)')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
        </Field>
      </Dialog>
    </Section>
  );
}
