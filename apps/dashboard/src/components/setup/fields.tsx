'use client';
import { isEmbedEmpty, t } from '@nexora/shared';
import { Alert, Button, cn, Input, Switch, useToast } from '@nexora/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HelpCircle, RefreshCw } from 'lucide-react';
import { useId } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { EmojiSelect } from '@/components/discord/emoji-select';
import { MessageEditor } from '@/components/discord/message-editor';
import type { VariableGroup } from '@/components/discord/variables';
import {
  ChannelMultiSelect,
  ChannelSelect,
  DurationInput,
  Field,
  NumberInput,
  RoleMultiSelect,
  RoleSelect,
  ToggleRow,
  type ChannelKind,
} from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';

/**
 * Formularwerte eines Moduls: `config` ist die vollständige Modulkonfiguration vom Server (auch was der
 * Assistent nicht zeigt, bleibt darin erhalten), `extra` sind Antworten, aus denen neue Einträge entstehen.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface SetupValues {
  config: any;
  extra: any;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const useSetupForm = () => useFormContext<SetupValues>();

interface Base {
  name: string;
  label: string;
  description?: string;
}
type Path = `config.${string}` | `extra.${string}`;
const path = (name: string) => name as Path;

export function ChannelField({
  name,
  label,
  description,
  kind,
  required,
}: Base & { kind?: ChannelKind; required?: boolean }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <ChannelSelect
            kind={kind}
            value={field.value || null}
            onChange={(v) => field.onChange(required ? (v ?? '') : v)}
            nullable={!required}
          />
        )}
      />
    </Field>
  );
}

export function ChannelsField({ name, label, description, kind }: Base & { kind?: ChannelKind }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <ChannelMultiSelect kind={kind} value={field.value} onChange={field.onChange} />
        )}
      />
    </Field>
  );
}

export function RoleField({ name, label, description, any }: Base & { any?: boolean }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <RoleSelect value={field.value} onChange={field.onChange} assignableOnly={!any} />
        )}
      />
    </Field>
  );
}

export function RolesField({ name, label, description, assignable }: Base & { assignable?: boolean }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <RoleMultiSelect value={field.value} onChange={field.onChange} assignableOnly={assignable} />
        )}
      />
    </Field>
  );
}

export function SwitchRow({
  name,
  label,
  description,
  onEnable,
}: Base & {
  /** Läuft beim Einschalten, z. B. um einen Standardtext zu setzen. */ onEnable?: () => void;
}) {
  const { control } = useSetupForm();
  return (
    <ToggleRow label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <Switch
            checked={Boolean(field.value)}
            onCheckedChange={(v) => {
              field.onChange(v);
              if (v) onEnable?.();
            }}
          />
        )}
      />
    </ToggleRow>
  );
}

export function TextField({
  name,
  label,
  description,
  max,
  placeholder,
  type,
}: Base & { max?: number; placeholder?: string; type?: string }) {
  const { register } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Input {...register(path(name))} maxLength={max} placeholder={placeholder} type={type} />
    </Field>
  );
}

export function NumberField({ name, label, description, min, max }: Base & { min: number; max: number }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <NumberInput value={field.value} onChange={field.onChange} min={min} max={max} />
        )}
      />
    </Field>
  );
}

export function DurationField({ name, label, description, fallback }: Base & { fallback: number }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <DurationInput value={field.value} onChange={(v) => field.onChange(v ?? fallback)} />
        )}
      />
    </Field>
  );
}

export function MessageField({
  name,
  variables,
  channel,
}: {
  name: string;
  variables: readonly VariableGroup[];
  channel?: string;
}) {
  const { control, watch } = useSetupForm();
  const channelId = channel ? (watch(path(channel)) as string | null) : null;
  return (
    <Controller
      control={control}
      name={path(name)}
      render={({ field }) => (
        <MessageEditor
          value={field.value}
          onChange={field.onChange}
          variables={variables}
          channelId={channelId}
          // Vorbelegte Embeds gleich zeigen, der Text-Reiter wäre leer
          initialTab={!field.value?.content && !isEmbedEmpty(field.value?.embed) ? 'embed' : 'text'}
        />
      )}
    />
  );
}

