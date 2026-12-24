'use client';
import {
  t,
  AUTOMOD_RULE_TYPES,
  automodRuleInputSchema,
  type AutomodAction,
  type AutomodConditions,
  type AutomodRuleInput,
  type AutomodRuleType,
} from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Input,
  Label,
  NativeSelect,
  Switch,
  TagInput,
  Textarea,
  useToast,
} from '@nexora/ui';
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { FormatField } from '@/components/discord/format-field';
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
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

type Rule = AutomodRuleInput & { id: string; priority: number };

export const RULE_META: Record<
  AutomodRuleType,
  { label: string; description: string; defaults: AutomodConditions }
> = {
  spam: {
    label: 'Spam',
    description: 'Zu viele Nachrichten in kurzer Zeit',
    defaults: { type: 'spam', maxCount: 5, windowSeconds: 5 },
  },
  duplicates: {
    label: 'Duplikate',
    description: 'Gleiche Nachricht wiederholt',
    defaults: { type: 'duplicates', maxCount: 3, windowSeconds: 30 },
  },
  mentionSpam: {
    label: 'Mention-Spam',
    description: 'Zu viele Erwähnungen in einer Nachricht',
    defaults: { type: 'mentionSpam', maxMentions: 5 },
  },
  massMention: {
    label: 'Massen-Erwähnung',
    description: '@everyone / @here ohne Berechtigung',
    defaults: { type: 'massMention' },
  },
  invites: {
    label: 'Einladungslinks',
    description: 'Discord-Einladungen zu anderen Servern',
    defaults: { type: 'invites', allowOwnGuild: true, allowedInviteCodes: [] },
  },
  links: {
    label: 'Links',
    description: 'Links blockieren, Whitelist oder Blacklist',
    defaults: { type: 'links', mode: 'blacklist', domains: [] },
  },
  badWords: {
    label: 'Wortfilter',
    description: 'Eigene Liste unerwünschter Wörter',
    defaults: { type: 'badWords', words: [], matchMode: 'word', normalize: true },
  },
  slurs: {
    label: 'Beleidigungen/Slurs',
    description: 'Zentral gepflegte Liste diskriminierender Begriffe',
    defaults: { type: 'slurs', normalize: true },
  },
  attachmentSpam: {
    label: 'Anhang-Spam',
    description: 'Zu viele Anhänge in kurzer Zeit',
    defaults: { type: 'attachmentSpam', maxCount: 5, windowSeconds: 10 },
  },
  emojiSpam: {
    label: 'Emoji-Spam',
    description: 'Zu viele Emojis',
    defaults: { type: 'emojiSpam', maxEmojis: 10 },
  },
  caps: {
    label: 'Großbuchstaben',
    description: 'Übermäßige Großschreibung',
    defaults: { type: 'caps', minLength: 10, maxPercent: 70 },
  },
  zalgo: {
    label: 'Zalgo-Text',
    description: 'Übermäßig kombinierte Zeichen',
    defaults: { type: 'zalgo', maxCombiningRatio: 0.3 },
  },
  newlines: {
    label: 'Zeilen-Flood',
    description: 'Zu viele Zeilenumbrüche',
    defaults: { type: 'newlines', maxLines: 15 },
  },
  regex: {
    label: 'Regex (Premium)',
    description: 'Eigene reguläre Ausdrücke',
    defaults: { type: 'regex', patterns: [], flags: 'i' },
  },
};

const ACTION_LABEL: Record<AutomodAction['type'], string> = {
  delete: 'Nachricht löschen',
  warn: 'Verwarnen',
  timeout: 'Timeout',
  kick: 'Kicken',
  ban: 'Bannen',
  tempban: 'Temporär bannen',
  addRole: 'Rolle hinzufügen',
  alert: 'Alarm an Kanal',
};

export function newRule(type: AutomodRuleType): AutomodRuleInput {
  return {
    name: t(RULE_META[type].label),
    enabled: true,
    conditions: structuredClone(RULE_META[type].defaults),
    actions: [{ type: 'delete' }, { type: 'warn' }],
    exemptChannelIds: [],
    exemptRoleIds: [],
    onlyChannelIds: [],
    warnMessage: t('{user(mention)}, deine Nachricht wurde entfernt: {rule}.'),
    logToModlog: true,
    cooldownSeconds: 0,
  };
}

