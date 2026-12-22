'use client';
import { cn, Combobox, Input, Label, MultiSelect, NativeSelect, type SelectOption } from '@nexora/ui';
import { Hash, Megaphone, Volume2, FolderClosed, MessagesSquare } from 'lucide-react';
import { cloneElement, isValidElement, useId } from 'react';
import { useGuild } from '@/hooks/use-guild';
import { t } from '@nexora/shared';

/**
 * Gibt Barrierefreiheits-Attribute an das einzige Kind weiter – auch durch react-hook-form
 * `<Controller render={…}>` hindurch. Hat das Element `skipIf` (oder ein aria-label) schon, bleibt es unverändert.
 */
function withA11y(
  children: React.ReactNode,
  props: Record<string, unknown>,
  skipIf: string,
): React.ReactNode {
  if (!isValidElement<Record<string, unknown>>(children)) return children;
  const apply = (el: React.ReactNode) =>
    isValidElement<Record<string, unknown>>(el) &&
    el.props[skipIf] === undefined &&
    el.props['aria-label'] === undefined
      ? cloneElement(el, props)
      : el;
  const render = children.props.render;
  if (typeof render === 'function') {
    return cloneElement(children, {
      render: (args: unknown) => apply((render as (a: unknown) => React.ReactNode)(args)),
    });
  }
  return apply(children);
}

/**
 * Beschriftetes Formularfeld. Ohne `htmlFor` wird automatisch eine ID vergeben und an das (einzige)
 * Kind-Element weitergereicht, damit Screenreader Feld und Beschriftung verbinden. Beschreibung und
 * Fehlermeldung werden per aria-describedby angehängt.
 */
export function Field({
  label,
  description,
  error,
  children,
  className,
  htmlFor,
}: {
  label: string;
  description?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const auto = useId();
  const single = isValidElement<Record<string, unknown>>(children) ? children : null;
  const id = htmlFor ?? (single?.props.id as string | undefined) ?? auto;
  const hintId = `${id}-hint`;
  const hint = error ?? (description ? true : null);
  const a11y = {
    id,
    'aria-describedby': hint ? hintId : undefined,
    ...(error ? { 'aria-invalid': true } : {}),
  };
  const child = !htmlFor ? withA11y(children, a11y, 'id') : children;
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={single || htmlFor ? id : undefined}>{label}</Label>
      {child}
      {description && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p id={hintId} className="text-xs text-destructive" role="alert">
          {t(error)}
        </p>
      )}
    </div>
  );
}

/**
 * Zeile mit Beschriftung links und Schalter rechts. Die Beschriftung wird dem Schalter als
 * zugänglicher Name zugeordnet (aria-labelledby), sofern er keinen eigenen hat.
 */
export function ToggleRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const child = withA11y(
    children,
    { 'aria-labelledby': `${id}-l`, 'aria-describedby': description ? `${id}-d` : undefined },
    'aria-labelledby',
  );
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div>
        <p id={`${id}-l`} className="text-sm font-medium">
          {label}
        </p>
        {description && (
          <p id={`${id}-d`} className="text-xs text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {child}
    </div>
  );
}

// Discord-Kanaltypen
const TEXT_TYPES = [0, 5, 15];
const VOICE_TYPES = [2, 13];

function channelIcon(type: number) {
  if (type === 5) return <Megaphone className="size-3.5 text-muted-foreground" />;
  if (VOICE_TYPES.includes(type)) return <Volume2 className="size-3.5 text-muted-foreground" />;
  if (type === 4) return <FolderClosed className="size-3.5 text-muted-foreground" />;
  if (type === 15) return <MessagesSquare className="size-3.5 text-muted-foreground" />;
  return <Hash className="size-3.5 text-muted-foreground" />;
}

/** `camera`: nur normale Sprachkanäle (ohne Stage); `messages`: alles mit eigenem Chatverlauf (ohne Foren). */
export type ChannelKind = 'text' | 'voice' | 'camera' | 'messages' | 'category' | 'any';

export function useChannelOptions(kind: ChannelKind = 'text'): SelectOption[] {
  const { meta } = useGuild();
  const categories = new Map(meta.channels.filter((c) => c.type === 4).map((c) => [c.id, c.name]));
  return meta.channels
    .filter((c) =>
      kind === 'text'
        ? TEXT_TYPES.includes(c.type)
        : kind === 'voice'
          ? VOICE_TYPES.includes(c.type)
          : kind === 'camera'
            ? c.type === 2
            : kind === 'messages'
              ? [0, 2, 5].includes(c.type)
              : kind === 'category'
                ? c.type === 4
                : c.type !== 4,
    )
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      value: c.id,
      label: c.name,
      prefix: channelIcon(c.type),
      group: kind === 'category' ? undefined : c.parentId ? categories.get(c.parentId) : t('Ohne Kategorie'),
    }));
}

