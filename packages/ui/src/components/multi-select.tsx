'use client';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../cn';
import { t } from '@nexora/shared';

export interface SelectOption {
  value: string;
  label: string;
  /** z. B. Rollenfarbe oder Kanal-Symbol */
  prefix?: React.ReactNode;
  group?: string;
  disabled?: boolean;
  hint?: string;
}

interface BaseProps {
  options: SelectOption[];
  placeholder?: string;
  emptyText?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

function usePopover() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function OptionList({
  options,
  isSelected,
  onToggle,
  emptyText,
}: {
  options: SelectOption[];
  isSelected: (v: string) => boolean;
  onToggle: (v: string) => void;
  emptyText: string;
}) {
  const [q, setQ] = React.useState('');
  const filtered = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
  const groups = new Map<string, SelectOption[]>();
  for (const o of filtered) groups.set(o.group ?? '', [...(groups.get(o.group ?? '') ?? []), o]);
  return (
    <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-xl">
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="size-4 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Suchen…')}
          className="h-9 w-full bg-transparent text-sm outline-none"
        />
      </div>
      <div role="listbox" className="max-h-64 overflow-y-auto p-1">
        {filtered.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
        )}
        {[...groups.entries()].map(([group, opts]) => (
          <div key={group}>
            {group && (
              <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {group}
              </p>
            )}
            {opts.map((o) => (
              <button
                type="button"
                role="option"
                aria-selected={isSelected(o.value)}
                key={o.value}
                disabled={o.disabled}
                onClick={() => onToggle(o.value)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex size-4 items-center justify-center">
                  {isSelected(o.value) && <Check className="size-4 text-primary" />}
                </span>
                {o.prefix}
                <span className="flex-1 truncate">{o.label}</span>
                {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const trigger =
  'flex min-h-9 w-full items-center gap-1 rounded-lg border border-input bg-background px-2 py-1 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:border-destructive';

/** Mehrfachauswahl mit Suche, z. B. für Rollen- und Kanallisten. */
export function MultiSelect({
  value,
  onChange,
  options,
  placeholder = t('Auswählen…'),
  emptyText = t('Keine Einträge'),
  className,
  disabled,
  max,
  ...rest
}: BaseProps & { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const { open, setOpen, ref } = usePopover();
  const byValue = new Map(options.map((o) => [o.value, o]));
  const toggle = (v: string) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        id={rest.id}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
        disabled={disabled}
        className={trigger}
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <div className="flex flex-1 flex-wrap gap-1">
          {value.length === 0 && <span className="px-1 text-muted-foreground">{placeholder}</span>}
          {value.map((v) => {
            const o = byValue.get(v);
            return (
              <span
                key={v}
                className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs"
              >
                {o?.prefix}
                {o?.label ?? t('Unbekannt ({v})', { v })}
                {/* Nur Maus-Abkürzung: Per Tastatur und Screenreader wird in der Liste abgewählt */}
                <span
                  aria-hidden
                  title={t('Entfernen')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange(value.filter((x) => x !== v));
                  }}
                  className="cursor-pointer rounded hover:text-destructive"
                >
                  <X className="size-3" />
                </span>
              </span>
            );
          })}
        </div>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {open && (
        <OptionList
          options={options}
          isSelected={(v) => value.includes(v)}
          onToggle={toggle}
          emptyText={emptyText}
        />
      )}
    </div>
  );
}

/** Einfachauswahl mit Suche; `nullable` erlaubt das Leeren. */
export function Combobox({
  value,
  onChange,
  options,
  placeholder = t('Auswählen…'),
  emptyText = t('Keine Einträge'),
  className,
  disabled,
  nullable = true,
  ...rest
}: BaseProps & {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  nullable?: boolean;
}) {
  const { open, setOpen, ref } = usePopover();
  const selected = options.find((o) => o.value === value);
  const clearable = nullable && Boolean(value) && !disabled;
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        id={rest.id}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
        disabled={disabled}
        className={trigger}
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex flex-1 items-center gap-1.5 truncate px-1">
          {selected ? (
            <>
              {selected.prefix}
              {selected.label}
            </>
          ) : value ? (
            <span className="text-destructive">{t('Unbekannt ({value})', { value })}</span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </span>
        {/* Platz für den Entfernen-Knopf, der als eigenes Element daneben liegt */}
        {clearable && <span className="w-5 shrink-0" aria-hidden />}
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {clearable && (
        <button
          type="button"
          aria-label={t('Auswahl entfernen')}
          onClick={() => onChange(null)}
          className="absolute right-8 top-[1.125rem] -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-destructive"
        >
          <X className="size-3.5" />
        </button>
      )}
      {open && (
        <OptionList
          options={options}
          isSelected={(v) => v === value}
          onToggle={(v) => {
            onChange(v);
            setOpen(false);
          }}
          emptyText={emptyText}
        />
      )}
    </div>
  );
}

/** Freitext-Liste (Wörter, Domains, Aliase …) als Chips. */
export function TagInput({
  value,
  onChange,
  placeholder = t('Eingeben und Enter drücken'),
  max = 500,
  className,
  validate,
  id,
  'aria-describedby': describedBy,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  max?: number;
  className?: string;
  validate?: (v: string) => string | null;
  /** Von `Field` gesetzt, damit Beschriftung und Eingabefeld verbunden sind. */
  id?: string;
  'aria-describedby'?: string;
}) {
  const [draft, setDraft] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const add = () => {
    const parts = draft
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...value];
    for (const p of parts) {
      const err = validate?.(p) ?? null;
      if (err) {
        setError(err);
        return;
      }
      if (!next.includes(p) && next.length < max) next.push(p);
    }
    setError(null);
    onChange(next);
    setDraft('');
  };
  return (
    <div className={className}>
      <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-lg border border-input bg-background px-2 py-1 focus-within:ring-2 focus-within:ring-ring">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs">
            {v}
            <button
              type="button"
              aria-label={`${v} entfernen`}
              onClick={() => onChange(value.filter((x) => x !== v))}
              className="hover:text-destructive"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          aria-describedby={describedBy}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => draft && add()}
          placeholder={value.length ? '' : placeholder}
          className="h-7 min-w-32 flex-1 bg-transparent px-1 text-sm outline-none"
        />
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      <p className="mt-1 text-xs text-muted-foreground">
        {value.length}/{max}
      </p>
    </div>
  );
}