function ConditionsEditor({
  value,
  onChange,
}: {
  value: AutomodConditions;
  onChange: (c: AutomodConditions) => void;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const set = (patch: Record<string, unknown>) => onChange({ ...value, ...patch } as any);
  switch (value.type) {
    case 'spam':
    case 'duplicates':
    case 'attachmentSpam':
      return (
        <div className="flex flex-wrap gap-4">
          <Field label={t('Maximal erlaubt')}>
            <NumberInput value={value.maxCount} onChange={(n) => set({ maxCount: n })} min={1} max={100} />
          </Field>
          <Field label={t('Zeitfenster (Sekunden)')}>
            <NumberInput
              value={value.windowSeconds}
              onChange={(n) => set({ windowSeconds: n })}
              min={1}
              max={3600}
            />
          </Field>
        </div>
      );
    case 'mentionSpam':
      return (
        <Field label={t('Max. Erwähnungen pro Nachricht')}>
          <NumberInput
            value={value.maxMentions}
            onChange={(n) => set({ maxMentions: n })}
            min={1}
            max={100}
          />
        </Field>
      );
    case 'massMention':
      return (
        <p className="text-sm text-muted-foreground">
          {t('Greift, wenn @everyone oder @here ohne die Berechtigung „Alle erwähnen“ verwendet wird.')}
        </p>
      );
    case 'invites':
      return (
        <div className="space-y-3">
          <ToggleRow label={t('Einladungen zu diesem Server erlauben')}>
            <Switch checked={value.allowOwnGuild} onCheckedChange={(v) => set({ allowOwnGuild: v })} />
          </ToggleRow>
          <Field label={t('Erlaubte Einladungscodes')}>
            <TagInput
              value={value.allowedInviteCodes}
              onChange={(v) => set({ allowedInviteCodes: v })}
              max={100}
              placeholder={t('z. B. abc123')}
            />
          </Field>
        </div>
      );
    case 'links':
      return (
        <div className="space-y-3">
          <Field label={t('Modus')}>
            <NativeSelect value={value.mode} onChange={(e) => set({ mode: e.target.value })}>
              <option value="blockAll">{t('Alle Links blockieren')}</option>
              <option value="whitelist">{t('Nur erlaubte Domains (Whitelist)')}</option>
              <option value="blacklist">{t('Bestimmte Domains blockieren (Blacklist)')}</option>
            </NativeSelect>
          </Field>
          {value.mode !== 'blockAll' && (
            <Field
              label={value.mode === 'whitelist' ? t('Erlaubte Domains') : t('Blockierte Domains')}
              description={t('Subdomains sind eingeschlossen.')}
            >
              <TagInput
                value={value.domains}
                onChange={(v) =>
                  set({
                    domains: v.map((d) =>
                      d
                        .toLowerCase()
                        .replace(/^https?:\/\//, '')
                        .replace(/\/.*$/, ''),
                    ),
                  })
                }
                max={500}
                placeholder="example.com"
              />
            </Field>
          )}
        </div>
      );
    case 'badWords':
      return (
        <div className="space-y-3">
          <Field label={t('Wörter')} description={t('Mindestens ein Wort.')}>
            <TagInput value={value.words} onChange={(v) => set({ words: v })} max={1000} />
          </Field>
          <Field label={t('Abgleich')}>
            <NativeSelect value={value.matchMode} onChange={(e) => set({ matchMode: e.target.value })}>
              <option value="word">{t('Ganzes Wort')}</option>
              <option value="contains">{t('Enthält')}</option>
            </NativeSelect>
          </Field>
          <ToggleRow
            label={t('Umgehungen erkennen')}
            description={t('Leetspeak, Sonderzeichen, Akzente normalisieren')}
          >
            <Switch checked={value.normalize} onCheckedChange={(v) => set({ normalize: v })} />
          </ToggleRow>
        </div>
      );
    case 'slurs':
      return (
        <ToggleRow
          label={t('Umgehungen erkennen')}
          description={t('Die Liste wird plattformweit von Administratoren gepflegt.')}
        >
          <Switch checked={value.normalize} onCheckedChange={(v) => set({ normalize: v })} />
        </ToggleRow>
      );
    case 'emojiSpam':
      return (
        <Field label={t('Max. Emojis')}>
          <NumberInput value={value.maxEmojis} onChange={(n) => set({ maxEmojis: n })} min={1} max={200} />
        </Field>
      );
    case 'caps':
      return (
        <div className="flex flex-wrap gap-4">
          <Field label={t('Ab Länge')}>
            <NumberInput value={value.minLength} onChange={(n) => set({ minLength: n })} min={1} max={2000} />
          </Field>
          <Field label={t('Max. Großbuchstaben (%)')}>
            <NumberInput
              value={value.maxPercent}
              onChange={(n) => set({ maxPercent: n })}
              min={10}
              max={100}
            />
          </Field>
        </div>
      );
    case 'zalgo':
      return (
        <Field label={t('Max. Anteil kombinierender Zeichen (0–1)')}>
          <NumberInput
            value={value.maxCombiningRatio}
            onChange={(n) => set({ maxCombiningRatio: n })}
            min={0.01}
            max={1}
            step={0.05}
          />
        </Field>
      );
    case 'newlines':
      return (
        <Field label={t('Max. Zeilen')}>
          <NumberInput value={value.maxLines} onChange={(n) => set({ maxLines: n })} min={1} max={200} />
        </Field>
      );
    case 'regex':
      return (
        <div className="space-y-3">
          <Field
            label={t('Muster')}
            description={t('Max. 20 Muster, je 300 Zeichen. Potenziell langsame Muster werden abgelehnt.')}
          >
            <TagInput
              value={value.patterns}
              onChange={(v) => set({ patterns: v })}
              max={20}
              validate={(p) => {
                try {
                  new RegExp(p);
                  return null;
                } catch {
                  return t('Ungültiger regulärer Ausdruck');
                }
              }}
            />
          </Field>
          <Field label={t('Flags')}>
            <Input
              value={value.flags}
              onChange={(e) => set({ flags: e.target.value.replace(/[^imsu]/g, '') })}
              className="w-24"
            />
          </Field>
        </div>
      );
  }
}

function ActionsEditor({
  value,
  onChange,
}: {
  value: AutomodAction[];
  onChange: (a: AutomodAction[]) => void;
}) {
  const setAt = (i: number, patch: Partial<AutomodAction>) =>
    onChange(value.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return (
    <div className="space-y-2">
      {value.map((a, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2">
          <NativeSelect
            value={a.type}
            onChange={(e) =>
              setAt(i, {
                type: e.target.value as AutomodAction['type'],
                durationSeconds: undefined,
                roleId: undefined,
                channelId: undefined,
              })
            }
            className="w-48"
            aria-label={t('Aktion')}
          >
            {Object.entries(ACTION_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {t(l)}
              </option>
            ))}
          </NativeSelect>
          {(a.type === 'timeout' || a.type === 'tempban') && (
            <DurationInput
              value={a.durationSeconds ?? 600}
              onChange={(v) => setAt(i, { durationSeconds: v })}
              min={10}
            />
          )}
          {a.type === 'addRole' && (
            <div className="w-56">
              <RoleSelect
                value={a.roleId}
                onChange={(v) => setAt(i, { roleId: v ?? undefined })}
                nullable={false}
              />
            </div>
          )}
          {a.type === 'alert' && (
            <div className="w-56">
              <ChannelSelect
                value={a.channelId}
                onChange={(v) => setAt(i, { channelId: v ?? undefined })}
                placeholder={t('Alarmkanal')}
              />
            </div>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto"
            aria-label={t('Aktion entfernen')}
            disabled={value.length <= 1}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        disabled={value.length >= 5}
        onClick={() => onChange([...value, { type: 'delete' }])}
      >
        <Plus /> {t('Aktion')}
      </Button>
    </div>
  );
}

function RuleDialog({
  initial,
  onClose,
  onSave,
  saving,
}: {
  initial: AutomodRuleInput;
  onClose: () => void;
  onSave: (r: AutomodRuleInput) => void;
  saving: boolean;
}) {
  const [r, setR] = useState<AutomodRuleInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof AutomodRuleInput>(k: K, v: AutomodRuleInput[K]) =>
    setR((s) => ({ ...s, [k]: v }));
  const submit = () => {
    const parsed = automodRuleInputSchema.safeParse({
      ...r,
      dmMessage: r.dmMessage?.trim() ? r.dmMessage : undefined,
    });
    if (!parsed.success)
      return setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    setError(null);
    onSave(parsed.data);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('Automod-Regel')}
      description={t(RULE_META[r.conditions.type].description)}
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
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label={t('Name')}>
            <Input value={r.name} onChange={(e) => set('name', e.target.value)} maxLength={64} />
          </Field>
          <Field label={t('Aktiv')}>
            <Switch checked={r.enabled} onCheckedChange={(v) => set('enabled', v)} />
          </Field>
        </div>
        <div className="space-y-2">
          <Label>{t('Bedingung: {label}', { label: t(RULE_META[r.conditions.type].label) })}</Label>
          <ConditionsEditor value={r.conditions} onChange={(c) => set('conditions', c)} />
        </div>
        <div className="space-y-2">
          <Label>{t('Aktionen (in Reihenfolge)')}</Label>
          <ActionsEditor value={r.actions} onChange={(a) => set('actions', a)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Nur in diesen Kanälen')} description={t('Leer = überall')}>
            <ChannelMultiSelect value={r.onlyChannelIds} onChange={(v) => set('onlyChannelIds', v)} />
          </Field>
          <Field label={t('Ausgenommene Kanäle')}>
            <ChannelMultiSelect value={r.exemptChannelIds} onChange={(v) => set('exemptChannelIds', v)} />
          </Field>
          <Field label={t('Ausgenommene Rollen')} className="sm:col-span-2">
            <RoleMultiSelect value={r.exemptRoleIds} onChange={(v) => set('exemptRoleIds', v)} />
          </Field>
        </div>
        <Field
          label={t('Hinweis im Kanal')}
          description={t(
            'Wird bei „Verwarnen“ bzw. „Nachricht löschen“ kurz angezeigt. {user(mention)}, {rule}',
          )}
        >
          <FormatField
            value={r.warnMessage}
            onChange={(x) => set('warnMessage', x)}
            variables={['user', 'rule', 'server', 'channel']}
            max={500}
          />
        </Field>
        <Field label={t('Direktnachricht an Mitglied (optional)')}>
          <FormatField
            value={r.dmMessage ?? ''}
            onChange={(x) => set('dmMessage', x)}
            variables={['user', 'rule', 'server', 'channel']}
            max={1000}
            rows={2}
          />
        </Field>
        <div className="flex flex-wrap gap-6">
          <Field
            label={t('Cooldown pro Mitglied')}
            description={t('Mindestabstand zwischen zwei Auslösungen')}
          >
            <DurationInput value={r.cooldownSeconds} onChange={(v) => set('cooldownSeconds', v ?? 0)} />
          </Field>
          <ToggleRow label={t('Im Modlog protokollieren')}>
            <Switch checked={r.logToModlog} onCheckedChange={(v) => set('logToModlog', v)} />
          </ToggleRow>
        </div>
        {error && <Alert variant="error">{error}</Alert>}
      </div>
    </Dialog>
  );
}

export function AutomodPage() {
  const { guildId, meta } = useGuild();
  const { list, create, update, remove, invalidate } = useCollection<Rule>('/automod/rules');
  const [editing, setEditing] = useState<{ id?: string; rule: AutomodRuleInput } | null>(null);
  const [picker, setPicker] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const toast = useToast();
  const rules = list.data ?? [];
  const atLimit = useAtLimit('automod.rules', rules.length);
  const reorder = useMutation({
    mutationFn: (ids: string[]) =>
      api(`/guilds/${guildId}/automod/rules-order`, { method: 'PUT', body: { ids } }),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(t('Sortieren fehlgeschlagen'), errorMessage(e)),
  });
  const move = (i: number, d: number) => {
    const ids = rules.map((r) => r.id);
    const [x] = ids.splice(i, 1);
    ids.splice(i + d, 0, x!);
    reorder.mutate(ids);
  };
  const save = (rule: AutomodRuleInput) => {
    const done = { onSuccess: () => setEditing(null) };
    if (editing?.id) update.mutate({ id: editing.id, body: rule }, done);
    else create.mutate(rule, done);
  };

  return (
    <>
      <PageHeader
        title={t('Automod')}
        description={t(
          'Regeln werden in der angezeigten Reihenfolge geprüft; die erste zutreffende Regel löst ihre Aktionen aus.',
        )}
        module="automod"
      />
      <div className="space-y-6">
        <Section
          title={t('Regeln')}
          actions={
            <div className="flex items-center gap-2">
              <LimitBadge used={rules.length} feature="automod.rules" />
              <Button size="sm" onClick={() => setPicker(true)} disabled={atLimit}>
                <Plus /> {t('Regel')}
              </Button>
            </div>
          }
        >
          {atLimit && (
            <Alert variant="warning">
              {t('Regel-Limit erreicht. Mit Premium sind mehr Regeln möglich.')}
            </Alert>
          )}
          {rules.length === 0 && !list.isPending && (
            <EmptyState
              icon={<ShieldAlert />}
              title={t('Noch keine Regeln')}
              description={t('Lege z. B. einen Spam- oder Link-Filter an.')}
            />
          )}
          <ul className="space-y-2">
            {rules.map((r, i) => (
              <li key={r.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col">
                  <button
                    type="button"
                    aria-label={t('Nach oben')}
                    disabled={i === 0 || reorder.isPending}
                    onClick={() => move(i, -1)}
                    className="text-muted-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('Nach unten')}
                    disabled={i === rules.length - 1 || reorder.isPending}
                    onClick={() => move(i, 1)}
                    className="text-muted-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="secondary">
                      {t(RULE_META[r.conditions.type]?.label ?? r.conditions.type)}
                    </Badge>
                    {r.actions.map((a, j) => (
                      <Badge key={j} variant="outline">
                        {t(ACTION_LABEL[a.type])}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Switch
                  checked={r.enabled}
                  aria-label={t('Regel aktiv')}
                  onCheckedChange={(v) => update.mutate({ id: r.id, body: { ...r, enabled: v } })}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t('Bearbeiten')}
                  onClick={() => setEditing({ id: r.id, rule: r })}
                >
                  <Pencil />
                </Button>
                <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(r.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </Section>
        <ModuleConfigForm module="automod">{(f) => <AutomodGlobal f={f} />}</ModuleConfigForm>
      </div>
      <Dialog open={picker} onOpenChange={setPicker} title={t('Regeltyp wählen')} className="max-w-2xl">
        <div className="grid gap-2 sm:grid-cols-2">
          {AUTOMOD_RULE_TYPES.map((item) => {
            const locked = item === 'regex' && !meta.entitlements.features['automod.regexRules'];
            return (
              <button
                key={item}
                type="button"
                disabled={locked}
                onClick={() => (setPicker(false), setEditing({ rule: newRule(item) }))}
                className="rounded-lg border border-border p-3 text-left hover:border-primary disabled:opacity-50"
              >
                <p className="text-sm font-medium">{t(RULE_META[item].label)}</p>
                <p className="text-xs text-muted-foreground">
                  {locked ? t('Erfordert Premium') : t(RULE_META[item].description)}
                </p>
              </button>
            );
          })}
        </div>
      </Dialog>
      {editing && (
        <RuleDialog
          initial={editing.rule}
          onClose={() => setEditing(null)}
          onSave={save}
          saving={create.isPending || update.isPending}
        />
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Regel löschen?')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function AutomodGlobal({ f }: { f: any }) {
  const esc = useFieldArray({ control: f.control, name: 'escalation' });
  const raidOn = f.watch('raid.enabled');
  const ageOn = f.watch('accountAge.enabled');
  return (
    <>
      <Section title={t('Raid-Schutz')} description={t('Erkennt viele Beitritte in kurzer Zeit.')}>
        <ToggleRow label={t('Raid-Schutz aktiv')}>
          <Controller
            control={f.control}
            name="raid.enabled"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        {raidOn && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Beitritte')}>
              <Controller
                control={f.control}
                name="raid.joinThreshold"
                render={({ field }) => (
                  <NumberInput value={field.value} onChange={field.onChange} min={3} max={500} />
                )}
              />
            </Field>
            <Field label={t('Zeitfenster (Sekunden)')}>
              <Controller
                control={f.control}
                name="raid.windowSeconds"
                render={({ field }) => (
                  <NumberInput value={field.value} onChange={field.onChange} min={5} max={600} />
                )}
              />
            </Field>
            <Field label={t('Aktion für neue Mitglieder')}>
              <NativeSelect {...f.register('raid.action')}>
                <option value="alert">{t('Nur Alarm')}</option>
                <option value="timeout">{t('Timeout')}</option>
                <option value="kick">{t('Kicken')}</option>
                <option value="ban">{t('Bannen')}</option>
              </NativeSelect>
            </Field>
            <Field label={t('Alarmkanal')}>
              <Controller
                control={f.control}
                name="raid.alertChannelId"
                render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </div>
        )}
      </Section>
      <Section title={t('Account-Alter')} description={t('Neue Discord-Accounts beim Beitritt filtern.')}>
        <ToggleRow label={t('Mindestalter prüfen')}>
          <Controller
            control={f.control}
            name="accountAge.enabled"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        {ageOn && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Mindestalter (Tage)')}>
              <Controller
                control={f.control}
                name="accountAge.minDays"
                render={({ field }) => (
                  <NumberInput value={field.value} onChange={field.onChange} min={1} max={365} />
                )}
              />
            </Field>
            <Field label={t('Aktion')}>
              <NativeSelect {...f.register('accountAge.action')}>
                <option value="kick">{t('Kicken')}</option>
                <option value="timeout">{t('Timeout')}</option>
                <option value="ban">{t('Bannen')}</option>
              </NativeSelect>
            </Field>
            <Field label={t('DM-Nachricht')} className="sm:col-span-2">
              <Textarea {...f.register('accountAge.dmMessage')} maxLength={1000} rows={2} />
            </Field>
          </div>
        )}
      </Section>
      <Section
        title={t('Eskalation bei Wiederholung')}
        description={t('Zusätzliche Strafe bei wiederholten Automod-Verstößen.')}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={esc.fields.length >= 10}
            onClick={() =>
              esc.append({ violations: 3, windowMinutes: 60, action: 'timeout', durationSeconds: 3600 })
            }
          >
            <Plus /> {t('Stufe')}
          </Button>
        }
      >
        {esc.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('Keine Eskalationsstufen.')}</p>
        )}
        {esc.fields.map((e, i) => (
          <div key={e.id} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
            <Field label={t('Verstöße')}>
              <Controller
                control={f.control}
                name={`escalation.${i}.violations`}
                render={({ field }) => (
                  <NumberInput
                    value={field.value}
                    onChange={field.onChange}
                    min={2}
                    max={100}
                    className="w-24"
                  />
                )}
              />
            </Field>
            <Field label={t('Innerhalb (Minuten)')}>
              <Controller
                control={f.control}
                name={`escalation.${i}.windowMinutes`}
                render={({ field }) => (
                  <NumberInput
                    value={field.value}
                    onChange={field.onChange}
                    min={1}
                    max={10080}
                    className="w-28"
                  />
                )}
              />
            </Field>
            <Field label={t('Aktion')}>
              <NativeSelect {...f.register(`escalation.${i}.action`)} className="w-36">
                <option value="timeout">{t('Timeout')}</option>
                <option value="kick">{t('Kick')}</option>
                <option value="ban">{t('Bann')}</option>
                <option value="tempban">{t('Tempbann')}</option>
              </NativeSelect>
            </Field>
            <Field label={t('Dauer')}>
              <Controller
                control={f.control}
                name={`escalation.${i}.durationSeconds`}
                render={({ field }) => (
                  <DurationInput value={field.value} onChange={field.onChange} min={60} allowEmpty />
                )}
              />
            </Field>
            <Button variant="ghost" size="icon" aria-label={t('Entfernen')} onClick={() => esc.remove(i)}>
              <Trash2 />
            </Button>
          </div>
        ))}
      </Section>
      <Section
        title={t('Globale Ausnahmen')}
        description={t(
          'Gilt für alle Regeln. Administratoren und der Server-Eigentümer sind immer ausgenommen.',
        )}
      >
        <Field label={t('Kanäle')}>
          <Controller
            control={f.control}
            name="exemptChannelIds"
            render={({ field }) => <ChannelMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label={t('Rollen')}>
          <Controller
            control={f.control}
            name="exemptRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
      </Section>
    </>
  );
}
