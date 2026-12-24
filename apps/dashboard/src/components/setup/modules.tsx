'use client';
import {
  customCommandInputSchema,
  defaultModuleConfig,
  feedInputSchema,
  FUN_COMMANDS,
  isEmbedEmpty,
  LOCALE_NAMES,
  LOCALES,
  LOG_EVENTS,
  reactionRoleInputSchema,
  scheduledMessageInputSchema,
  stickyInputSchema,
  t,
  TEMP_VOICE_PRIVACY,
  triggerInputSchema,
  automodRuleInputSchema,
  type AutomodRuleType,
  type ConfigurableModule,
  type FeedInput,
  type GuildRoleDTO,
  type LogEvent,
  type MessageTemplate,
  type ReactionRoleInput,
  type ModuleConfigs,
  type ModuleKey,
} from '@nexora/shared';
import { Alert, Button, Checkbox, Input, NativeSelect, Switch, TagInput } from '@nexora/ui';
import { Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import type { ZodType } from 'zod';
import { FormatField } from '@/components/discord/format-field';
import { cleanMessage } from '@/components/discord/message-editor';
import { MessagePreview } from '@/components/discord/message-preview';
import { LinesInput } from '@/components/forms/lines-input';
import { Field, NumberInput, RoleMultiSelect, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { FEED_LABEL } from '@/components/modules/automation';
import { newRule, RULE_META } from '@/components/modules/automod';
import { ComponentsPreview } from '@/components/modules/reaction-roles';
import { TIMEZONES } from '@/components/modules/general';
import { LOG_EVENT_GROUPS } from '@/components/modules/logging';
import { newStatCounter, StatCounters } from '@/components/modules/stat-channels';
import { newTicketCategory, TicketCategories, TicketPanelPreview } from '@/components/modules/tickets';
import { useGuild } from '@/hooks/use-guild';
import {
  ChannelField,
  ChannelsField,
  ChoiceCards,
  ChoiceField,
  DurationField,
  EmojiField,
  MessageField,
  NumberField,
  RoleField,
  RoleHint,
  RolesField,
  SwitchRow,
  TextField,
  useSetupForm,
  type SetupValues,
} from './fields';

/** Vorhandener Eintrag einer Sammlung (Automod-Regel, Befehl, Feed …). */
export interface Existing {
  id: string;
  name?: string;
  source?: string;
  channelId?: string;
  conditions?: { type: AutomodRuleType };
}

export interface SetupContext {
  configs: ModuleConfigs;
  existing: Existing[];
  roles: GuildRoleDTO[];
}

export interface SetupStep {
  title: () => string;
  /** Erklärt Anfängern, worum es geht und was empfohlen ist. */
  text: () => string;
  render: () => ReactNode;
  /** Oberste Schlüssel der Konfiguration, die auf diesem Schritt geprüft werden. */
  fields?: string[];
  /** Meldung, wenn eine nötige Angabe fehlt – sonst wäre das Modul an, ohne etwas zu tun. */
  check?: (v: SetupValues, ctx: SetupContext) => string | null;
  when?: (v: SetupValues) => boolean;
}

export interface SetupModule {
  /** Was das Modul macht. */
  about: () => string;
  /** Beispiel aus dem Serveralltag. */
  example: () => string;
  /** Was vorher in Discord vorhanden sein sollte. */
  needs?: () => string;
  /** Ist dieses Limit 0, ist das Modul im aktuellen Tarif nicht enthalten. */
  lockedBy?: string;
  config?: ConfigurableModule;
  /** Startwerte: ergänzt fehlende erste Einträge, ändert vorhandene nie. */
  prepare?: (ctx: SetupContext) => Partial<SetupValues>;
  /** Entfernt vor dem Speichern Vorlagen, die leer geblieben sind. */
  clean?: (config: SetupValues['config']) => SetupValues['config'];
  steps: SetupStep[];
  /** Einträge, die beim Speichern neu angelegt werden. */
  create?: {
    path: string;
    feature: string;
    schema: ZodType;
    /** Fragt zuerst, ob jetzt ein Eintrag angelegt werden soll. */
    ask?: () => { question: string; none: string };
    build: (v: SetupValues, ctx: SetupContext) => { key: string; body: unknown }[];
    /** Nach dem Anlegen in Discord veröffentlichen. */
    publish?: boolean;
  };
}

const isMessageEmpty = (m: MessageTemplate) => {
  const { content, embed } = cleanMessage(m);
  return !content.trim() && isEmbedEmpty(embed);
};
const wants = (v: SetupValues) => v.extra.create === 'yes';
const shortId = () => crypto.randomUUID().slice(0, 12);
const channelMissing = () => t('Wähle einen Kanal aus. Ohne Kanal kann das Modul nichts tun.');

/* ------------------------------------------------------------------ Bausteine einzelner Schritte */

function RegionFields() {
  const { register } = useSetupForm();
  return (
    <>
      <Field label={t('Bot-Sprache')}>
        <NativeSelect {...register('config.language')}>
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {LOCALE_NAMES[l]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('Zeitzone')}>
        <NativeSelect {...register('config.timezone')}>
          {TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </>
  );
}

const WARN_LADDER = [
  { count: 3, action: 'timeout', durationSeconds: 3600 },
  { count: 5, action: 'timeout', durationSeconds: 86_400 },
  { count: 7, action: 'kick' },
];
/** Vergleich unabhängig von Schlüsselreihenfolge und nicht gesetzten Feldern. */
export const sameJson = (a: unknown, b: unknown) => {
  const norm = (x: unknown) =>
    JSON.stringify(x, (_k, v: unknown) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => p.localeCompare(q)))
        : v,
    );
  return norm(a) === norm(b);
};

function WarnLadder() {
  const { watch, setValue } = useSetupForm();
  const current = watch('config.warnThresholds') as unknown[];
  const original = watch('extra.original') as unknown[];
  const custom = original.length > 0 && !sameJson(original, WARN_LADDER);
  const value = sameJson(current, WARN_LADDER) ? 'ladder' : current.length === 0 ? 'none' : 'keep';
  return (
    <ChoiceCards
      legend={t('Was soll bei mehreren Warnungen passieren?')}
      value={value}
      onChange={(v) =>
        setValue('config.warnThresholds', v === 'ladder' ? WARN_LADDER : v === 'keep' ? original : [])
      }
      choices={[
        {
          value: 'ladder',
          label: t('Empfohlen: Schritt für Schritt strenger'),
          description: t(
            '3 Warnungen: 1 Stunde Timeout. 5 Warnungen: 1 Tag Timeout. 7 Warnungen: Kick vom Server.',
          ),
        },
        {
          value: 'none',
          label: t('Nichts automatisch'),
          description: t('Warnungen werden nur gezählt, dein Team entscheidet selbst.'),
        },
        ...(custom
          ? [
              {
                value: 'keep' as const,
                label: t('Bisherige Stufen behalten'),
                description: t('Deine eigenen Eskalationsstufen bleiben unverändert.'),
              },
            ]
          : []),
      ]}
    />
  );
}

/** Regeltypen, die ohne weitere Angaben sinnvoll arbeiten. Weitere gibt es auf der Automod-Seite. */
const SIMPLE_RULES: AutomodRuleType[] = [
  'spam',
  'duplicates',
  'invites',
  'mentionSpam',
  'massMention',
  'attachmentSpam',
  'emojiSpam',
  'caps',
  'newlines',
  'zalgo',
];
const RECOMMENDED_RULES: AutomodRuleType[] = ['spam', 'invites', 'mentionSpam', 'massMention'];

function RulePicker() {
  const { watch, setValue } = useSetupForm();
  const chosen = watch('extra.rules') as AutomodRuleType[];
  const present = watch('extra.present') as AutomodRuleType[];
  return (
    <>
      {present.length > 0 && (
        <Alert variant="info" title={t('Schon eingerichtet')}>
          {[...new Set(present)].map((r) => t(RULE_META[r].label)).join(', ')}
        </Alert>
      )}
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">{t('Neue Regeln')}</legend>
        {SIMPLE_RULES.filter((r) => !present.includes(r)).map((r) => (
          <label
            key={r}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted"
          >
            <Checkbox
              className="mt-0.5"
              checked={chosen.includes(r)}
              onChange={(e) =>
                setValue('extra.rules', e.target.checked ? [...chosen, r] : chosen.filter((x) => x !== r))
              }
            />
            <span>
              <span className="block text-sm font-medium">{t(RULE_META[r].label)}</span>
              <span className="block text-xs text-muted-foreground">{t(RULE_META[r].description)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {!present.includes('badWords') && (
        <Field
          label={t('Verbotene Wörter (optional)')}
          description={t('Mit Enter hinzufügen. Leer lassen, wenn du keinen Wortfilter möchtest.')}
        >
          <TagInput
            value={watch('extra.words') as string[]}
            onChange={(w) => setValue('extra.words', w)}
            max={1000}
            validate={(w) => (w.length > 100 ? t('Höchstens 100 Zeichen') : null)}
          />
        </Field>
      )}
    </>
  );
}

function LogEventGroups() {
  const { control } = useSetupForm();
  return (
    <Controller
      control={control}
      name="config.routes.0.events"
      render={({ field }) => {
        const val = field.value as LogEvent[];
        return (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-medium">{t('Diese Ereignisse protokollieren')}</legend>
            {LOG_EVENT_GROUPS.map((g) => {
              const on = g.events.filter((e) => val.includes(e)).length;
              return (
                <label
                  key={g.label}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={on === g.events.length}
                    ref={(el: HTMLInputElement | null) => {
                      if (el) el.indeterminate = on > 0 && on < g.events.length;
                    }}
                    onChange={(e) =>
                      field.onChange(
                        e.target.checked
                          ? [...new Set([...val, ...g.events])]
                          : val.filter((x) => !g.events.includes(x)),
                      )
                    }
                  />
                  <span className="flex-1 font-medium">{t(g.label)}</span>
                  <span className="text-xs text-muted-foreground">
                    {on} / {g.events.length}
                  </span>
                </label>
              );
            })}
          </fieldset>
        );
      }}
    />
  );
}

function JoinRoles() {
  const { control } = useSetupForm();
  return (
    <Field label={t('Rollen für neue Mitglieder')}>
      <Controller
        control={control}
        name="config.roles"
        render={({ field }) => {
          const val = field.value as { roleId: string; delaySeconds: number }[];
          return (
            <RoleMultiSelect
              assignableOnly
              value={val.map((r) => r.roleId)}
              // Vorhandene Rollen behalten ihre eingestellte Verzögerung
              onChange={(ids) =>
                field.onChange(
                  ids.map((id) => val.find((r) => r.roleId === id) ?? { roleId: id, delaySeconds: 0 }),
                )
              }
            />
          );
        }}
      />
    </Field>
  );
}

function RoleButtons() {
  const { control, register, watch } = useSetupForm();
  const { meta } = useGuild();
  const list = useFieldArray({ control, name: 'extra.options' });
  const max = meta.entitlements.limits['reactionRoles.rolesPerMessage'] ?? 10;
  const type = watch('extra.type') as string;
  return (
    <div className="space-y-3">
      {list.fields.map((o, i) => (
        <div key={o.id} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
          <Field label={t('Rolle')} className="min-w-48 flex-1">
            <Controller
              control={control}
              name={`extra.options.${i}.roleId`}
              render={({ field }) => (
                <RoleSelect value={field.value || null} onChange={(v) => field.onChange(v ?? '')} />
              )}
            />
          </Field>
          {type === 'button' && (
            <Field label={t('Text auf dem Button')} className="min-w-40 flex-1">
              <Input
                {...register(`extra.options.${i}.label`)}
                maxLength={80}
                placeholder={t('Leer = Name der Rolle')}
              />
            </Field>
          )}
          <EmojiField
            name={`extra.options.${i}.emoji`}
            label={type === 'button' ? t('Emoji (optional)') : t('Emoji')}
            optional={type === 'button'}
          />
          {list.fields.length > 1 && (
            <Button variant="ghost" size="icon" aria-label={t('Entfernen')} onClick={() => list.remove(i)}>
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        disabled={list.fields.length >= 20 || (max >= 0 && list.fields.length >= max)}
        onClick={() => list.append({ roleId: '', label: '', emoji: '' })}
      >
        <Plus /> {t('Weitere Rolle')}
      </Button>
    </div>
  );
}

/** So sieht die Nachricht samt Buttons oder Reaktionen in Discord aus. */
function RolesPreview() {
  const { watch } = useSetupForm();
  const x = watch('extra') as {
    message: MessageTemplate;
    channelId: string;
    type: ReactionRoleInput['type'];
    options: { roleId: string; label: string; emoji: string }[];
  };
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{t('Vorschau mit Komponenten')}</p>
      <MessagePreview message={x.message} channelId={x.channelId}>
        <ComponentsPreview
          rr={{
            type: x.type,
            options: x.options.map((o) => ({ ...o, style: 'secondary' as const })),
          }}
        />
      </MessagePreview>
    </div>
  );
}

function TicketKinds() {
  const { control } = useSetupForm();
  const { meta } = useGuild();
  return (
    <TicketCategories
      control={control}
      name="config.categories"
      limit={meta.entitlements.limits['tickets.categories'] ?? 3}
      simple
    />
  );
}

function TicketPreview() {
  const { watch } = useSetupForm();
  return <TicketPanelPreview config={watch('config') as ModuleConfigs['tickets']} />;
}

const SPEEDS = {
  slow: { xpMin: 10, xpMax: 15, cooldownSeconds: 90 },
  normal: { xpMin: 15, xpMax: 25, cooldownSeconds: 60 },
  fast: { xpMin: 25, xpMax: 40, cooldownSeconds: 30 },
};

function LevelSpeed() {
  const { watch, setValue } = useSetupForm();
  const { xpMin, xpMax, cooldownSeconds } = watch('config') as ModuleConfigs['levels'];
  const original = watch('extra.original') as (typeof SPEEDS)['slow'];
  const match = (s: unknown) =>
    (Object.keys(SPEEDS) as (keyof typeof SPEEDS)[]).find((k) => sameJson(SPEEDS[k], s));
  const set = (v: keyof typeof SPEEDS | 'keep') => {
    const s = v === 'keep' ? original : SPEEDS[v];
    setValue('config.xpMin', s.xpMin);
    setValue('config.xpMax', s.xpMax);
    setValue('config.cooldownSeconds', s.cooldownSeconds);
  };
  return (
    <ChoiceCards
      legend={t('Wie schnell sollen Mitglieder aufsteigen?')}
      value={match({ xpMin, xpMax, cooldownSeconds }) ?? 'keep'}
      onChange={set}
      choices={[
        {
          value: 'slow',
          label: t('Gemütlich'),
          description: t('10 bis 15 XP, höchstens alle 90 Sekunden. Gut für sehr aktive Server.'),
        },
        {
          value: 'normal',
          label: t('Normal (empfohlen)'),
          description: t('15 bis 25 XP, höchstens einmal pro Minute.'),
        },
        {
          value: 'fast',
          label: t('Schnell'),
          description: t('25 bis 40 XP, höchstens alle 30 Sekunden. Gut für kleine Server.'),
        },
        ...(match(original)
          ? []
          : [
              {
                value: 'keep' as const,
                label: t('Bisherige Werte behalten'),
                description: t('Deine eigenen XP-Einstellungen bleiben unverändert.'),
              },
            ]),
      ]}
    />
  );
}

function LevelAnnounce() {
  const { watch, control } = useSetupForm();
  const mode = watch('config.announce.mode') as string;
  return (
    <>
      <ChoiceField
        name="config.announce.mode"
        legend={t('Wo soll Yukora zum neuen Level gratulieren?')}
        choices={[
          {
            value: 'current',
            label: t('Dort, wo gerade geschrieben wird'),
            description: t('Persönlich und direkt sichtbar.'),
          },
          {
            value: 'channel',
            label: t('In einem festen Kanal'),
            description: t('Hält deine Gesprächskanäle frei.'),
          },
          { value: 'dm', label: t('Per Direktnachricht'), description: t('Nur das Mitglied sieht es.') },
          { value: 'off', label: t('Gar nicht') },
        ]}
      />
      {mode === 'channel' && <ChannelField name="config.announce.channelId" label={t('Kanal')} />}
      {mode !== 'off' && (
        <Field label={t('Nachricht')}>
          <Controller
            control={control}
            name="config.announce.message"
            render={({ field }) => (
              <FormatField
                value={field.value ?? ''}
                onChange={field.onChange}
                variables={['user', 'level', 'server', 'channel']}
                rows={2}
                max={2000}
              />
            )}
          />
        </Field>
      )}
    </>
  );
}

function LevelRewards() {
  const { control } = useSetupForm();
  const { meta } = useGuild();
  const rewards = useFieldArray({ control, name: 'config.roleRewards' });
  const max = meta.entitlements.limits['levels.roleRewards'] ?? 5;
  return (
    <div className="space-y-3">
      {rewards.fields.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t('Noch keine Belohnung. Du kannst diesen Schritt auch überspringen.')}
        </p>
      )}
      {rewards.fields.map((r, i) => (
        <div key={r.id} className="flex flex-wrap items-end gap-3">
          <Field label={t('Ab Level')}>
            <Controller
              control={control}
              name={`config.roleRewards.${i}.level`}
              render={({ field }) => (
                <NumberInput
                  value={field.value}
                  onChange={field.onChange}
                  min={1}
                  max={1000}
                  className="w-24"
                />
              )}
            />
          </Field>
          <Field label={t('Rolle')} className="min-w-56 flex-1">
            <Controller
              control={control}
              name={`config.roleRewards.${i}.roleId`}
              render={({ field }) => (
                <RoleSelect
                  value={field.value || null}
                  onChange={(v) => field.onChange(v ?? '')}
                  nullable={false}
                />
              )}
            />
          </Field>
          <Button variant="ghost" size="icon" aria-label={t('Entfernen')} onClick={() => rewards.remove(i)}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        disabled={max >= 0 && rewards.fields.length >= max}
        onClick={() => rewards.append({ level: (rewards.fields.length + 1) * 5, roleId: '' })}
      >
        <Plus /> {t('Belohnung hinzufügen')}
      </Button>
      <SwitchRow
        name="config.stackRewards"
        label={t('Frühere Belohnungen behalten')}
        description={t('Aus = Mitglieder behalten nur die Rolle ihres höchsten Levels.')}
      />
    </div>
  );
}

function OptionalMessage({
  base,
  label,
  description,
  fallback,
  withChannel,
  variables,
}: {
  base: 'dm' | 'farewell' | 'banAnnouncement';
  label: string;
  description: string;
  fallback: string;
  withChannel?: boolean;
  variables: Parameters<typeof MessageField>[0]['variables'];
}) {
  const { watch, getValues, setValue } = useSetupForm();
  return (
    <>
      <SwitchRow
        name={`config.${base}.enabled`}
        label={label}
        description={description}
        onEnable={() => {
          const m = getValues(`config.${base}.message`);
          if (!m?.content && !m?.embed) setValue(`config.${base}.message`, { content: fallback });
        }}
      />
      {watch(`config.${base}.enabled`) && (
        <>
          {withChannel && <ChannelField name={`config.${base}.channelId`} label={t('Kanal')} />}
          <MessageField
            name={`config.${base}.message`}
            variables={variables}
            channel={withChannel ? `config.${base}.channelId` : undefined}
          />
        </>
      )}
    </>
  );
}

/** Eine ausgeschaltete Nachricht darf leer sein; das Schema verlangt sonst einen Text. */
const dropEmptyMessage = (m: { enabled: boolean; message?: { content: string; embed?: unknown } }) =>
  !m.enabled && !m.message?.content.trim() && !m.message?.embed ? { ...m, message: undefined } : m;

const optionalMessageCheck = (base: 'farewell' | 'banAnnouncement') => (v: SetupValues) =>
  v.config[base].enabled && !v.config[base].channelId
    ? t('Wähle einen Kanal für diese Nachricht oder schalte sie aus.')
    : null;

function Greeting() {
  const { watch } = useSetupForm();
  return (
    <>
      <SwitchRow name="config.messages.0.enabled" label={t('Neue Mitglieder im Kanal begrüßen')} />
      {watch('config.messages.0.enabled') && (
        <>
          <ChannelField name="config.messages.0.channelId" label={t('Kanal')} required />
          <MessageField
            name="config.messages.0.message"
            variables={['user', 'server', 'channel', 'position']}
            channel="config.messages.0.channelId"
          />
          <SwitchRow
            name="config.messages.0.card"
            label={t('Willkommenskarte anhängen')}
            description={t(
              'Ein Bild mit Profilbild und Name. Das Aussehen änderst du später auf der Seite Welcome.',
            )}
          />
        </>
      )}
    </>
  );
}

function SetupLines({
  name,
  label,
  description,
  maxLength,
}: {
  name: 'config.games' | 'config.questions';
  label: string;
  description: string;
  maxLength: number;
}) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <LinesInput value={field.value} onChange={field.onChange} maxLength={maxLength} />
        )}
      />
    </Field>
  );
}

function BirthdayHour() {
  const { control } = useSetupForm();
  return (
    <Field
      label={t('Uhrzeit')}
      description={t('Gilt in der Zeitzone des Mitglieds, sonst in der des Servers.')}
    >
      <Controller
        control={control}
        name="config.announceHour"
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
  );
}

function TemplateField({ name, label }: { name: 'extra.response' | 'extra.message'; label: string }) {
  const { control } = useSetupForm();
  const feed = name === 'extra.message';
  return (
    <Field label={label} description={feed ? t('Variablen: {title}, {url}, {author}') : undefined}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <FormatField
            value={field.value}
            onChange={field.onChange}
            variables={feed ? ['feed', 'server'] : ['user', 'server', 'channel']}
            rows={3}
            max={feed ? 2000 : 4000}
          />
        )}
      />
    </Field>
  );
}

function TriggerReaction() {
  const { watch } = useSetupForm();
  return (
    <>
      <ChoiceField
        name="extra.reaction"
        legend={t('Was soll Yukora tun?')}
        choices={[
          { value: 'reply', label: t('Mit einer Nachricht antworten') },
          { value: 'react', label: t('Mit einem Emoji reagieren') },
        ]}
      />
      {watch('extra.reaction') === 'react' ? (
        <EmojiField name="extra.emoji" label={t('Emoji')} />
      ) : (
        <TemplateField name="extra.response" label={t('Antwort')} />
      )}
    </>
  );
}

const WEEKDAYS: [string, () => string][] = [
  ['1', () => t('Montag')],
  ['2', () => t('Dienstag')],
  ['3', () => t('Mittwoch')],
  ['4', () => t('Donnerstag')],
  ['5', () => t('Freitag')],
  ['6', () => t('Samstag')],
  ['0', () => t('Sonntag')],
];

function Rhythm() {
  const { watch, register } = useSetupForm();
  return (
    <>
      <ChoiceField
        name="extra.rhythm"
        legend={t('Wie oft?')}
        choices={[
          { value: 'daily', label: t('Jeden Tag') },
          { value: 'weekly', label: t('Jede Woche') },
          { value: 'monthly', label: t('Jeden Monat am 1.') },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {watch('extra.rhythm') === 'weekly' && (
          <Field label={t('Wochentag')}>
            <NativeSelect {...register('extra.weekday')}>
              {WEEKDAYS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label()}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        <TextField
          name="extra.time"
          type="time"
          label={t('Uhrzeit')}
          description={t('In der Zeitzone deines Servers')}
        />
      </div>
    </>
  );
}

function FeedSource() {
  const { watch, register, setValue } = useSetupForm();
  const type = watch('extra.type') as FeedInput['type'];
  return (
    <>
      <ChoiceCards
        legend={t('Worüber soll Yukora informieren?')}
        value={type}
        onChange={(v) => {
          setValue('extra.type', v);
          setValue('extra.source', v === 'freeGames' ? 'all' : '');
        }}
        choices={[
          {
            value: 'twitch',
            label: t('Twitch-Streams'),
            description: t('Meldung, sobald ein Kanal live geht.'),
          },
          {
            value: 'youtube',
            label: t('YouTube-Videos'),
            description: t('Meldung bei jedem neuen Video eines Kanals.'),
          },
          {
            value: 'freeGames',
            label: t('Gratis-Spiele'),
            description: t('Meldung, wenn es Spiele gerade kostenlos gibt.'),
          },
          {
            value: 'rss',
            label: t('Webseite oder Blog (RSS)'),
            description: t('Meldung bei neuen Beiträgen einer Seite mit RSS-Feed.'),
          },
        ]}
      />
      {type === 'freeGames' ? (
        <Field label={t('Plattform')}>
          <NativeSelect {...register('extra.source')}>
            <option value="all">{t('Alle')}</option>
            <option value="pc">{t('PC')}</option>
            <option value="steam">{t('Steam')}</option>
            <option value="epic-games-store">{t('Epic Games Store')}</option>
            <option value="gog">{t('GOG')}</option>
          </NativeSelect>
        </Field>
      ) : (
        <TextField
          name="extra.source"
          label={t(FEED_LABEL[type].source)}
          placeholder={FEED_LABEL[type].placeholder}
          description={
            type === 'youtube'
              ? t(
                  'So findest du sie: Öffne den Kanal auf YouTube, klicke in der Beschreibung auf „mehr“, dann auf „Kanal teilen“ → „Kanal-ID kopieren“. Sie beginnt mit UC.',
                )
              : type === 'twitch'
                ? t('Der Name aus der Adresse: twitch.tv/kanalname')
                : t('Die Adresse des Feeds, sie endet oft auf /feed oder .xml.')
          }
        />
      )}
    </>
  );
}

function FunCommands() {
  const { control } = useSetupForm();
  return (
    <Controller
      control={control}
      name="config.disabledCommands"
      render={({ field }) => {
        const off = field.value as string[];
        return (
          <div className="grid gap-x-6 sm:grid-cols-3">
            {FUN_COMMANDS.map((c) => (
              <ToggleRow key={c} label={`/${c}`}>
                <Switch
                  checked={!off.includes(c)}
                  onCheckedChange={(on) => field.onChange(on ? off.filter((x) => x !== c) : [...off, c])}
                />
              </ToggleRow>
            ))}
          </div>
        );
      }}
    />
  );
}

const PRIVACY: Record<(typeof TEMP_VOICE_PRIVACY)[number], () => { label: string; description: string }> = {
  open: () => ({ label: t('Offen'), description: t('Alle können den Kanal sehen und beitreten.') }),
  locked: () => ({
    label: t('Gesperrt'),
    description: t('Alle sehen den Kanal, beitreten können nur Vertraute.'),
  }),
  hidden: () => ({
    label: t('Versteckt'),
    description: t('Nur der Besitzer und Vertraute sehen den Kanal.'),
  }),
};

/* ------------------------------------------------------------------ Alle Module */

/** Reihenfolge und Vollständigkeit kommen aus MODULES; fehlt hier ein Modul, meldet das die Typprüfung. */
export const SETUP: Record<ModuleKey, SetupModule> = {
  general: {
    config: 'general',
    about: () =>
      t(
        'Hier legst du die Grundlagen für deinen Server fest: in welcher Sprache Yukora spricht, welche Zeitzone gilt und wer das Dashboard bedienen darf.',
      ),
    example: () =>
      t('Mit der richtigen Zeitzone kommen Geburtstagsgrüße und geplante Nachrichten zur richtigen Uhrzeit.'),
    steps: [
      {
        title: () => t('Sprache und Zeitzone'),
        text: () =>
          t(
            'In dieser Sprache antwortet der Bot auf deinem Server. Das Dashboard kannst du unabhängig davon umstellen.',
          ),
        fields: ['language', 'timezone'],
        render: () => <RegionFields />,
      },
      {
        title: () => t('Farbe und Präfix'),
        text: () =>
          t(
            'Die Farbe erscheint am Rand vieler Bot-Nachrichten. Das Präfix steht vor deinen selbst erstellten Befehlen, zum Beispiel !regeln. Befehle mit / funktionieren immer.',
          ),
        fields: ['embedColor', 'prefix'],
        render: () => (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="config.embedColor" type="color" label={t('Farbe')} />
            <TextField name="config.prefix" max={5} label={t('Präfix')} />
          </div>
        ),
      },
      {
        title: () => t('Wer darf das Dashboard bedienen?'),
        text: () =>
          t(
            'Wer in Discord „Server verwalten“ darf, hat immer Zugriff. Hier kannst du weitere Rollen freischalten. Wähle nur Rollen, denen du vertraust: Sie können alle Einstellungen des Bots ändern.',
          ),
        fields: ['managerRoleIds'],
        render: () => <RolesField name="config.managerRoleIds" label={t('Zusätzliche Rollen (optional)')} />,
      },
      {
        title: () => t('Wie lange sollen Daten gespeichert bleiben?'),
        text: () =>
          t(
            'Abgeschlossene Moderationsfälle, Notizen des Teams, Statistiken und das Audit-Log werden nach dieser Zeit automatisch gelöscht. 0 bedeutet: Sie bleiben dauerhaft gespeichert.',
          ),
        fields: ['dataRetentionDays'],
        render: () => (
          <NumberField name="config.dataRetentionDays" label={t('Aufbewahrung (Tage)')} min={0} max={3650} />
        ),
      },
    ],
  },
  moderation: {
    config: 'moderation',
    about: () =>
      t(
        'Gibt deinem Team Befehle, um Ordnung zu halten: /warn, /timeout, /kick, /ban und mehr. Jede Maßnahme wird als Fall mit Grund und Datum gespeichert.',
      ),
    example: () =>
      t(
        'Jemand beleidigt andere. Du schreibst /warn, das Mitglied bekommt eine Nachricht, und später sieht dein Team, dass es schon eine Warnung gab.',
      ),
    needs: () => t('Hilfreich: ein Textkanal, den nur dein Team sehen kann.'),
    prepare: ({ configs }) => ({ extra: { original: configs.moderation.warnThresholds } }),
    steps: [
      {
        title: () => t('Wo sollen Maßnahmen protokolliert werden?'),
        text: () =>
          t(
            'In diesem Kanal erscheint jede Warnung und jede Strafe. Nimm am besten einen Kanal, den nur dein Team sieht. Ohne Kanal findest du die Fälle weiterhin im Dashboard.',
          ),
        fields: ['modlogChannelId'],
        render: () => <ChannelField name="config.modlogChannelId" label={t('Modlog-Kanal (empfohlen)')} />,
      },
      {
        title: () => t('Benachrichtigung und Gründe'),
        text: () =>
          t(
            'Klare Gründe helfen allen: dem Mitglied, das die Strafe versteht, und dir, wenn du später nachsiehst.',
          ),
        fields: ['dmOnAction', 'requireReason'],
        render: () => (
          <>
            <SwitchRow
              name="config.dmOnAction"
              label={t('Betroffene per DM benachrichtigen')}
              description={t('Mitglied erhält Grund und Dauer der Strafe.')}
            />
            <SwitchRow
              name="config.requireReason"
              label={t('Grund erforderlich')}
              description={t('Moderationsbefehle ohne Grund werden abgelehnt.')}
            />
          </>
        ),
      },
      {
        title: () => t('Wer ist geschützt?'),
        text: () =>
          t(
            'Mitglieder mit diesen Rollen kann der Bot nicht bestrafen. Trage hier dein Team ein, damit niemand sich versehentlich gegenseitig bannt.',
          ),
        fields: ['protectedRoleIds'],
        render: () => <RolesField name="config.protectedRoleIds" label={t('Geschützte Rollen')} />,
      },
      {
        title: () => t('Mehrere Warnungen'),
        text: () =>
          t('Yukora kann automatisch strenger werden, wenn ein Mitglied immer wieder verwarnt wird.'),
        fields: ['warnThresholds', 'warnExpiryDays'],
        render: () => (
          <>
            <WarnLadder />
            <NumberField
              name="config.warnExpiryDays"
              label={t('Warnungen verfallen nach (Tagen)')}
              description={t('0 = Warnungen zählen dauerhaft.')}
              min={0}
              max={3650}
            />
          </>
        ),
      },
    ],
  },
  automod: {
    config: 'automod',
    about: () =>
      t(
        'Prüft neue Nachrichten automatisch und entfernt Spam, fremde Einladungslinks und andere unerwünschte Inhalte, auch wenn gerade niemand aus deinem Team online ist.',
      ),
    example: () =>
      t('Ein Fremder tritt bei und schickt überall Werbung. Yukora löscht die Nachrichten und verwarnt ihn.'),
    prepare: ({ existing }) => {
      const present = existing.flatMap((r) => (r.conditions ? [r.conditions.type] : []));
      return {
        extra: {
          present,
          // Beim ersten Mal eine sinnvolle Auswahl vorschlagen, später nichts ungefragt ergänzen
          rules: present.length ? [] : RECOMMENDED_RULES,
          words: [],
          strictness: 'warn',
        },
      };
    },
    create: {
      path: '/automod/rules',
      feature: 'automod.rules',
      schema: automodRuleInputSchema,
      build: (v) => {
        const actions = [
          { type: 'delete' },
          ...(v.extra.strictness === 'delete' ? [] : [{ type: 'warn' }]),
          ...(v.extra.strictness === 'timeout' ? [{ type: 'timeout', durationSeconds: 600 }] : []),
        ];
        const rules = (v.extra.rules as AutomodRuleType[]).map((type) => ({
          key: type,
          body: { ...newRule(type), actions },
        }));
        const words = v.extra.words as string[];
        if (words.length)
          rules.push({
            key: 'badWords',
            body: {
              ...newRule('badWords'),
              conditions: { type: 'badWords', words, matchMode: 'word', normalize: true },
              actions,
            },
          });
        return rules;
      },
    },
    steps: [
      {
        title: () => t('Was soll verhindert werden?'),
        text: () =>
          t(
            'Wähle die Regeln aus, die zu deinem Server passen. Die empfohlenen sind beim ersten Mal schon angehakt. Feineinstellungen und Regeln für Links findest du später auf der Automod-Seite.',
          ),
        render: () => <RulePicker />,
        check: (v, { existing }) =>
          existing.length + v.extra.rules.length + v.extra.words.length === 0
            ? t('Wähle mindestens eine Regel. Ohne Regel prüft Automod nichts.')
            : null,
      },
      {
        title: () => t('Wie streng soll Yukora sein?'),
        text: () => t('Das gilt für die Regeln, die du gerade neu ausgewählt hast.'),
        when: (v) => v.extra.rules.length + v.extra.words.length > 0,
        render: () => (
          <ChoiceField
            name="extra.strictness"
            legend={t('Bei einem Verstoß')}
            choices={[
              {
                value: 'delete',
                label: t('Nur löschen'),
                description: t('Die Nachricht verschwindet, mehr nicht.'),
              },
              {
                value: 'warn',
                label: t('Löschen und verwarnen (empfohlen)'),
                description: t('Die Warnung zählt zu den Warnungen aus dem Modul Moderation.'),
              },
              {
                value: 'timeout',
                label: t('Löschen, verwarnen und stummschalten'),
                description: t('Das Mitglied kann 10 Minuten lang nicht schreiben.'),
              },
            ]}
          />
        ),
      },
      {
        title: () => t('Ausnahmen'),
        text: () =>
          t(
            'Hier greifen die Regeln nicht. Trage zum Beispiel dein Team ein oder einen Kanal, in dem Werbung erlaubt ist.',
          ),
        fields: ['exemptRoleIds', 'exemptChannelIds'],
        render: () => (
          <>
            <RolesField name="config.exemptRoleIds" label={t('Ausgenommene Rollen')} />
            <ChannelsField name="config.exemptChannelIds" label={t('Ausgenommene Kanäle')} />
          </>
        ),
      },
      {
        title: () => t('Schutz vor Raids und neuen Konten'),
        text: () =>
          t(
            'Bei einem Raid treten viele Konten auf einmal bei, um zu stören. Yukora kann das erkennen. Sehr neue Discord-Konten lassen sich ebenfalls abweisen.',
          ),
        fields: ['raid', 'accountAge'],
        check: (v) =>
          v.config.raid.enabled && v.config.raid.action === 'alert' && !v.config.raid.alertChannelId
            ? t('Wähle einen Kanal für den Alarm, sonst bekommt ihn niemand mit.')
            : null,
        render: () => <RaidFields />,
      },
    ],
  },
  autoPurge: {
    config: 'autoPurge',
    lockedBy: 'autoPurge.channels',
    about: () =>
      t('Löscht in ausgewählten Kanälen laufend alle Nachrichten, die älter als eine bestimmte Zeit sind.'),
    example: () => t('Im Kanal für Mitspielersuche verschwinden Gesuche nach einem Tag von selbst.'),
    prepare: ({ configs }) => ({
      config: configs.autoPurge.rules.length
        ? configs.autoPurge
        : {
            rules: [
              { channelId: '', enabled: true, maxAgeSeconds: 86_400, authors: 'all', keepPinned: true },
            ],
          },
    }),
    steps: [
      {
        title: () => t('Welcher Kanal soll aufgeräumt werden?'),
        text: () =>
          t(
            'Achtung: Gelöschte Nachrichten lassen sich nicht wiederherstellen. Auch vorhandene ältere Nachrichten werden gelöscht. Nimm deshalb keinen Kanal mit wichtigen Inhalten.',
          ),
        check: (v) => (v.config.rules[0].channelId ? null : channelMissing()),
        render: () => (
          <ChannelField name="config.rules.0.channelId" label={t('Kanal')} kind="messages" required />
        ),
      },
      {
        title: () => t('Was soll wann gelöscht werden?'),
        text: () =>
          t(
            'Möglich sind 1 Minute bis 13 Tage. Weitere Kanäle fügst du später auf der AutoPurge-Seite hinzu.',
          ),
        fields: ['rules'],
        check: (v) =>
          v.config.rules.some((r: { enabled: boolean }) => r.enabled)
            ? null
            : t('Schalte das Aufräumen ein, sonst wird nichts gelöscht.'),
        render: () => (
          <>
            <SwitchRow name="config.rules.0.enabled" label={t('In diesem Kanal aufräumen')} />
            <DurationField
              name="config.rules.0.maxAgeSeconds"
              label={t('Löschen, wenn älter als')}
              fallback={86_400}
            />
            <ChoiceField
              name="config.rules.0.authors"
              legend={t('Welche Nachrichten')}
              choices={[
                { value: 'all', label: t('Alle Nachrichten') },
                { value: 'users', label: t('Nur von Mitgliedern') },
                { value: 'bots', label: t('Nur von Bots') },
              ]}
            />
            <SwitchRow name="config.rules.0.keepPinned" label={t('Angepinnte Nachrichten behalten')} />
          </>
        ),
      },
    ],
  },
  logging: {
    config: 'logging',
    about: () =>
      t(
        'Schreibt in einen Kanal, was auf deinem Server passiert: gelöschte und bearbeitete Nachrichten, Beitritte, geänderte Rollen und vieles mehr.',
      ),
    example: () =>
      t('Jemand löscht eine Beleidigung schnell wieder. Im Log kann dein Team sie trotzdem nachlesen.'),
    needs: () =>
      t(
        'Ein Textkanal, den nur dein Team sehen kann, und für einige Ereignisse das Recht „Audit-Log anzeigen“.',
      ),
    prepare: ({ configs }) => ({
      config: configs.logging.routes.length
        ? configs.logging
        : { ...configs.logging, routes: [{ channelId: '', events: [...LOG_EVENTS] }] },
    }),
    steps: [
      {
        title: () => t('Wohin mit dem Protokoll?'),
        text: () =>
          t(
            'Wähle einen Kanal, den nur dein Team sieht, denn dort erscheinen auch gelöschte Nachrichten. Später kannst du Ereignisse auf mehrere Kanäle verteilen.',
          ),
        check: (v) => (v.config.routes[0].channelId ? null : channelMissing()),
        render: () => <ChannelField name="config.routes.0.channelId" label={t('Log-Kanal')} required />,
      },
      {
        title: () => t('Was soll protokolliert werden?'),
        text: () =>
          t(
            'Am Anfang ist alles eingeschaltet. Wird es dir zu viel, nimm zuerst Voice heraus. Einzelne Ereignisse kannst du auf der Logging-Seite auswählen.',
          ),
        fields: ['routes'],
        check: (v) => (v.config.routes[0].events.length ? null : t('Wähle mindestens eine Gruppe aus.')),
        render: () => <LogEventGroups />,
      },
      {
        title: () => t('Was soll ignoriert werden?'),
        text: () => t('So bleibt das Protokoll übersichtlich. Du kannst alles so lassen, wie es ist.'),
        fields: ['ignoreBots', 'ignoredChannelIds'],
        render: () => (
          <>
            <SwitchRow
              name="config.ignoreBots"
              label={t('Bots ignorieren')}
              description={t('Nachrichten-Ereignisse von Bots nicht protokollieren.')}
            />
            <ChannelsField name="config.ignoredChannelIds" label={t('Ignorierte Kanäle')} kind="any" />
          </>
        ),
      },
    ],
  },
  autoroles: {
    config: 'autoroles',
    about: () => t('Gibt neuen Mitgliedern beim Beitritt automatisch eine oder mehrere Rollen.'),
    example: () => t('Jeder Neue bekommt sofort die Rolle „Mitglied“ und kann damit deine Kanäle sehen.'),
    needs: () => t('Eine Rolle, die unter der Rolle von Yukora steht.'),
    steps: [
      {
        title: () => t('Welche Rollen bekommen neue Mitglieder?'),
        text: () =>
          t(
            'Nimm nur Rollen ohne besondere Rechte, denn jeder Neue erhält sie. Eine Verzögerung kannst du später auf der Autorollen-Seite einstellen.',
          ),
        fields: ['roles'],
        render: () => (
          <>
            <JoinRoles />
            <RoleHint />
          </>
        ),
      },
      {
        title: () => t('Rollen für Bots'),
        text: () => t('Neue Bots können eine eigene Rolle bekommen, zum Beispiel „Bots“. Das ist optional.'),
        fields: ['botRoleIds', 'skipBots'],
        render: () => (
          <>
            <RolesField name="config.botRoleIds" label={t('Rollen für Bots')} assignable />
            <SwitchRow
              name="config.skipBots"
              label={t('Bots überspringen')}
              description={t('Bots erhalten die Rollen für neue Mitglieder nicht.')}
            />
          </>
        ),
      },
      {
        title: () => t('Rollen beim Wiederkommen'),
        text: () =>
          t(
            'Verlässt jemand den Server und kommt zurück, kann Yukora die alten Rollen wiederherstellen. Praktisch auch, damit niemand eine Strafrolle durch kurzes Verlassen loswird.',
          ),
        fields: ['sticky'],
        check: (v) =>
          v.config.roles.length + v.config.botRoleIds.length === 0 && !v.config.sticky.enabled
            ? t(
                'Bisher ist nichts ausgewählt. Wähle mindestens eine Rolle oder schalte das Wiederherstellen ein.',
              )
            : null,
        render: () => <SwitchRow name="config.sticky.enabled" label={t('Alte Rollen wiederherstellen')} />,
      },
    ],
  },
  reactionRoles: {
    about: () =>
      t(
        'Mitglieder suchen sich ihre Rollen selbst aus, indem sie unter einer Nachricht auf einen Button klicken oder ein Emoji antippen.',
      ),
    example: () =>
      t('Unter „Welche Spiele spielst du?“ klickt jemand auf „Minecraft“ und bekommt die passende Rolle.'),
    needs: () => t('Rollen zum Auswählen, die unter der Rolle von Yukora stehen, und ein Textkanal.'),
    prepare: () => ({
      extra: {
        channelId: '',
        message: {
          content: '',
          embed: {
            title: t('Wähle deine Rollen'),
            description: t('Such dir unten aus, welche Rollen du haben möchtest.'),
            color: '#6366f1',
            fields: [],
            timestamp: false,
          },
        },
        type: 'button',
        mode: 'normal',
        options: [{ roleId: '', label: '', emoji: '' }],
      },
    }),
    create: {
      path: '/reaction-roles',
      feature: 'reactionRoles.messages',
      schema: reactionRoleInputSchema,
      publish: true,
      ask: () => ({
        question: t('Möchtest du jetzt eine Nachricht zur Rollenauswahl erstellen?'),
        none: t('Mitglieder können sich erst Rollen aussuchen, wenn du eine Nachricht erstellt hast.'),
      }),
      build: ({ extra: x }, { roles }) => [
        {
          key: 'first',
          body: {
            name: x.message.embed?.title?.trim().slice(0, 64) || t('Rollenauswahl'),
            channelId: x.channelId,
            type: x.type,
            mode: x.mode,
            message: cleanMessage(x.message),
            options: x.options.map((o: { roleId: string; label: string; emoji: string }) => ({
              roleId: o.roleId,
              // Ein Button ohne Text und Emoji wäre leer, deshalb steht dann der Rollenname darauf
              label:
                x.type === 'button'
                  ? o.label.trim() || roles.find((r) => r.id === o.roleId)?.name.slice(0, 80)
                  : undefined,
              emoji: o.emoji.trim() || undefined,
              style: 'secondary',
            })),
          },
        },
      ],
    },
    steps: [
      {
        title: () => t('Die Nachricht'),
        text: () =>
          t('Yukora schickt diese Nachricht in den Kanal. Darunter erscheinen gleich deine Rollen.'),
        when: wants,
        check: (v) =>
          !v.extra.channelId
            ? channelMissing()
            : isMessageEmpty(v.extra.message)
              ? t('Gib einen Text oder einen Titel ein.')
              : null,
        render: () => (
          <>
            <ChannelField name="extra.channelId" label={t('Kanal')} required />
            <MessageField
              name="extra.message"
              variables={['user', 'server', 'channel']}
              channel="extra.channelId"
            />
          </>
        ),
      },
      {
        title: () => t('Die Rollen'),
        text: () =>
          t(
            'Füge jede Rolle hinzu, die man sich aussuchen darf. Nimm keine Rollen mit Rechten für dein Team.',
          ),
        when: wants,
        check: (v) => {
          const o = v.extra.options as { roleId: string; emoji: string }[];
          if (o.some((x) => !x.roleId)) return t('Wähle in jeder Zeile eine Rolle oder entferne die Zeile.');
          if (new Set(o.map((x) => x.roleId)).size !== o.length)
            return t('Jede Rolle darf nur einmal vorkommen');
          if (v.extra.type === 'reaction' && o.some((x) => !x.emoji.trim()))
            return t('Für Reaktionen braucht jede Rolle ein Emoji.');
          return null;
        },
        render: () => (
          <>
            <ChoiceField
              name="extra.type"
              legend={t('Womit wird ausgewählt?')}
              choices={[
                {
                  value: 'button',
                  label: t('Buttons (empfohlen)'),
                  description: t('Gut lesbar, Emojis sind nicht nötig.'),
                },
                {
                  value: 'reaction',
                  label: t('Reaktionen'),
                  description: t('Klassisch: Emoji unter der Nachricht.'),
                },
              ]}
            />
            <RoleButtons />
            <RolesPreview />
            <RoleHint />
          </>
        ),
      },
      {
        title: () => t('Wie viele Rollen darf man wählen?'),
        text: () =>
          t('Für Farben oder Altersgruppen passt eine Rolle, für Spiele oder Interessen beliebig viele.'),
        when: wants,
        render: () => (
          <ChoiceField
            name="extra.mode"
            legend={t('Auswahl')}
            choices={[
              {
                value: 'normal',
                label: t('Beliebig viele'),
                description: t('Ein weiterer Klick entfernt die Rolle wieder.'),
              },
              {
                value: 'unique',
                label: t('Nur eine'),
                description: t('Eine neue Wahl ersetzt die bisherige Rolle.'),
              },
              {
                value: 'verify',
                label: t('Nur hinzufügen'),
                description: t('Zum Beispiel für „Ich akzeptiere die Regeln“. Die Rolle bleibt dauerhaft.'),
              },
            ]}
          />
        ),
      },
    ],
  },
  welcome: {
    config: 'welcome',
    about: () =>
      t('Begrüßt neue Mitglieder mit einer eigenen Nachricht und verabschiedet sie auf Wunsch auch.'),
    example: () => t('„Willkommen @Alex! Du bist Mitglied Nr. 128. Schau zuerst in #regeln vorbei.“'),
    needs: () => t('Ein Textkanal für die Begrüßung.'),
    prepare: ({ configs }) => ({
      config: configs.welcome.messages.length
        ? configs.welcome
        : {
            ...configs.welcome,
            messages: [
              {
                id: shortId(),
                enabled: true,
                channelId: '',
                message: {
                  content: t(
                    'Willkommen {user(mention)} auf **{server(name)}**! Du bist Mitglied Nr. {membercount}.',
                  ),
                },
                card: true,
              },
            ],
          },
    }),
    clean: (c) => ({
      ...c,
      dm: dropEmptyMessage(c.dm),
      farewell: dropEmptyMessage(c.farewell),
      banAnnouncement: dropEmptyMessage(c.banAnnouncement),
      messages: c.messages.filter((m: { enabled: boolean; channelId: string }) => m.enabled || m.channelId),
    }),
    steps: [
      {
        title: () => t('Begrüßung im Kanal'),
        text: () =>
          t(
            'Begriffe in geschweiften Klammern ersetzt Yukora automatisch, {user(mention)} zum Beispiel durch den Namen des neuen Mitglieds. Über dem Textfeld findest du weitere Variablen, Kanäle und Emojis.',
          ),
        fields: ['messages'],
        check: (v) =>
          v.config.messages[0].enabled && !v.config.messages[0].channelId ? channelMissing() : null,
        render: () => <Greeting />,
      },
      {
        title: () => t('Direktnachricht beim Beitritt'),
        text: () =>
          t(
            'Yukora kann neue Mitglieder zusätzlich privat anschreiben, zum Beispiel mit den wichtigsten Regeln.',
          ),
        fields: ['dm'],
        render: () => (
          <OptionalMessage
            base="dm"
            label={t('DM senden')}
            description={t('Klappt nur, wenn das Mitglied Direktnachrichten erlaubt.')}
            fallback={t('Willkommen auf {server(name)}!')}
            variables={['user', 'server', 'position']}
          />
        ),
      },
      {
        title: () => t('Abschied'),
        text: () => t('Zeigt an, wenn jemand den Server verlässt.'),
        fields: ['farewell'],
        check: optionalMessageCheck('farewell'),
        render: () => (
          <OptionalMessage
            base="farewell"
            label={t('Abschiedsnachricht')}
            description={t('Optional. Viele Server lassen das weg oder nutzen einen Teamkanal.')}
            fallback={t('**{user(name)}** hat den Server verlassen.')}
            withChannel
            variables={['user', 'server', 'channel']}
          />
        ),
      },
      {
        title: () => t('Banns ankündigen'),
        text: () => t('Macht öffentlich, wenn jemand gebannt wurde.'),
        fields: ['banAnnouncement'],
        check: (v) =>
          optionalMessageCheck('banAnnouncement')(v) ??
          ([...v.config.messages, v.config.dm, v.config.farewell, v.config.banAnnouncement].some(
            (m) => m.enabled,
          )
            ? null
            : t('Alle Nachrichten sind ausgeschaltet. Schalte mindestens eine ein.')),
        render: () => (
          <OptionalMessage
            base="banAnnouncement"
            label={t('Banns öffentlich ankündigen')}
            description={t('Optional. Für dein Team reicht meist das Modlog.')}
            fallback={t('🔨 **{user(name)}** wurde gebannt.')}
            withChannel
            variables={['user', 'server', 'channel', 'reason']}
          />
        ),
      },
    ],
  },
  suggestions: {
    config: 'suggestions',
    about: () => t('Mitglieder reichen mit /suggest Ideen ein, und alle stimmen per Button darüber ab.'),
    example: () =>
      t('Jemand schlägt einen Filmabend vor. 14 stimmen dafür, dein Team nimmt den Vorschlag an.'),
    needs: () => t('Ein Textkanal für die Vorschläge.'),
    steps: [
      {
        title: () => t('Wo erscheinen Vorschläge?'),
        text: () => t('Am besten ein eigener Kanal, in dem Mitglieder nicht selbst schreiben können.'),
        fields: ['channelId'],
        check: (v) => (v.config.channelId ? null : channelMissing()),
        render: () => <ChannelField name="config.channelId" label={t('Vorschlagskanal')} />,
      },
      {
        title: () => t('Wer entscheidet?'),
        text: () =>
          t('Wer „Server verwalten“ darf, kann immer entscheiden. Hier kannst du weitere Rollen dazunehmen.'),
        fields: ['reviewerRoleIds', 'decisionLogChannelId'],
        render: () => (
          <>
            <RolesField
              name="config.reviewerRoleIds"
              label={t('Prüferrollen')}
              description={t('Dürfen mit /suggestion entscheiden')}
            />
            <ChannelField
              name="config.decisionLogChannelId"
              label={t('Entscheidungs-Log')}
              description={t('Optional: Kanal, in dem jede Entscheidung festgehalten wird.')}
            />
          </>
        ),
      },
      {
        title: () => t('Feinheiten'),
        text: () => t('Die Voreinstellungen passen für die meisten Server.'),
        fields: ['dmOnDecision', 'createThread', 'allowAnonymous'],
        render: () => (
          <>
            <SwitchRow
              name="config.dmOnDecision"
              label={t('Autor bei Entscheidung per DM benachrichtigen')}
            />
            <SwitchRow
              name="config.createThread"
              label={t('Diskussions-Thread erstellen')}
              description={t('Jeder Vorschlag bekommt einen eigenen Thread zum Diskutieren.')}
            />
            <SwitchRow name="config.allowAnonymous" label={t('Anonyme Vorschläge erlauben')} />
          </>
        ),
      },
    ],
  },
  starboard: {
    config: 'starboard',
    about: () =>
      t(
        'Sammelt die beliebtesten Nachrichten deines Servers. Bekommt eine Nachricht genug Sterne, erscheint sie in einem eigenen Kanal.',
      ),
    example: () => t('Ein lustiger Spruch bekommt drei ⭐ und landet in der Ruhmeshalle.'),
    needs: () => t('Ein Textkanal für die besten Nachrichten.'),
    steps: [
      {
        title: () => t('Wo landen die besten Nachrichten?'),
        text: () => t('Nimm einen eigenen Kanal, in dem nur Yukora schreibt.'),
        fields: ['channelId'],
        check: (v) => (v.config.channelId ? null : channelMissing()),
        render: () => <ChannelField name="config.channelId" label={t('Starboard-Kanal')} />,
      },
      {
        title: () => t('Ab wann ist eine Nachricht beliebt?'),
        text: () => t('Für kleine Server passen 3 Reaktionen, für große eher 5 bis 10.'),
        fields: ['emoji', 'threshold'],
        render: () => (
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField name="config.threshold" label={t('Nötige Reaktionen')} min={1} max={100} />
            <EmojiField name="config.emoji" label={t('Emoji')} />
          </div>
        ),
      },
      {
        title: () => t('Feinheiten'),
        text: () => t('Die Voreinstellungen passen für die meisten Server.'),
        fields: ['allowSelfStar', 'removeBelowThreshold', 'allowNsfw'],
        render: () => (
          <>
            <SwitchRow name="config.allowSelfStar" label={t('Eigene Nachrichten zählen (Self-Star)')} />
            <SwitchRow name="config.removeBelowThreshold" label={t('Unter Schwelle wieder entfernen')} />
            <SwitchRow name="config.allowNsfw" label={t('NSFW-Kanäle zulassen')} />
          </>
        ),
      },
    ],
  },
  sticky: {
    about: () =>
      t('Hält eine wichtige Nachricht immer ganz unten im Kanal, auch wenn darüber weitergeschrieben wird.'),
    example: () =>
      t('Unter dem Bilderkanal steht immer: „Bitte nur Bilder posten, reden könnt ihr in #allgemein.“'),
    prepare: () => ({ extra: { channelId: '', message: { content: '' }, every: 3 } }),
    create: {
      path: '/sticky',
      feature: 'sticky.count',
      schema: stickyInputSchema,
      ask: () => ({
        question: t('Möchtest du jetzt eine Sticky Message anlegen?'),
        none: t('Es passiert erst etwas, wenn du eine Sticky Message anlegst.'),
      }),
      build: ({ extra: x }) => [
        {
          key: 'first',
          body: {
            channelId: x.channelId,
            message: cleanMessage(x.message),
            enabled: true,
            repostAfterMessages: x.every,
          },
        },
      ],
    },
    steps: [
      {
        title: () => t('In welchem Kanal?'),
        text: () =>
          t(
            'Yukora löscht die alte Nachricht und schickt sie unten neu. Bei einem höheren Wert passiert das seltener, das ist in belebten Kanälen angenehmer.',
          ),
        when: wants,
        check: (v) => (v.extra.channelId ? null : channelMissing()),
        render: () => (
          <>
            <ChannelField name="extra.channelId" label={t('Kanal')} required />
            <NumberField
              name="extra.every"
              label={t('Neu senden nach so vielen Nachrichten')}
              min={1}
              max={50}
            />
          </>
        ),
      },
      {
        title: () => t('Was soll dort stehen?'),
        text: () => t('Halte dich kurz, die Nachricht ist immer im Blick.'),
        when: wants,
        render: () => <MessageField name="extra.message" variables={['server']} channel="extra.channelId" />,
      },
    ],
  },
  levels: {
    config: 'levels',
    about: () =>
      t(
        'Mitglieder sammeln beim Schreiben Erfahrungspunkte (XP) und steigen im Level auf. Mit /rank sehen sie ihren Stand, mit /leaderboard die Bestenliste.',
      ),
    example: () => t('Wer Level 10 erreicht, bekommt automatisch die Rolle „Stammgast“.'),
    prepare: ({ configs: { levels: l } }) => ({
      extra: { original: { xpMin: l.xpMin, xpMax: l.xpMax, cooldownSeconds: l.cooldownSeconds } },
    }),
    steps: [
      {
        title: () => t('Tempo'),
        text: () => t('Zwischen zwei Belohnungen liegt eine Pause, damit sich Spammen nicht lohnt.'),
        fields: ['xpMin', 'xpMax', 'cooldownSeconds'],
        render: () => <LevelSpeed />,
      },
      {
        title: () => t('Glückwunsch zum Aufstieg'),
        text: () => t('Den Text kannst du frei ändern. {level} wird durch das neue Level ersetzt.'),
        fields: ['announce'],
        check: (v) =>
          v.config.announce.mode === 'channel' && !v.config.announce.channelId
            ? t('Wähle den Kanal für die Glückwünsche.')
            : null,
        render: () => <LevelAnnounce />,
      },
      {
        title: () => t('Rollen als Belohnung'),
        text: () =>
          t('Vergib ab einem bestimmten Level automatisch eine Rolle. Das motiviert zum Mitmachen.'),
        fields: ['roleRewards', 'stackRewards'],
        check: (v) =>
          v.config.roleRewards.some((r: { roleId: string }) => !r.roleId)
            ? t('Wähle in jeder Zeile eine Rolle oder entferne die Zeile.')
            : null,
        render: () => (
          <>
            <LevelRewards />
            <RoleHint />
          </>
        ),
      },
      {
        title: () => t('Wo gibt es keine XP?'),
        text: () => t('Schließe zum Beispiel Kanäle für Bot-Befehle oder Spam aus.'),
        fields: ['ignoredChannelIds', 'ignoredRoleIds'],
        render: () => (
          <>
            <ChannelsField name="config.ignoredChannelIds" label={t('Ignorierte Kanäle')} />
            <RolesField name="config.ignoredRoleIds" label={t('Ignorierte Rollen')} />
          </>
        ),
      },
    ],
  },
  tickets: {
    config: 'tickets',
    about: () =>
      t(
        'Mitglieder öffnen per Knopf einen privaten Kanal, den nur sie und dein Team sehen. So gehen Fragen und Beschwerden nicht im Chat unter.',
      ),
    example: () =>
      t(
        'Kim klickt auf „Allgemeine Frage“, beschreibt kurz das Problem und schreibt danach in Ruhe mit deinem Team.',
      ),
    needs: () =>
      t(
        'Ein Textkanal für die Nachricht mit den Knöpfen und eine Rolle für dein Team, zum Beispiel „Support“.',
      ),
    prepare: ({ configs }) => {
      const cfg = configs.tickets;
      const defaults = defaultModuleConfig('tickets');
      return {
        config: {
          ...cfg,
          // Unveränderte Vorlagen in der Sprache des Dashboards anbieten
          panelMessage: sameJson(cfg.panelMessage, defaults.panelMessage)
            ? {
                content: '',
                embed: {
                  title: t('Brauchst du Hilfe?'),
                  description: t('Öffne ein Ticket. Nur du und das Team können es lesen.'),
                  color: '#6366f1',
                  fields: [],
                  timestamp: false,
                },
              }
            : cfg.panelMessage,
          openMessage: sameJson(cfg.openMessage, defaults.openMessage)
            ? {
                content: t(
                  'Hallo {user(mention)}, beschreibe dein Anliegen. Das Team meldet sich so bald wie möglich.',
                ),
              }
            : cfg.openMessage,
          categories: cfg.categories.length
            ? cfg.categories
            : [{ ...newTicketCategory(t('Allgemeine Frage')), emoji: '💬', question: t('Worum geht es?') }],
        },
      };
    },
    steps: [
      {
        title: () => t('Welche Tickets gibt es?'),
        text: () =>
          t(
            'Für den Anfang reicht eine Art. Mit mehreren sieht dein Team sofort, worum es geht, zum Beispiel „Frage“ und „Beschwerde“.',
          ),
        fields: ['categories'],
        check: (v) =>
          v.config.categories.every((c: { name: string }) => c.name.trim())
            ? null
            : t('Jede Ticket-Art braucht einen Namen'),
        render: () => <TicketKinds />,
      },
      {
        title: () => t('Wo öffnet man ein Ticket?'),
        text: () =>
          t('Yukora sendet diese Nachricht nach dem Speichern in den Kanal. Darunter stehen die Knöpfe.'),
        fields: ['panelChannelId', 'panelMessage'],
        check: (v) => (v.config.panelChannelId ? null : channelMissing()),
        render: () => (
          <>
            <ChannelField name="config.panelChannelId" label={t('Ticket-Kanal')} />
            <MessageField
              name="config.panelMessage"
              variables={['server', 'channel']}
              channel="config.panelChannelId"
            />
            <TicketPreview />
          </>
        ),
      },
      {
        title: () => t('Wer hilft?'),
        text: () =>
          t(
            'Mitglieder mit diesen Rollen sehen alle Tickets und können antworten. Ohne Rolle sehen sie nur Administratoren.',
          ),
        fields: ['supportRoleIds', 'openMessage'],
        render: () => (
          <>
            <RolesField name="config.supportRoleIds" label={t('Teamrollen')} />
            <SwitchRow
              name="config.pingSupport"
              label={t('Teamrollen beim Öffnen erwähnen')}
              description={t(
                'Das Team bekommt bei jedem neuen Ticket eine Benachrichtigung. Dafür muss die Rolle in Discord erwähnbar sein (Servereinstellungen → Rollen).',
              )}
            />
            <p className="text-sm font-medium">{t('Erste Nachricht im Ticket')}</p>
            <MessageField name="config.openMessage" variables={['user', 'server', 'channel']} />
          </>
        ),
      },
      {
        title: () => t('Und danach?'),
        text: () =>
          t(
            'Beim Schließen wird der Ticketkanal gelöscht. Mit einem Protokollkanal, den nur dein Team sieht, bleibt das Gespräch erhalten.',
          ),
        fields: ['logChannelId', 'autoCloseHours'],
        render: () => (
          <>
            <ChannelField
              name="config.logChannelId"
              label={t('Protokollkanal')}
              description={t('Optional, aber empfohlen.')}
            />
            <SwitchRow
              name="config.allowUserClose"
              label={t('Mitglieder dürfen ihr eigenes Ticket schließen')}
            />
            <SwitchRow
              name="config.dmTranscript"
              label={t('Mitglied per DM informieren')}
              description={t('Schickt beim Schließen den Grund und das Protokoll.')}
            />
            <NumberField
              name="config.autoCloseHours"
              label={t('Automatisch schließen nach (Stunden)')}
              description={t('Gezählt ab der letzten Nachricht. 0 = nie')}
              min={0}
              max={720}
            />
          </>
        ),
      },
    ],
  },
  tempChannels: {
    config: 'tempChannels',
    about: () =>
      t(
        'Mitglieder bekommen eigene Sprachkanäle, wenn sie sie brauchen. Ist der Kanal leer, verschwindet er wieder. Den Kanal steuern sie selbst über Buttons oder /voice.',
      ),
    example: () =>
      t(
        'Alex betritt „➕ Kanal erstellen“, landet sofort in „Alex’ Kanal“ und stellt ein Limit von 4 Personen ein.',
      ),
    needs: () => t('Ein Sprachkanal als Lobby, zum Beispiel mit dem Namen „➕ Kanal erstellen“.'),
    prepare: ({ configs }) => ({
      config: configs.tempChannels.generators.length
        ? configs.tempChannels
        : {
            ...configs.tempChannels,
            generators: [
              {
                id: shortId(),
                lobbyChannelId: '',
                categoryId: null,
                nameTemplate: t("{user(name)}'s Kanal"),
                userLimit: 0,
                bitrate: null,
                privacy: 'open',
                sendInterface: true,
                createTextChannel: false,
                ownerCanManage: false,
              },
            ],
          },
    }),
    steps: [
      {
        title: () => t('Die Lobby'),
        text: () =>
          t('Wer diesen Sprachkanal betritt, bekommt einen eigenen Kanal und wird dorthin verschoben.'),
        check: (v) =>
          v.config.generators[0].lobbyChannelId ? null : t('Wähle einen Sprachkanal, der als Lobby dient.'),
        render: () => (
          <>
            <ChannelField
              name="config.generators.0.lobbyChannelId"
              label={t('Lobby-Sprachkanal')}
              kind="voice"
              required
            />
            <ChannelField
              name="config.generators.0.categoryId"
              label={t('Kategorie für neue Kanäle')}
              description={t('Leer = Kategorie der Lobby')}
              kind="category"
            />
          </>
        ),
      },
      {
        title: () => t('Die neuen Kanäle'),
        text: () => t('So startet jeder Kanal. Der Besitzer kann alles später selbst ändern.'),
        fields: ['generators'],
        render: () => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                name="config.generators.0.nameTemplate"
                label={t('Kanalname')}
                description={t('{user(name)} wird durch den Namen des Mitglieds ersetzt.')}
                max={90}
              />
              <NumberField
                name="config.generators.0.userLimit"
                label={t('Benutzerlimit')}
                description={t('0 = unbegrenzt')}
                min={0}
                max={99}
              />
            </div>
            <ChoiceField
              name="config.generators.0.privacy"
              legend={t('Standard-Privatsphäre')}
              choices={TEMP_VOICE_PRIVACY.map((p) => ({ value: p, ...PRIVACY[p]() }))}
            />
          </>
        ),
      },
      {
        title: () => t('Komfort'),
        text: () => t('Die Voreinstellungen passen für die meisten Server.'),
        fields: ['generators', 'rememberSettings', 'allowWaitingRoom', 'transferOnOwnerLeave'],
        render: () => (
          <>
            <SwitchRow
              name="config.generators.0.sendInterface"
              label={t('Steuerungs-Interface im Kanal-Chat')}
              description={t('Buttons zum Verwalten direkt im Chat des Sprachkanals')}
            />
            <SwitchRow
              name="config.rememberSettings"
              label={t('Einstellungen merken')}
              description={t('Name, Limit und Privatsphäre gelten beim nächsten Mal wieder.')}
            />
            <SwitchRow
              name="config.allowWaitingRoom"
              label={t('Warteräume erlauben')}
              description={t('Wer den Warteraum betritt, bittet um Einlass.')}
            />
            <SwitchRow
              name="config.transferOnOwnerLeave"
              label={t('Besitz automatisch übertragen')}
              description={t('Geht der Besitzer, übernimmt das nächste Mitglied.')}
            />
          </>
        ),
      },
    ],
  },
  camOnly: {
    config: 'camOnly',
    about: () =>
      t(
        'Sorgt in ausgewählten Sprachkanälen dafür, dass alle ihre Kamera anhaben. Wer sie zu lange aus lässt, wird getrennt.',
      ),
    example: () => t('In der Lerngruppe sind alle mit Kamera dabei, niemand hört heimlich mit.'),
    needs: () => t('Ein Sprachkanal, in dem Mitglieder das Recht „Video“ haben.'),
    steps: [
      {
        title: () => t('In welchen Kanälen gilt Kamerapflicht?'),
        text: () => t('Weise am besten schon im Kanalnamen darauf hin, zum Beispiel „📷 Nur mit Kamera“.'),
        fields: ['channelIds'],
        check: (v) => (v.config.channelIds.length ? null : channelMissing()),
        render: () => (
          <ChannelsField name="config.channelIds" label={t('CamOnly-Sprachkanäle')} kind="camera" />
        ),
      },
      {
        title: () => t('Wie lange darf die Kamera aus sein?'),
        text: () => t('Möglich sind 30 Sekunden bis 1 Stunde. 5 Minuten sind ein guter Anfang.'),
        fields: ['graceSeconds', 'warn', 'dmOnDisconnect'],
        render: () => (
          <>
            <DurationField name="config.graceSeconds" label={t('Trennen nach')} fallback={300} />
            <SwitchRow
              name="config.warn"
              label={t('Vorher erinnern')}
              description={t('Kurze Erinnerung im Chat des Sprachkanals')}
            />
            <SwitchRow
              name="config.dmOnDisconnect"
              label={t('Direktnachricht nach dem Trennen')}
              description={t('Erklärt, warum die Verbindung getrennt wurde')}
            />
          </>
        ),
      },
      {
        title: () => t('Ausnahmen'),
        text: () => t('Diese Rollen werden nie getrennt. Bots sind immer ausgenommen.'),
        fields: ['exemptRoleIds'],
        render: () => <RolesField name="config.exemptRoleIds" label={t('Ausgenommene Rollen')} />,
      },
    ],
  },
  birthdays: {
    config: 'birthdays',
    about: () =>
      t('Mitglieder tragen mit /birthday set ihren Geburtstag ein, und Yukora gratuliert am richtigen Tag.'),
    example: () => t('Um 9 Uhr schreibt Yukora: „🎂 Alles Gute zum Geburtstag, @Alex!“'),
    needs: () => t('Ein Textkanal für die Glückwünsche.'),
    steps: [
      {
        title: () => t('Wo soll gratuliert werden?'),
        text: () =>
          t(
            'Im selben Kanal kann auch eine Liste aller Geburtstage stehen. Sie bleibt immer ganz unten und aktualisiert sich von selbst.',
          ),
        fields: ['channelId', 'listEnabled'],
        check: (v) =>
          v.config.listEnabled && !v.config.channelId
            ? t('Wähle einen Kanal für die Geburtstagsliste')
            : null,
        render: () => (
          <>
            <ChannelField name="config.channelId" label={t('Kanal')} />
            <SwitchRow
              name="config.listEnabled"
              label={t('Aktuelle Liste im Kanal anzeigen')}
              description={t('Mit Knöpfen zum Durchblättern')}
            />
          </>
        ),
      },
      {
        title: () => t('Der Glückwunsch'),
        text: () => t('{age} zeigt das neue Alter, wenn das Mitglied sein Geburtsjahr angegeben hat.'),
        fields: ['announceHour', 'pingMember', 'message'],
        render: () => (
          <>
            <BirthdayHour />
            <SwitchRow
              name="config.pingMember"
              label={t('Mitglied erwähnen')}
              description={t('Pingt das Geburtstagskind in der Nachricht')}
            />
            <MessageField
              name="config.message"
              variables={['user', 'server', 'age']}
              channel="config.channelId"
            />
          </>
        ),
      },
      {
        title: () => t('Geburtstagsrolle und Angaben'),
        text: () =>
          t('Eine besondere Rolle hebt das Geburtstagskind einen Tag lang hervor. Das ist optional.'),
        fields: ['roleId', 'allowYear', 'useMemberTimezone'],
        check: (v) =>
          !v.config.channelId && !v.config.roleId
            ? t('Wähle einen Kanal oder eine Geburtstagsrolle, sonst passiert am Geburtstag nichts.')
            : null,
        render: () => (
          <>
            <RoleField
              name="config.roleId"
              label={t('Geburtstagsrolle')}
              description={t('Wird für 24 Stunden vergeben')}
            />
            <SwitchRow
              name="config.allowYear"
              label={t('Geburtsjahr erlauben')}
              description={t('Für die Altersanzeige; andere Mitglieder sehen das Jahr nicht')}
            />
            <SwitchRow
              name="config.useMemberTimezone"
              label={t('Persönliche Zeitzone')}
              description={t('Mitglieder können bei /birthday set ihre Zeitzone angeben')}
            />
            <RoleHint />
          </>
        ),
      },
    ],
  },
  giveaways: {
    config: 'giveaways',
    about: () =>
      t(
        'Verlose etwas auf deinem Server: Mitglieder nehmen per Knopf teil, Yukora lost fair und zufällig aus.',
      ),
    example: () => t('Du verlost ein Spiel. Nach drei Tagen zieht Yukora von selbst zwei Gewinner.'),
    steps: [
      {
        title: () => t('Wer darf Gewinnspiele starten?'),
        text: () =>
          t(
            'Wer den Server verwalten darf, kann es immer. Danach startest du dein erstes Gewinnspiel in Discord mit /giveaway start oder auf der Gewinnspiel-Seite.',
          ),
        fields: ['managerRoleIds'],
        render: () => (
          <>
            <RolesField name="config.managerRoleIds" label={t('Weitere Rollen (optional)')} />
            <SwitchRow
              name="config.dmWinners"
              label={t('Gewinner per DM benachrichtigen')}
              description={t('Zusätzlich zur Erwähnung im Kanal.')}
            />
          </>
        ),
      },
    ],
  },
  counting: {
    config: 'counting',
    about: () =>
      t('Ein Kanal, in dem alle gemeinsam hochzählen. Yukora prüft jede Zahl und merkt sich den Rekord.'),
    example: () => t('Alex schreibt 41, Kim schreibt 42. Schreibt jemand 44, geht es wieder bei 1 los.'),
    needs: () => t('Ein eigener Textkanal, zum Beispiel „zählen“.'),
    steps: [
      {
        title: () => t('Wo wird gezählt?'),
        text: () => t('Nimm einen eigenen Kanal, denn normale Gespräche stören das Zählen.'),
        fields: ['channelId'],
        check: (v) => (v.config.channelId ? null : channelMissing()),
        render: () => <ChannelField name="config.channelId" label={t('Kanal zum Zählen')} />,
      },
      {
        title: () => t('Welche Regeln gelten?'),
        text: () => t('Die Vorgaben passen für die meisten Server.'),
        render: () => (
          <>
            <SwitchRow
              name="config.resetOnMistake"
              label={t('Bei einem Fehler von vorn')}
              description={t('Nach einer falschen Zahl geht es wieder bei 1 los.')}
            />
            <SwitchRow
              name="config.allowSameUser"
              label={t('Mehrmals hintereinander erlauben')}
              description={t('Sonst muss nach jeder Zahl erst jemand anderes weiterzählen.')}
            />
            <SwitchRow
              name="config.numbersOnly"
              label={t('Nur Zahlen erlauben')}
              description={t('Löscht alle anderen Nachrichten in diesem Kanal.')}
            />
          </>
        ),
      },
    ],
  },
  quiz: {
    config: 'quiz',
    about: () => t('Fragerunden mit Antwortknöpfen, Punkten und Bestenliste. 60 Fragen sind schon dabei.'),
    example: () => t('Du schreibst /quiz start und alle im Kanal raten mit, bis die Zeit um ist.'),
    steps: [
      {
        title: () => t('Wie läuft das Quiz?'),
        text: () => t('Eigene Fragen fügst du später auf der Quiz-Seite hinzu.'),
        fields: ['answerSeconds', 'channelIds'],
        check: (v) =>
          v.config.useBuiltin || v.config.questions.length
            ? null
            : t('Ohne mitgelieferte Fragen brauchst du mindestens eine eigene.'),
        render: () => (
          <>
            <NumberField
              name="config.answerSeconds"
              label={t('Zeit zum Antworten (Sekunden)')}
              min={10}
              max={60}
            />
            <ChannelsField
              name="config.channelIds"
              label={t('Erlaubte Kanäle')}
              description={t('Leer = überall.')}
              kind="messages"
            />
            <SwitchRow name="config.useBuiltin" label={t('Mitgelieferte Fragen verwenden')} />
          </>
        ),
      },
    ],
  },
  lfg: {
    config: 'lfg',
    about: () =>
      t(
        'Mitglieder suchen mit /lfg Mitspieler. Andere treten per Knopf bei, und Yukora legt gleich einen passenden Sprachkanal an.',
      ),
    example: () =>
      t('Kim schreibt /lfg für Minecraft mit 4 Plätzen. Ist die Gruppe voll, ruft Yukora alle zusammen.'),
    needs: () => t('Für die Sprachkanäle braucht Yukora das Recht „Kanäle verwalten“.'),
    steps: [
      {
        title: () => t('Wo erscheinen die Suchen?'),
        text: () =>
          t(
            'Ein eigener Kanal hält die Suchen zusammen. Ohne Auswahl erscheinen sie dort, wo jemand /lfg benutzt.',
          ),
        fields: ['channelId', 'pingRoleId'],
        render: () => (
          <>
            <ChannelField name="config.channelId" label={t('Kanal für Suchen')} />
            <RoleField
              name="config.pingRoleId"
              label={t('Rolle erwähnen')}
              description={t('Höchstens einmal in 10 Minuten, damit es nicht nervt.')}
              any
            />
          </>
        ),
      },
      {
        title: () => t('Welche Spiele spielt ihr?'),
        text: () => t('Yukora schlägt sie beim Tippen vor. Du kannst diesen Schritt auch überspringen.'),
        fields: ['games'],
        render: () => (
          <SetupLines
            name="config.games"
            label={t('Spiele als Vorschläge')}
            description={t('Ein Spiel pro Zeile. Andere Spiele bleiben trotzdem möglich.')}
            maxLength={60}
          />
        ),
      },
      {
        title: () => t('Soll es einen Sprachkanal geben?'),
        text: () => t('Er verschwindet, sobald die Suche beendet und der Kanal leer ist.'),
        fields: ['voiceCategoryId'],
        render: () => (
          <>
            <SwitchRow name="config.createVoice" label={t('Zu jeder Suche einen Sprachkanal anlegen')} />
            <SwitchRow
              name="config.playersOnly"
              label={t('Nur für die Gruppe')}
              description={t('Andere sehen den Kanal, können aber nicht beitreten.')}
            />
            <ChannelField
              name="config.voiceCategoryId"
              label={t('Kategorie der Sprachkanäle')}
              description={t('Leer = dieselbe Kategorie wie die Suche.')}
              kind="category"
            />
          </>
        ),
      },
    ],
  },
  qotd: {
    config: 'qotd',
    about: () =>
      t('Yukora stellt jeden Tag eine Frage und bringt so Gespräche in Gang. 100 Fragen sind schon dabei.'),
    example: () => t('Um 12 Uhr fragt Yukora: „Welchen Film kannst du immer wieder schauen?“'),
    needs: () => t('Ein Textkanal, in dem alle schreiben dürfen.'),
    steps: [
      {
        title: () => t('Wann und wo kommt die Frage?'),
        text: () => t('Die Uhrzeit gilt in der Zeitzone deines Servers.'),
        fields: ['channelId', 'time'],
        check: (v) => (v.config.channelId ? null : channelMissing()),
        render: () => (
          <>
            <ChannelField name="config.channelId" label={t('Kanal')} />
            <TextField name="config.time" type="time" label={t('Uhrzeit')} />
            <SwitchRow
              name="config.createThread"
              label={t('Thread zu jeder Frage öffnen')}
              description={t('Die Antworten sammeln sich dort, und der Kanal bleibt übersichtlich.')}
            />
          </>
        ),
      },
      {
        title: () => t('Welche Fragen?'),
        text: () => t('Bis alle Fragen dran waren, wiederholt sich keine.'),
        fields: ['questions'],
        check: (v) =>
          v.config.useBuiltin || v.config.questions.length
            ? null
            : t('Ohne mitgelieferte Fragen brauchst du mindestens eine eigene.'),
        render: () => (
          <>
            <SwitchRow name="config.useBuiltin" label={t('Mitgelieferte Fragen verwenden')} />
            <SetupLines
              name="config.questions"
              label={t('Eigene Fragen')}
              description={t('Eine Frage pro Zeile.')}
              maxLength={300}
            />
          </>
        ),
      },
    ],
  },
  statChannels: {
    config: 'statChannels',
    about: () => t('Zeigt Zahlen wie deine Mitgliederzahl als Kanalname ganz oben in der Kanalliste.'),
    example: () =>
      t('Alle sehen auf einen Blick „Mitglieder: 1.234“, und die Zahl erneuert sich von selbst.'),
    needs: () => t('Yukora braucht das Recht „Kanäle verwalten“. Die Kanäle legt es selbst an.'),
    prepare: ({ configs }) => ({
      config: configs.statChannels.counters.length
        ? configs.statChannels
        : { ...configs.statChannels, counters: [newStatCounter()] },
    }),
    steps: [
      {
        title: () => t('Was soll gezählt werden?'),
        text: () => t('{count} wird durch die Zahl ersetzt. Aktualisiert wird etwa alle 10 Minuten.'),
        fields: ['counters'],
        check: (v) => {
          const list = v.config.counters as { type: string; roleId: string | null; name: string }[];
          if (list.length === 0) return t('Füge mindestens einen Zähler hinzu.');
          if (list.some((c) => !c.name.includes('{count}'))) return t('Der Name muss {count} enthalten');
          return list.some((c) => c.type === 'role' && !c.roleId) ? t('Wähle eine Rolle zum Zählen') : null;
        },
        render: () => <SetupStatCounters />,
      },
      {
        title: () => t('Wo sollen die Kanäle stehen?'),
        text: () => t('Ohne Kategorie erscheinen sie ganz oben. Du kannst sie in Discord frei verschieben.'),
        fields: ['parentId'],
        render: () => (
          <ChannelField name="config.parentId" label={t('Discord-Kategorie (optional)')} kind="category" />
        ),
      },
    ],
  },
  backups: {
    config: 'backups',
    about: () =>
      t(
        'Sichert Rollen, Kanäle, ihre Rechte und die Einstellungen von Yukora. Nachrichten sind nicht enthalten.',
      ),
    example: () =>
      t('Jemand löscht versehentlich eine ganze Kategorie. Mit dem Backup legt Yukora die Kanäle neu an.'),
    steps: [
      {
        title: () => t('Automatisch sichern?'),
        text: () => t('Von Hand erstellst du Backups jederzeit auf der Seite „Server-Backup“.'),
        fields: ['interval'],
        render: () => <BackupInterval />,
      },
    ],
  },
  customCommands: {
    about: () =>
      t('Erstelle eigene Befehle mit festen Antworten. Praktisch für alles, was ständig gefragt wird.'),
    example: () => t('Jemand schreibt !regeln, und Yukora antwortet mit euren Serverregeln.'),
    prepare: () => ({ extra: { name: '', response: '' } }),
    create: {
      path: '/custom-commands',
      feature: 'customCommands.count',
      schema: customCommandInputSchema,
      ask: () => ({
        question: t('Möchtest du jetzt einen eigenen Befehl anlegen?'),
        none: t('Eigene Befehle kannst du jederzeit später anlegen.'),
      }),
      build: ({ extra: x }) => [{ key: 'first', body: { name: x.name.trim(), responses: [x.response] } }],
    },
    steps: [
      {
        title: () => t('Wie heißt der Befehl?'),
        text: () =>
          t(
            'Mitglieder schreiben davor das Präfix aus den Einstellungen, zum Beispiel !regeln. Gib den Namen hier ohne Präfix ein.',
          ),
        when: wants,
        check: (v) =>
          /^[\p{Ll}\p{Lo}\p{N}_-]{1,32}$/u.test(v.extra.name.trim())
            ? null
            : t('Erlaubt sind 1 bis 32 Zeichen: Kleinbuchstaben, Zahlen, - und _'),
        render: () => <TextField name="extra.name" label={t('Name')} max={32} placeholder={t('regeln')} />,
      },
      {
        title: () => t('Was antwortet Yukora?'),
        text: () =>
          t(
            'Du kannst Text formatieren, Kanäle verlinken und Emojis einfügen. Auf der Seite Custom Commands geht noch mehr, zum Beispiel zufällige Antworten.',
          ),
        when: wants,
        check: (v) => (v.extra.response.trim() ? null : t('Gib eine Antwort ein.')),
        render: () => <TemplateField name="extra.response" label={t('Antwort')} />,
      },
    ],
  },
  triggers: {
    about: () =>
      t(
        'Yukora reagiert von selbst, wenn ein bestimmtes Wort fällt. Anders als bei Befehlen braucht es kein Präfix.',
      ),
    example: () => t('Schreibt jemand „server ip“, antwortet Yukora mit der Adresse eures Spielservers.'),
    prepare: () => ({
      extra: { pattern: '', matchType: 'keyword', reaction: 'reply', response: '', emoji: '👍' },
    }),
    create: {
      path: '/triggers',
      feature: 'triggers.count',
      schema: triggerInputSchema,
      ask: () => ({
        question: t('Möchtest du jetzt einen Trigger anlegen?'),
        none: t('Es passiert erst etwas, wenn du einen Trigger anlegst.'),
      }),
      build: ({ extra: x }) => [
        {
          key: 'first',
          body: {
            name: x.pattern.trim().slice(0, 64),
            event: 'message',
            matchType: x.matchType,
            pattern: x.pattern.trim(),
            actions: [
              x.reaction === 'react'
                ? { type: 'react', emoji: x.emoji.trim() }
                : { type: 'reply', template: x.response },
            ],
            // Schützt vor Spam, wenn das Wort oft hintereinander fällt
            cooldownSeconds: 10,
          },
        },
      ],
    },
    steps: [
      {
        title: () => t('Worauf soll Yukora achten?'),
        text: () => t('Wähle ein Wort, das nicht ständig fällt, sonst wird es schnell zu viel.'),
        when: wants,
        check: (v) => (v.extra.pattern.trim() ? null : t('Gib ein Wort oder einen Satz ein.')),
        render: () => (
          <>
            <TextField name="extra.pattern" label={t('Wort oder Satz')} max={300} />
            <ChoiceField
              name="extra.matchType"
              legend={t('Wann reagieren?')}
              choices={[
                { value: 'keyword', label: t('Wenn es irgendwo in der Nachricht vorkommt') },
                { value: 'startsWith', label: t('Wenn die Nachricht damit beginnt') },
                { value: 'exact', label: t('Nur wenn die Nachricht genau so lautet') },
              ]}
            />
          </>
        ),
      },
      {
        title: () => t('Die Reaktion'),
        text: () =>
          t(
            'Zwischen zwei Reaktionen liegen mindestens 10 Sekunden. Auf der Trigger-Seite kannst du das ändern.',
          ),
        when: wants,
        check: (v) =>
          (v.extra.reaction === 'react' ? v.extra.emoji : v.extra.response).trim()
            ? null
            : t('Gib eine Antwort oder ein Emoji ein.'),
        render: () => <TriggerReaction />,
      },
    ],
  },
  reminders: {
    about: () =>
      t(
        'Mitglieder lassen sich mit /remind an etwas erinnern. Einzustellen gibt es hier nichts, es funktioniert sofort.',
      ),
    example: () => t('„Erinnere mich in 2 Stunden daran, die Pizza zu bestellen.“'),
    steps: [],
  },
  scheduled: {
    about: () => t('Yukora schickt Nachrichten automatisch zu festen Zeiten, einmalig oder regelmäßig.'),
    example: () => t('Jeden Freitag um 18 Uhr erinnert Yukora an den gemeinsamen Spieleabend.'),
    needs: () => t('Ein Textkanal für die Ankündigung.'),
    prepare: () => ({
      extra: {
        name: t('Ankündigung'),
        channelId: '',
        message: { content: '' },
        rhythm: 'weekly',
        weekday: '5',
        time: '18:00',
      },
    }),
    create: {
      path: '/scheduled',
      feature: 'scheduled.count',
      schema: scheduledMessageInputSchema,
      ask: () => ({
        question: t('Möchtest du jetzt eine geplante Nachricht anlegen?'),
        none: t('Es passiert erst etwas, wenn du eine Nachricht planst.'),
      }),
      build: ({ extra: x }, { configs }) => {
        const [h, m] = x.time.split(':').map(Number);
        const days = { daily: '* * *', weekly: `* * ${x.weekday}`, monthly: '1 * *' };
        return [
          {
            key: 'first',
            body: {
              name: x.name.trim(),
              channelId: x.channelId,
              message: cleanMessage(x.message),
              cron: `${m} ${h} ${days[x.rhythm as keyof typeof days]}`,
              runAt: null,
              timezone: configs.general.timezone,
              mentionRoleId: null,
              enabled: true,
            },
          },
        ];
      },
    },
    steps: [
      {
        title: () => t('Wann und wo?'),
        text: () =>
          t(
            'Einmalige Nachrichten und besondere Rhythmen kannst du später auf der Seite „Geplante Nachrichten“ anlegen.',
          ),
        when: wants,
        check: (v) =>
          !v.extra.channelId ? channelMissing() : v.extra.time ? null : t('Gib eine Uhrzeit an.'),
        render: () => (
          <>
            <ChannelField name="extra.channelId" label={t('Kanal')} required />
            <Rhythm />
          </>
        ),
      },
      {
        title: () => t('Was soll dort stehen?'),
        text: () => t('Der Name ist nur für dich, damit du die Nachricht im Dashboard wiederfindest.'),
        when: wants,
        check: (v) => (v.extra.name.trim() ? null : t('Gib einen Namen ein.')),
        render: () => (
          <>
            <TextField name="extra.name" label={t('Name')} max={64} />
            <MessageField name="extra.message" variables={['server']} channel="extra.channelId" />
          </>
        ),
      },
    ],
  },
  feeds: {
    about: () =>
      t(
        'Meldet Neuigkeiten aus dem Netz: Twitch-Streams, YouTube-Videos, kostenlose Spiele oder Beiträge einer Webseite.',
      ),
    example: () => t('Geht euer Streamer live, weiß es ein paar Minuten später der ganze Server.'),
    needs: () => t('Ein Textkanal für die Meldungen.'),
    prepare: () => ({
      extra: { type: 'freeGames', source: 'all', channelId: '', mentionRoleId: null, message: '' },
    }),
    create: {
      path: '/feeds',
      feature: 'feeds.count',
      schema: feedInputSchema,
      ask: () => ({
        question: t('Möchtest du jetzt einen Feed anlegen?'),
        none: t('Es passiert erst etwas, wenn du einen Feed anlegst.'),
      }),
      build: ({ extra: x }) => [
        {
          key: 'first',
          body: {
            type: x.type,
            source: x.source.trim(),
            channelId: x.channelId,
            mentionRoleId: x.mentionRoleId,
            message: x.message,
          },
        },
      ],
    },
    steps: [
      {
        title: () => t('Die Quelle'),
        text: () => t('Yukora schaut alle paar Minuten nach, ob es etwas Neues gibt.'),
        when: wants,
        check: (v) => {
          const s = v.extra.source.trim();
          if (v.extra.type === 'twitch' && !/^\w{3,25}$/.test(s)) return t('Twitch-Login erforderlich');
          if (v.extra.type === 'youtube' && !/^UC[\w-]{22}$/.test(s))
            return t('YouTube-Channel-ID (UC…) erforderlich');
          if (v.extra.type === 'rss' && !/^https?:\/\/\S+$/.test(s)) return t('Gültige RSS-URL erforderlich');
          return null;
        },
        render: () => <FeedSource />,
      },
      {
        title: () => t('Die Meldung'),
        text: () => t('Ohne eigenen Text verwendet Yukora eine fertige Meldung mit Titel und Link.'),
        when: wants,
        check: (v) => (v.extra.channelId ? null : channelMissing()),
        render: () => (
          <>
            <ChannelField name="extra.channelId" label={t('Kanal')} required />
            <RoleField
              name="extra.mentionRoleId"
              label={t('Rolle erwähnen')}
              description={t('Optional: Diese Rolle wird bei jeder Meldung angepingt.')}
              any
            />
            <TemplateField name="extra.message" label={t('Eigener Text (optional)')} />
          </>
        ),
      },
    ],
  },
  fun: {
    config: 'fun',
    about: () => t('Spiele und Spaßbefehle für zwischendurch, von /tictactoe über /poll bis /hug.'),
    example: () => t('Mit /poll fragst du, welcher Film heute läuft, und alle stimmen ab.'),
    steps: [
      {
        title: () => t('Welche Befehle sollen da sein?'),
        text: () => t('Alle sind eingeschaltet. Schalte aus, was nicht zu deinem Server passt.'),
        fields: ['disabledCommands'],
        render: () => <FunCommands />,
      },
    ],
  },
};

function SetupStatCounters() {
  const { control } = useSetupForm();
  return <StatCounters control={control} name="config.counters" />;
}

function BackupInterval() {
  const { meta } = useGuild();
  if (!meta.entitlements.features['backups.auto'])
    return (
      <Alert variant="info" title={t('Automatische Backups gibt es ab Premium')}>
        {t('Erstelle dein erstes Backup nach der Einrichtung einfach von Hand.')}
      </Alert>
    );
  return (
    <ChoiceField
      name="config.interval"
      legend={t('Wie oft?')}
      choices={[
        { value: 'off', label: t('Nur von Hand') },
        { value: 'daily', label: t('Täglich') },
        { value: 'weekly', label: t('Wöchentlich') },
      ]}
    />
  );
}

function RaidFields() {
  const { watch } = useSetupForm();
  return (
    <>
      <SwitchRow
        name="config.raid.enabled"
        label={t('Raids erkennen')}
        description={t('Schlägt an, wenn in kurzer Zeit sehr viele Konten beitreten.')}
      />
      {watch('config.raid.enabled') && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField name="config.raid.joinThreshold" label={t('Beitritte')} min={3} max={500} />
            <NumberField
              name="config.raid.windowSeconds"
              label={t('innerhalb von (Sekunden)')}
              min={5}
              max={600}
            />
          </div>
          <ChoiceField
            name="config.raid.action"
            legend={t('Was soll dann passieren?')}
            choices={[
              {
                value: 'alert',
                label: t('Nur Alarm (empfohlen)'),
                description: t('Dein Team bekommt eine Meldung und entscheidet selbst.'),
              },
              { value: 'timeout', label: t('Neue Konten stummschalten') },
              { value: 'kick', label: t('Neue Konten kicken') },
              { value: 'ban', label: t('Neue Konten bannen') },
            ]}
          />
          <ChannelField name="config.raid.alertChannelId" label={t('Kanal für den Alarm')} />
        </>
      )}
      <SwitchRow
        name="config.accountAge.enabled"
        label={t('Sehr neue Konten abweisen')}
        description={t('Trifft auch echte Menschen, die Discord gerade erst entdeckt haben.')}
      />
      {watch('config.accountAge.enabled') && (
        <NumberField
          name="config.accountAge.minDays"
          label={t('Mindestalter des Kontos (Tage)')}
          min={1}
          max={365}
        />
      )}
    </>
  );
}
