'use client';
import { cn, Combobox, Input, Label, MultiSelect, NativeSelect, type SelectOption } from '@nexora/ui';
import { Hash, Megaphone, Volume2, FolderClosed, MessagesSquare } from 'lucide-react';
import { useId } from 'react';
import { useGuild } from '@/hooks/use-guild';

export function Field({ label, description, error, children, className, htmlFor }: { label: string; description?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {description && !error && <p className="text-xs text-muted-foreground">{description}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Zeile mit Beschriftung links und Schalter rechts. */
export function ToggleRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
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

export type ChannelKind = 'text' | 'voice' | 'category' | 'any';

export function useChannelOptions(kind: ChannelKind = 'text'): SelectOption[] {
  const { meta } = useGuild();
  const categories = new Map(meta.channels.filter((c) => c.type === 4).map((c) => [c.id, c.name]));
  return meta.channels
    .filter((c) => (kind === 'text' ? TEXT_TYPES.includes(c.type) : kind === 'voice' ? VOICE_TYPES.includes(c.type) : kind === 'category' ? c.type === 4 : c.type !== 4))
    .sort((a, b) => a.position - b.position)
    .map((c) => ({ value: c.id, label: c.name, prefix: channelIcon(c.type), group: kind === 'category' ? undefined : c.parentId ? categories.get(c.parentId) : 'Ohne Kategorie' }));
}

export function useRoleOptions(opts: { assignableOnly?: boolean; includeEveryone?: boolean } = {}): SelectOption[] {
  const { meta } = useGuild();
  return meta.roles
    .filter((r) => (opts.includeEveryone ? true : r.id !== meta.guild.id))
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      value: r.id,
      label: r.name,
      prefix: <span className="size-2.5 rounded-full" style={{ background: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : 'var(--muted-foreground)' }} />,
      disabled: opts.assignableOnly ? !r.assignable || r.managed : false,
      hint: opts.assignableOnly && (!r.assignable || r.managed) ? (r.managed ? 'verwaltet' : 'über Bot-Rolle') : undefined,
    }));
}

export function ChannelSelect({ value, onChange, kind = 'text', placeholder = 'Kanal wählen', nullable = true }: { value: string | null | undefined; onChange: (v: string | null) => void; kind?: ChannelKind; placeholder?: string; nullable?: boolean }) {
  return <Combobox value={value} onChange={onChange} options={useChannelOptions(kind)} placeholder={placeholder} nullable={nullable} emptyText="Keine passenden Kanäle" />;
}

export function ChannelMultiSelect({ value, onChange, kind = 'text', placeholder = 'Kanäle wählen' }: { value: string[]; onChange: (v: string[]) => void; kind?: ChannelKind; placeholder?: string }) {
  return <MultiSelect value={value ?? []} onChange={onChange} options={useChannelOptions(kind)} placeholder={placeholder} emptyText="Keine passenden Kanäle" />;
}

export function RoleSelect({ value, onChange, assignableOnly = true, placeholder = 'Rolle wählen', nullable = true }: { value: string | null | undefined; onChange: (v: string | null) => void; assignableOnly?: boolean; placeholder?: string; nullable?: boolean }) {
  return <Combobox value={value} onChange={onChange} options={useRoleOptions({ assignableOnly })} placeholder={placeholder} nullable={nullable} emptyText="Keine Rollen" />;
}

export function RoleMultiSelect({ value, onChange, assignableOnly = false, placeholder = 'Rollen wählen', max }: { value: string[]; onChange: (v: string[]) => void; assignableOnly?: boolean; placeholder?: string; max?: number }) {
  return <MultiSelect value={value ?? []} onChange={onChange} options={useRoleOptions({ assignableOnly })} placeholder={placeholder} max={max} emptyText="Keine Rollen" />;
}

const UNITS = [
  { label: 'Sekunden', factor: 1 },
  { label: 'Minuten', factor: 60 },
  { label: 'Stunden', factor: 3600 },
  { label: 'Tage', factor: 86400 },
  { label: 'Wochen', factor: 604800 },
];

/** Eingabe für Dauern; speichert Sekunden. */
export function DurationInput({ value, onChange, min = 0, allowEmpty = false }: { value: number | undefined | null; onChange: (v: number | undefined) => void; min?: number; allowEmpty?: boolean }) {
  const id = useId();
  const v = value ?? 0;
  const unit = [...UNITS].reverse().find((u) => v > 0 && v % u.factor === 0) ?? UNITS[1]!;
  return (
    <div className="flex gap-2">
      <Input
        id={id}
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
        aria-label="Einheit"
        value={unit.factor}
        onChange={(e) => {
          const f = Number(e.target.value);
          onChange(Math.max(min, Math.round((v / unit.factor) * f)));
        }}
        className="w-32"
      >
        {UNITS.map((u) => (
          <option key={u.factor} value={u.factor}>
            {u.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, className }: { value: number | undefined; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string }) {
  return (
    <Input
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
  return `${s / u.factor} ${u.label}`;
}