export function useRoleOptions(
  opts: { assignableOnly?: boolean; includeEveryone?: boolean } = {},
): SelectOption[] {
  const { meta } = useGuild();
  return meta.roles
    .filter((r) => (opts.includeEveryone ? true : r.id !== meta.guild.id))
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      value: r.id,
      label: r.name,
      prefix: (
        <span
          className="size-2.5 rounded-full"
          style={{
            background: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : 'var(--muted-foreground)',
          }}
        />
      ),
      disabled: opts.assignableOnly ? !r.assignable || r.managed : false,
      hint:
        opts.assignableOnly && (!r.assignable || r.managed)
          ? r.managed
            ? 'verwaltet'
            : t('über Bot-Rolle')
          : undefined,
    }));
}

/** Von Field weitergereichte Barrierefreiheits-Attribute. */
type A11y = { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean };

export function ChannelSelect({
  value,
  onChange,
  kind = 'text',
  placeholder = t('Kanal wählen'),
  nullable = true,
  ...a11y
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  kind?: ChannelKind;
  placeholder?: string;
  nullable?: boolean;
} & A11y) {
  return (
    <Combobox
      {...a11y}
      value={value}
      onChange={onChange}
      options={useChannelOptions(kind)}
      placeholder={placeholder}
      nullable={nullable}
      emptyText={t('Keine passenden Kanäle')}
    />
  );
}

export function ChannelMultiSelect({
  value,
  onChange,
  kind = 'text',
  placeholder = t('Kanäle wählen'),
  ...a11y
}: { value: string[]; onChange: (v: string[]) => void; kind?: ChannelKind; placeholder?: string } & A11y) {
  return (
    <MultiSelect
      {...a11y}
      value={value ?? []}
      onChange={onChange}
      options={useChannelOptions(kind)}
      placeholder={placeholder}
      emptyText={t('Keine passenden Kanäle')}
    />
  );
}

export function RoleSelect({
  value,
  onChange,
  assignableOnly = true,
  placeholder = t('Rolle wählen'),
  nullable = true,
  ...a11y
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  assignableOnly?: boolean;
  placeholder?: string;
  nullable?: boolean;
} & A11y) {
  return (
    <Combobox
      {...a11y}
      value={value}
      onChange={onChange}
      options={useRoleOptions({ assignableOnly })}
      placeholder={placeholder}
      nullable={nullable}
      emptyText={t('Keine Rollen')}
    />
  );
}

export function RoleMultiSelect({
  value,
  onChange,
  assignableOnly = false,
  placeholder = t('Rollen wählen'),
  max,
  ...a11y
}: {
  value: string[];
  onChange: (v: string[]) => void;
  assignableOnly?: boolean;
  placeholder?: string;
  max?: number;
} & A11y) {
  return (
    <MultiSelect
      {...a11y}
      value={value ?? []}
      onChange={onChange}
      options={useRoleOptions({ assignableOnly })}
      placeholder={placeholder}
      max={max}
      emptyText={t('Keine Rollen')}
    />
  );
}

const UNITS = [
  { label: 'Sekunden', factor: 1 },
  { label: 'Minuten', factor: 60 },
  { label: 'Stunden', factor: 3600 },
  { label: 'Tage', factor: 86400 },
  { label: 'Wochen', factor: 604800 },
];

/** Eingabe für Dauern; speichert Sekunden. */
export function DurationInput({
  value,
  onChange,
  min = 0,
  allowEmpty = false,
  ...a11y
}: {
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
  min?: number;
  allowEmpty?: boolean;
} & A11y) {
  const id = useId();
  const v = value ?? 0;
  const unit = [...UNITS].reverse().find((u) => v > 0 && v % u.factor === 0) ?? UNITS[1]!;
  return (
    <div className="flex gap-2">
      <Input
        id={id}
        {...a11y}
        type="number"
        min={0}
        value={value == null ? '' : v / unit.factor}
        onChange={(e) => {
          if (e.target.value === '' && allowEmpty) return onChange(undefined);
          const n = Math.max(0, Math.round(Number(e.target.value) * unit.factor));
          onChange(Math.max(min, n));
        }}
        className="w-28"
      />
      <NativeSelect
        aria-label={t('Einheit')}
        value={unit.factor}
        onChange={(e) => {
          const f = Number(e.target.value);
          onChange(Math.max(min, Math.round((v / unit.factor) * f)));
        }}
        className="w-32"
      >
        {UNITS.map((u) => (
          <option key={u.factor} value={u.factor}>
            {t(u.label)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  className,
  ...a11y
}: {
  value: number | undefined;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
} & A11y) {
  return (
    <Input
      {...a11y}
      type="number"
      value={value ?? ''}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (!Number.isNaN(n)) onChange(n);
      }}
      className={cn('w-32', className)}
    />
  );
}

export function formatSeconds(s: number | null | undefined): string {
  if (!s) return '—';
  const u = [...UNITS].reverse().find((x) => s % x.factor === 0) ?? UNITS[0]!;
  return `${s / u.factor} ${t(u.label)}`;
}