export function EmojiField({ name, label, description, optional }: Base & { optional?: boolean }) {
  const { control } = useSetupForm();
  return (
    <Field label={label} description={description}>
      <Controller
        control={control}
        name={path(name)}
        render={({ field }) => (
          <EmojiSelect value={field.value} onChange={field.onChange} nullable={optional} />
        )}
      />
    </Field>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
}

/** Auswahl aus wenigen, ausführlich beschriebenen Möglichkeiten. */
export function ChoiceCards<T extends string>({
  legend,
  value,
  onChange,
  choices,
}: {
  legend: string;
  value: T;
  onChange: (v: T) => void;
  choices: Choice<T>[];
}) {
  const id = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {choices.map((c) => (
        <label
          key={c.value}
          className={cn(
            'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
            value === c.value ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
          )}
        >
          <input
            type="radio"
            name={id}
            checked={value === c.value}
            onChange={() => onChange(c.value)}
            aria-describedby={c.description ? `${id}-${c.value}` : undefined}
            className="mt-0.5 size-4 accent-[var(--color-primary)]"
          />
          <span>
            <span className="block text-sm font-medium">{c.label}</span>
            {c.description && (
              <span id={`${id}-${c.value}`} className="block text-xs text-muted-foreground">
                {c.description}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function ChoiceField<T extends string>({
  name,
  legend,
  choices,
}: {
  name: string;
  legend: string;
  choices: Choice<T>[];
}) {
  const { control } = useSetupForm();
  return (
    <Controller
      control={control}
      name={path(name)}
      render={({ field }) => (
        <ChoiceCards legend={legend} value={field.value} onChange={field.onChange} choices={choices} />
      )}
    />
  );
}

/** Erklärt ausgegraute Rollen – nur sichtbar, wenn es welche gibt. */
export function RoleHint() {
  const { meta } = useGuild();
  if (!meta.roles.some((r) => !r.managed && !r.assignable)) return null;
  return (
    <Alert variant="info" title={t('Manche Rollen sind ausgegraut?')}>
      {t(
        'Yukora kann nur Rollen vergeben, die unter der eigenen Rolle stehen. Öffne in Discord die Servereinstellungen → Rollen und ziehe die Rolle von Yukora weiter nach oben. Lade danach unten die Kanäle und Rollen neu.',
      )}
    </Alert>
  );
}

/** Hilfe, wenn der passende Kanal oder die Rolle in Discord noch nicht existiert. */
export function MissingHelp() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const refresh = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/meta?fresh=true`),
    onSuccess: (meta) => {
      qc.setQueryData(['guild', guildId, 'meta'], meta);
      toast.success(t('Kanäle und Rollen neu geladen'));
    },
    onError: (e) => toast.error(t('Neu laden fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <details className="rounded-lg border border-border text-sm">
      <summary className="flex cursor-pointer items-center gap-2 p-3 font-medium">
        <HelpCircle className="size-4 text-muted-foreground" aria-hidden />
        {t('Kanal oder Rolle fehlt in der Auswahl?')}
      </summary>
      <div className="space-y-3 border-t border-border p-3 text-muted-foreground">
        <p>
          {t(
            'Kanal anlegen: Klicke in Discord mit der rechten Maustaste auf eine freie Stelle der Kanalliste und wähle „Kanal erstellen“.',
          )}
        </p>
        <p>
          {t(
            'Rolle anlegen: Öffne in Discord die Servereinstellungen → Rollen → „Rolle erstellen“ und ziehe sie unter die Rolle von Yukora.',
          )}
        </p>
        <Button size="sm" variant="outline" loading={refresh.isPending} onClick={() => refresh.mutate()}>
          <RefreshCw /> {t('Kanäle & Rollen neu laden')}
        </Button>
      </div>
    </details>
  );
}
