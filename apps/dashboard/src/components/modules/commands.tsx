'use client';
import {
  t,
  customCommandInputSchema,
  renderTagScript,
  TAGSCRIPT_REFERENCE,
  triggerInputSchema,
  type CustomCommandInput,
  type TriggerAction,
  type TriggerInput,
} from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Input,
  NativeSelect,
  Switch,
  TagInput,
  Tabs,
} from '@nexora/ui';
import { FlaskConical, Pencil, Plus, Tags, Trash2, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmojiSelect } from '@/components/discord/emoji-select';
import { FormatField } from '@/components/discord/format-field';
import { cleanEmbed, EmbedEditor } from '@/components/discord/message-editor';
import { MessagePreview } from '@/components/discord/message-preview';
import { SAMPLE_USER_ID, type VariableGroup } from '@/components/discord/variables';
import {
  ChannelMultiSelect,
  ChannelSelect,
  DurationInput,
  Field,
  NumberInput,
  RoleMultiSelect,
  RoleSelect,
  ToggleRow,
} from '@/components/forms/fields';
import { useCollection, useGuild } from '@/hooks/use-guild';
import { ConfirmDialog, LimitBadge, PageHeader, Section, useAtLimit } from './page';

const issuesText = (issues: { path: PropertyKey[]; message: string }[]) =>
  issues.map((i) => `${i.path.map(String).join('.') || 'Eingabe'}: ${i.message}`).join('; ');

const VARIABLES: readonly VariableGroup[] = ['user', 'args', 'server', 'channel'];

/** Führt TagScript lokal im Browser mit Beispieldaten aus (dieselbe Engine wie der Bot). */
function TagScriptTester({ template }: { template: string }) {
  const { meta } = useGuild();
  const [args, setArgs] = useState('');
  const maxSteps = meta.entitlements.limits['tagscript.advanced'] ?? 2000;
  const result = useMemo(() => {
    const now = new Date();
    const user = {
      id: SAMPLE_USER_ID,
      username: 'alex',
      displayName: 'Alex',
      avatarUrl: '/icon.svg',
      createdAt: new Date('2021-03-01'),
      joinedAt: new Date('2023-01-01'),
      roleIds: [],
    };
    const channel = meta.channels.filter((c) => c.type === 0).sort((a, b) => a.position - b.position)[0];
    try {
      return renderTagScript(
        template,
        {
          user,
          guild: {
            id: meta.guild.id,
            name: meta.guild.name,
            memberCount: meta.guild.memberCount ?? 0,
            iconUrl: meta.guild.iconUrl,
            ownerId: '0',
            createdAt: now,
          },
          channel: { id: channel?.id ?? '0', name: channel?.name ?? 'allgemein', topic: null },
          args: args.trim() ? args.trim().split(/\s+/) : [],
          now,
        },
        { maxSteps: maxSteps < 0 ? 25000 : maxSteps },
      );
    } catch (e) {
      return {
        output: t('Fehler: {message}', { message: (e as Error).message }),
        blocked: false,
        steps: 0,
        actions: null,
      };
    }
  }, [template, args, meta, maxSteps]);
  return (
    <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <FlaskConical className="size-4" /> {t('Testen')}
      </div>
      <Input
        value={args}
        onChange={(e) => setArgs(e.target.value)}
        placeholder={t('Beispiel-Argumente, z. B. hallo welt')}
      />
      <MessagePreview
        message={{
          content: result.blocked ? t('(Ausgabe durch {require}/{blacklist} blockiert)') : result.output,
        }}
      />
      <p className="text-xs text-muted-foreground">
        {t('{steps} Schritte', { steps: result.steps })}
        {result.actions &&
          result.actions.reactions.length > 0 &&
          t(' · Reaktionen: {v}', { v: result.actions.reactions.join(' ') })}
        {result.actions?.dm && t(' · Antwort per DM')}
        {result.actions?.deleteTrigger && t(' · Auslöser wird gelöscht')}
      </p>
    </div>
  );
}

function Reference() {
  return (
    <ul className="max-h-80 space-y-1.5 overflow-y-auto text-xs">
      {TAGSCRIPT_REFERENCE.map((r) => (
        <li key={r.block}>
          <code className="rounded bg-muted px-1 font-mono">{r.block}</code>{' '}
          <span className="text-muted-foreground">{t(r.description)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Custom Commands */
type CC = CustomCommandInput & { id: string };

function emptyCommand(): CustomCommandInput {
  return {
    name: '',
    kind: 'command',
    description: '',
    aliases: [],
    responses: [t('Hallo {user(mention)}!')],
    replyEphemeral: false,
    deleteTrigger: false,
    cooldownSeconds: 0,
    allowedRoleIds: [],
    deniedRoleIds: [],
    allowedChannelIds: [],
    deniedChannelIds: [],
    enabled: true,
  };
}

function CommandDialog({
  initial,
  onClose,
  onSave,
  saving,
}: {
  initial: CustomCommandInput;
  onClose: () => void;
  onSave: (v: CustomCommandInput) => void;
  saving: boolean;
}) {
  const [v, setV] = useState(initial);
  const [tab, setTab] = useState<'response' | 'embed' | 'access' | 'reference'>('response');
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof CustomCommandInput>(k: K, val: CustomCommandInput[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const submit = () => {
    const parsed = customCommandInputSchema.safeParse({
      ...v,
      embed: v.embed ? cleanEmbed(v.embed) : undefined,
      responses: v.responses.filter((r) => r.trim()),
    });
    if (!parsed.success) return setError(issuesText(parsed.error.issues));
    setError(null);
    onSave(parsed.data);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={initial.name ? `/${initial.name}` : t('Neuer Befehl')}
      className="max-w-4xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button onClick={submit} loading={saving}>
            {t('Speichern')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Name')} description={t('Kleinbuchstaben, Zahlen, - und _')}>
            <Input
              value={v.name}
              onChange={(e) => set('name', e.target.value.toLowerCase())}
              maxLength={32}
            />
          </Field>
          <Field label={t('Art')} description={t('Commands: Präfix-Aufruf. Tags: /tag zeigen')}>
            <NativeSelect value={v.kind} onChange={(e) => set('kind', e.target.value as 'command' | 'tag')}>
              <option value="command">{t('Custom Command')}</option>
              <option value="tag">{t('Tag')}</option>
            </NativeSelect>
          </Field>
          <Field label={t('Aktiv')}>
            <Switch checked={v.enabled} onCheckedChange={(x) => set('enabled', x)} />
          </Field>
          <Field label={t('Beschreibung')} className="sm:col-span-2">
            <Input
              value={v.description}
              onChange={(e) => set('description', e.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label={t('Aliase')}>
            <TagInput
              value={v.aliases}
              onChange={(a) =>
                set(
                  'aliases',
                  a.map((x) => x.toLowerCase()),
                )
              }
              max={10}
            />
          </Field>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'response', label: t('Antworten') },
            { value: 'embed', label: t('Embed') },
            { value: 'access', label: t('Zugriff') },
            { value: 'reference', label: 'TagScript-Referenz' },
          ]}
        />
        {tab === 'response' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1">
                {v.responses.map((_, i) => (
                  <Button
                    key={i}
                    size="sm"
                    variant={i === active ? 'secondary' : 'ghost'}
                    onClick={() => setActive(i)}
                  >
                    {t('Antwort {v}', { v: i + 1 })}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={v.responses.length >= 20}
                  onClick={() => (set('responses', [...v.responses, '']), setActive(v.responses.length))}
                >
                  <Plus />
                </Button>
              </div>
              <FormatField
                aria-label={t('Antwort {v}', { v: active + 1 })}
                value={v.responses[active] ?? ''}
                onChange={(x) =>
                  set(
                    'responses',
                    v.responses.map((r, i) => (i === active ? x : r)),
                  )
                }
                variables={VARIABLES}
                rows={10}
                inputClassName="font-mono text-sm"
                max={4000}
              />
              {v.responses.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    set(
                      'responses',
                      v.responses.filter((_, i) => i !== active),
                    );
                    setActive(0);
                  }}
                >
                  <Trash2 /> {t('Antwort entfernen')}
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                {t('Bei mehreren Antworten wählt der Bot zufällig eine aus.')}
              </p>
            </div>
            <TagScriptTester template={v.responses[active] ?? ''} />
          </div>
        )}
        {tab === 'embed' && (
          <div className="space-y-3">
            <ToggleRow label={t('Zusätzlich ein Embed senden')}>
              <Switch
                checked={Boolean(v.embed)}
                onCheckedChange={(x) => set('embed', x ? { fields: [], timestamp: false } : undefined)}
              />
            </ToggleRow>
            {v.embed && (
              <EmbedEditor value={v.embed} onChange={(e) => set('embed', e)} variables={VARIABLES} />
            )}
          </div>
        )}
        {tab === 'access' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Erlaubte Rollen')} description={t('Leer = alle')}>
              <RoleMultiSelect value={v.allowedRoleIds} onChange={(x) => set('allowedRoleIds', x)} />
            </Field>
            <Field label={t('Gesperrte Rollen')}>
              <RoleMultiSelect value={v.deniedRoleIds} onChange={(x) => set('deniedRoleIds', x)} />
            </Field>
            <Field label={t('Erlaubte Kanäle')} description={t('Leer = alle')}>
              <ChannelMultiSelect value={v.allowedChannelIds} onChange={(x) => set('allowedChannelIds', x)} />
            </Field>
            <Field label={t('Gesperrte Kanäle')}>
              <ChannelMultiSelect value={v.deniedChannelIds} onChange={(x) => set('deniedChannelIds', x)} />
            </Field>
            <Field label={t('Cooldown pro Benutzer')}>
              <DurationInput value={v.cooldownSeconds} onChange={(x) => set('cooldownSeconds', x ?? 0)} />
            </Field>
            <div className="space-y-2">
              <ToggleRow label={t('Auslösende Nachricht löschen')}>
                <Switch checked={v.deleteTrigger} onCheckedChange={(x) => set('deleteTrigger', x)} />
              </ToggleRow>
              <ToggleRow label={t('Antwort nur für Aufrufer (Tags per Slash)')}>
                <Switch checked={v.replyEphemeral} onCheckedChange={(x) => set('replyEphemeral', x)} />
              </ToggleRow>
            </div>
          </div>
        )}
        {tab === 'reference' && <Reference />}
        {error && <Alert variant="error">{error}</Alert>}
      </div>
    </Dialog>
  );
}

export function CustomCommandsPage() {
  const { list, create, update, remove } = useCollection<CC>('/custom-commands');
  const [edit, setEdit] = useState<{ id?: string; value: CustomCommandInput } | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const items = (list.data ?? []).filter((c) => c.name.includes(q.toLowerCase()));
  const atLimit = useAtLimit('customCommands.count', list.data?.length ?? 0);
  const save = (value: CustomCommandInput) => {
    const opts = { onSuccess: () => setEdit(null) };
    if (edit?.id) update.mutate({ id: edit.id, body: value }, opts);
    else create.mutate(value, opts);
  };
  return (
    <>
      <PageHeader
        title={t('Custom Commands & Tags')}
        description={t(
          'Eigene Befehle mit dem Präfix aus den Einstellungen sowie Tags über /tag. Antworten unterstützen TagScript (Variablen, Bedingungen, Zufall, Mathe, Rollenaktionen) – sicher ausgeführt mit Schrittlimit.',
        )}
        module="customCommands"
      />
      <Section
        title={t('Befehle')}
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('Suchen')}
              className="h-8 w-40"
              aria-label={t('Befehle suchen')}
            />
            <LimitBadge used={list.data?.length ?? 0} feature="customCommands.count" />
            <Button size="sm" disabled={atLimit} onClick={() => setEdit({ value: emptyCommand() })}>
              <Plus /> {t('Neu')}
            </Button>
          </div>
        }
      >
        {list.data?.length === 0 && (
          <EmptyState
            icon={<Tags />}
            title={t('Noch keine eigenen Befehle')}
            description={t('Beispiel: !regeln mit einem Embed der Serverregeln.')}
          />
        )}
        <ul className="divide-y divide-border">
          {items.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-medium">
                  {c.name}{' '}
                  {c.aliases.length > 0 && (
                    <span className="text-xs text-muted-foreground">({c.aliases.join(', ')})</span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">{c.description || c.responses[0]}</p>
              </div>
              <Badge variant={c.kind === 'tag' ? 'secondary' : 'outline'}>
                {c.kind === 'tag' ? t('Tag') : t('Command')}
              </Badge>
              <Switch
                checked={c.enabled}
                aria-label={t('Aktiv')}
                onCheckedChange={(x) => update.mutate({ id: c.id, body: { ...stripMeta(c), enabled: x } })}
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Bearbeiten')}
                onClick={() => setEdit({ id: c.id, value: stripMeta(c) })}
              >
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(c.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {edit && (
        <CommandDialog
          initial={edit.value}
          onClose={() => setEdit(null)}
          onSave={save}
          saving={create.isPending || update.isPending}
        />
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Befehl löschen?')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}

/** Entfernt Datenbankfelder (id, guildId, createdBy, …) aus einem DTO, damit nur Eingabefelder gesendet werden. */
function stripMeta<T extends CustomCommandInput>(c: T): CustomCommandInput {
  const r = customCommandInputSchema.safeParse(c);
  return r.success ? r.data : (c as CustomCommandInput);
}

/* ------------------------------------------------------------------ Trigger */
type TriggerRow = TriggerInput & { id: string };

const ACTION_LABELS: Record<TriggerAction['type'], string> = {
  reply: 'Antworten',
  sendMessage: 'Nachricht in Kanal',
  dm: 'DM senden',
  react: 'Reagieren',
  addRole: 'Rolle hinzufügen',
  removeRole: 'Rolle entfernen',
  deleteMessage: 'Nachricht löschen',
};

function defaultAction(type: TriggerAction['type']): TriggerAction {
  switch (type) {
    case 'reply':
      return { type, template: t('Hallo {user(mention)}!') };
    case 'sendMessage':
      return { type, channelId: '', template: '' };
    case 'dm':
      return { type, template: '' };
    case 'react':
      return { type, emoji: '👍' };
    case 'addRole':
    case 'removeRole':
      return { type, roleId: '' };
    case 'deleteMessage':
      return { type };
  }
}

function TriggerDialog({
  initial,
  onClose,
  onSave,
  saving,
  maxActions,
}: {
  initial: TriggerInput;
  onClose: () => void;
  onSave: (v: TriggerInput) => void;
  saving: boolean;
  maxActions: number;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof TriggerInput>(k: K, val: TriggerInput[K]) => setV((s) => ({ ...s, [k]: val }));
  const setAction = (i: number, a: TriggerAction) =>
    set(
      'actions',
      v.actions.map((x, j) => (j === i ? a : x)),
    );
  const submit = () => {
    const parsed = triggerInputSchema.safeParse(v);
    if (!parsed.success) return setError(issuesText(parsed.error.issues));
    setError(null);
    onSave(parsed.data);
  };
  const cap = maxActions < 0 ? 10 : Math.min(10, maxActions);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('Trigger')}
      className="max-w-3xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button onClick={submit} loading={saving}>
            {t('Speichern')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Name')} className="sm:col-span-2">
            <Input value={v.name} onChange={(e) => set('name', e.target.value)} maxLength={64} />
          </Field>
          <Field label={t('Ereignis')}>
            <NativeSelect
              value={v.event}
              onChange={(e) => set('event', e.target.value as TriggerInput['event'])}
            >
              <option value="message">{t('Nachricht')}</option>
              <option value="join">{t('Mitglied tritt bei')}</option>
              <option value="leave">{t('Mitglied verlässt')}</option>
            </NativeSelect>
          </Field>
          {v.event === 'message' && (
            <>
              <Field label={t('Abgleich')}>
                <NativeSelect
                  value={v.matchType}
                  onChange={(e) => set('matchType', e.target.value as TriggerInput['matchType'])}
                >
                  <option value="keyword">{t('Enthält Wort')}</option>
                  <option value="exact">{t('Exakt')}</option>
                  <option value="startsWith">{t('Beginnt mit')}</option>
                  <option value="regex">{t('Regex')}</option>
                  <option value="any">{t('Jede Nachricht')}</option>
                </NativeSelect>
              </Field>
              {v.matchType !== 'any' && (
                <Field label={t('Muster')} className="sm:col-span-2">
                  <Input
                    value={v.pattern}
                    onChange={(e) => set('pattern', e.target.value)}
                    maxLength={300}
                    className="font-mono"
                  />
                </Field>
              )}
            </>
          )}
        </div>
        <Section
          title={t('Aktionen ({count}/{cap})', { count: v.actions.length, cap })}
          actions={
            <Button
              size="sm"
              variant="outline"
              disabled={v.actions.length >= cap}
              onClick={() => set('actions', [...v.actions, defaultAction('reply')])}
            >
              <Plus /> {t('Aktion')}
            </Button>
          }
        >
          {v.actions.map((a, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex gap-2">
                <NativeSelect
                  value={a.type}
                  onChange={(e) => setAction(i, defaultAction(e.target.value as TriggerAction['type']))}
                  className="w-56"
                  aria-label={t('Aktionstyp')}
                >
                  {Object.entries(ACTION_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {t(l)}
                    </option>
                  ))}
                </NativeSelect>
                <Button
                  size="icon"
                  variant="ghost"
                  className="ml-auto"
                  aria-label={t('Aktion entfernen')}
                  disabled={v.actions.length <= 1}
                  onClick={() =>
                    set(
                      'actions',
                      v.actions.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </div>
              {a.type === 'sendMessage' && (
                <ChannelSelect
                  value={a.channelId || null}
                  onChange={(c) => setAction(i, { ...a, channelId: c ?? '' })}
                  nullable={false}
                />
              )}
              {(a.type === 'reply' || a.type === 'sendMessage' || a.type === 'dm') && (
                <FormatField
                  aria-label={t('TagScript-Vorlage')}
                  value={a.template}
                  onChange={(template) => setAction(i, { ...a, template })}
                  variables={['user', 'server', 'channel']}
                  rows={3}
                  max={a.type === 'dm' ? 2000 : 4000}
                  placeholder={t('TagScript-Vorlage')}
                />
              )}
              {a.type === 'react' && (
                <EmojiSelect
                  aria-label={t('Emoji')}
                  value={a.emoji}
                  onChange={(emoji) => setAction(i, { ...a, emoji })}
                />
              )}
              {(a.type === 'addRole' || a.type === 'removeRole') && (
                <RoleSelect
                  value={a.roleId || null}
                  onChange={(r) => setAction(i, { ...a, roleId: r ?? '' })}
                  nullable={false}
                />
              )}
            </div>
          ))}
        </Section>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Priorität')} description={t('Höher = früher geprüft')}>
            <NumberInput value={v.priority} onChange={(n) => set('priority', n)} min={0} max={100} />
          </Field>
          <Field label={t('Cooldown pro Benutzer')}>
            <DurationInput value={v.cooldownSeconds} onChange={(n) => set('cooldownSeconds', n ?? 0)} />
          </Field>
          <Field label={t('Nur für Rollen')}>
            <RoleMultiSelect value={v.allowedRoleIds} onChange={(x) => set('allowedRoleIds', x)} />
          </Field>
          <Field label={t('Ignorierte Rollen')}>
            <RoleMultiSelect value={v.ignoredRoleIds} onChange={(x) => set('ignoredRoleIds', x)} />
          </Field>
          {v.event === 'message' && (
            <>
              <Field label={t('Nur in Kanälen')}>
                <ChannelMultiSelect
                  value={v.allowedChannelIds}
                  onChange={(x) => set('allowedChannelIds', x)}
                />
              </Field>
              <Field label={t('Ignorierte Kanäle')}>
                <ChannelMultiSelect
                  value={v.ignoredChannelIds}
                  onChange={(x) => set('ignoredChannelIds', x)}
                />
              </Field>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-6">
          <ToggleRow label={t('Groß-/Kleinschreibung beachten')}>
            <Switch checked={v.caseSensitive} onCheckedChange={(x) => set('caseSensitive', x)} />
          </ToggleRow>
          <ToggleRow label={t('Weitere Trigger danach überspringen')}>
            <Switch checked={v.stopProcessing} onCheckedChange={(x) => set('stopProcessing', x)} />
          </ToggleRow>
        </div>
        {error && <Alert variant="error">{error}</Alert>}
      </div>
    </Dialog>
  );
}

export function TriggersPage() {
  const { meta } = useGuild();
  const { list, create, update, remove } = useCollection<TriggerRow>('/triggers');
  const [edit, setEdit] = useState<{ id?: string; value: TriggerInput } | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const items = list.data ?? [];
  const atLimit = useAtLimit('triggers.count', items.length);
  const toInput = (item: TriggerRow): TriggerInput => {
    const r = triggerInputSchema.safeParse(item);
    return r.success ? r.data : item;
  };
  const save = (value: TriggerInput) => {
    const opts = { onSuccess: () => setEdit(null) };
    if (edit?.id) update.mutate({ id: edit.id, body: value }, opts);
    else create.mutate(value, opts);
  };
  const empty: TriggerInput = {
    name: t('Neuer Trigger'),
    event: 'message',
    matchType: 'keyword',
    pattern: '',
    caseSensitive: false,
    actions: [defaultAction('reply')],
    priority: 50,
    stopProcessing: false,
    cooldownSeconds: 0,
    allowedRoleIds: [],
    ignoredRoleIds: [],
    allowedChannelIds: [],
    ignoredChannelIds: [],
    enabled: true,
  };
  return (
    <>
      <PageHeader
        title={t('Trigger')}
        description={t(
          'Automatische Aktionen bei Nachrichten, Beitritten oder Austritten – z. B. Auto-Antworten, Reaktionen oder Rollen.',
        )}
        module="triggers"
      />
      <Section
        title={t('Trigger')}
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={items.length} feature="triggers.count" />
            <Button size="sm" disabled={atLimit} onClick={() => setEdit({ value: empty })}>
              <Plus /> {t('Neu')}
            </Button>
          </div>
        }
      >
        {items.length === 0 && !list.isPending && (
          <EmptyState icon={<Zap />} title={t('Noch keine Trigger')} />
        )}
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.event === 'message'
                    ? `${item.matchType}: ${item.pattern || '*'}`
                    : item.event === 'join'
                      ? 'Beitritt'
                      : 'Austritt'}{' '}
                  · {item.actions.map((a) => t(ACTION_LABELS[a.type])).join(', ')}
                </p>
              </div>
              <Badge variant="secondary">P{item.priority}</Badge>
              <Switch
                checked={item.enabled}
                aria-label={t('Aktiv')}
                onCheckedChange={(x) =>
                  update.mutate({ id: item.id, body: { ...toInput(item), enabled: x } })
                }
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Bearbeiten')}
                onClick={() => setEdit({ id: item.id, value: toInput(item) })}
              >
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(item.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {edit && (
        <TriggerDialog
          initial={edit.value}
          onClose={() => setEdit(null)}
          onSave={save}
          saving={create.isPending || update.isPending}
          maxActions={meta.entitlements.limits['triggers.actionsPerTrigger'] ?? 2}
        />
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Trigger löschen?')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}
