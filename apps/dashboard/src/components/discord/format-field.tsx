'use client';
import { t, type GuildMemberDTO } from '@nexora/shared';
import { cn, Input, Label, Textarea, useToast } from '@nexora/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AtSign,
  Bold,
  Braces,
  Code,
  EyeOff,
  Hash,
  Heading,
  Italic,
  Link2,
  List,
  Quote,
  Search,
  Smile,
  Strikethrough,
  Underline,
  UserRound,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useChannelOptions, useRoleOptions } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api } from '@/lib/api';
import { code, insert, link, prefixLines, wrap, type TextEdit } from './format';
import { emojiName, isSingleEmoji, STANDARD_EMOJIS } from './emojis';
import { emojiUrl, memberKey, renderInline } from './markdown';
import { variablesOf, type VariableGroup } from './variables';

type PickerKind = 'variable' | 'channel' | 'role' | 'member' | 'emoji';

interface Entry {
  key: string;
  label: string;
  hint?: string;
  prefix?: ReactNode;
  insert: string;
  /** Weitere Suchbegriffe, die nicht angezeigt werden. */
  search?: string;
  /** Eigenes Emoji des Servers (steht in der Auswahl vor den Standard-Emojis). */
  custom?: boolean;
}

/** Mitgliedersuche beim Server, kurz verzögert, damit nicht jeder Tastendruck eine Anfrage auslöst. */
function useMemberEntries(query: string, enabled: boolean) {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);
  const res = useQuery({
    queryKey: ['guild', guildId, 'member-search', q],
    queryFn: async () => {
      const list = await api<GuildMemberDTO[]>(
        `/guilds/${guildId}/members/search?q=${encodeURIComponent(q)}`,
      );
      // Die Vorschau kennt damit sofort den Namen
      for (const m of list) qc.setQueryData(memberKey(guildId, m.id), m);
      return list;
    },
    enabled: enabled && q.length > 0,
    staleTime: 60_000,
    retry: false,
  });
  const entries: Entry[] = (q ? (res.data ?? []) : []).map((m) => ({
    key: m.id,
    label: m.displayName,
    hint: `@${m.username}`,
    prefix: <img src={m.avatarUrl} alt="" className="size-5 rounded-full" />,
    insert: `<@${m.id}>`,
  }));
  const typing = query.trim() !== q;
  return { entries, loading: typing || res.isFetching, failed: res.isError, empty: !query.trim() };
}

export function Picker({
  kind,
  className,
  variables,
  onPick,
  onClose,
}: {
  kind: PickerKind;
  className?: string;
  variables: readonly VariableGroup[];
  onPick: (text: string) => void;
  onClose: () => void;
}) {
  const { meta } = useGuild();
  const [query, setQuery] = useState('');
  const channels = useChannelOptions('any');
  const roles = useRoleOptions();
  const members = useMemberEntries(query, kind === 'member');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Klammern nötig: Neue Browser liefern hier ein Promise, das React sonst als Aufräumfunktion aufruft
    void ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const all: Entry[] =
    kind === 'variable'
      ? variablesOf(variables).map((v) => ({ key: v.token, label: v.label, hint: v.token, insert: v.token }))
      : kind === 'channel'
        ? channels.map((c) => ({
            key: c.value,
            label: c.label,
            hint: c.group,
            prefix: c.prefix,
            insert: `<#${c.value}>`,
          }))
        : kind === 'role'
          ? roles.map((r) => ({ key: r.value, label: r.label, prefix: r.prefix, insert: `<@&${r.value}>` }))
          : kind === 'emoji'
            ? [
                ...meta.emojis
                  .filter((e) => e.id)
                  .map((e) => ({
                    key: e.id,
                    label: e.name,
                    prefix: (
                      <img
                        src={emojiUrl(e.id, e.animated)}
                        alt=""
                        loading="lazy"
                        className="size-7 object-contain"
                      />
                    ),
                    insert: `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`,
                    custom: true,
                  })),
                ...STANDARD_EMOJIS.map((e) => ({
                  key: e.char,
                  label: emojiName(e),
                  prefix: <span className="text-2xl leading-none">{e.char}</span>,
                  insert: e.char,
                  search: `${e.de} ${e.en} ${e.char}`,
                })),
              ]
            : members.entries;
  const q = query.trim().toLowerCase();
  const entries =
    kind === 'member'
      ? all
      : all.filter((e) => `${e.label} ${e.hint ?? ''} ${e.search ?? ''}`.toLowerCase().includes(q));
  // Jedes andere Emoji: ins Suchfeld eingefügt, wird es selbst zur Auswahl
  const typed = query.trim();
  if (kind === 'emoji' && !entries.length && isSingleEmoji(typed))
    entries.push({
      key: typed,
      label: typed,
      prefix: <span className="text-2xl leading-none">{renderInline(typed)}</span>,
      insert: typed,
    });
  const empty =
    kind === 'member'
      ? members.empty
        ? t('Tippe den Anfang eines Namens.')
        : members.failed
          ? t('Die Suche ist gerade nicht möglich.')
          : members.loading
            ? t('Suche läuft…')
            : t('Kein Mitglied gefunden.')
      : kind === 'emoji'
        ? t('Nicht gefunden. Du kannst jedes Emoji auch hier in die Suche einfügen.')
        : t('Keine Einträge');

  return (
    <div
      ref={ref}
      className={cn(
        'absolute right-0 top-full z-40 mt-1 w-72 max-w-full overflow-hidden rounded-lg border border-border bg-popover shadow-xl',
        className,
      )}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // Nur die Auswahl schließen, nicht den Dialog dahinter
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="size-4 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // kein Absenden des umgebenden Formulars
            if (entries[0] && !(kind === 'member' && members.loading)) onPick(entries[0].insert);
          }}
          aria-label={t('Suchen…')}
          placeholder={t('Suchen…')}
          className="h-9 w-full bg-transparent text-sm outline-none"
        />
      </div>
      <div className="max-h-56 overflow-y-auto p-1">
        {entries.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground" role="status">
            {empty}
          </p>
        )}
        {kind === 'emoji'
          ? [entries.filter((e) => e.custom), entries.filter((e) => !e.custom)].map(
              (group, n) =>
                group.length > 0 && (
                  <div key={n}>
                    <p className="px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">
                      {n === 0 ? t('Emojis dieses Servers') : t('Standard-Emojis')}
                    </p>
                    <div className="grid grid-cols-7 gap-0.5">
                      {group.map((e) => (
                        <button
                          key={e.key}
                          type="button"
                          title={`:${e.label}:`}
                          aria-label={e.label}
                          onClick={() => onPick(e.insert)}
                          className="flex aspect-square items-center justify-center rounded-md hover:bg-muted focus-visible:bg-muted"
                        >
                          {e.prefix}
                        </button>
                      ))}
                    </div>
                  </div>
                ),
            )
          : entries.map((e) => (
              <button
                key={e.key}
                type="button"
                onClick={() => onPick(e.insert)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted"
              >
                {e.prefix}
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                {e.hint && <span className="max-w-32 truncate text-xs text-muted-foreground">{e.hint}</span>}
              </button>
            ))}
      </div>
      {kind === 'role' && (
        <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {t('Rollen werden hervorgehoben, aber nicht angepingt.')}
        </p>
      )}
    </div>
  );
}

export interface FormatFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Zugänglicher Name, wenn keine sichtbare Beschriftung danebensteht. */
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  id?: string;
  max?: number;
  /** Mehrzeilig, wenn gesetzt. */
  rows?: number;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  /**
   * Was Discord an dieser Stelle darstellt: `full` alles, `title` Formatierung und Emojis ohne
   * Erwähnungen, `plain` nur Text (Autor und Footer).
   */
  mode?: 'full' | 'title' | 'plain';
  variables?: readonly VariableGroup[];
}

/** Textfeld mit Formatierleiste und Auswahl für Variablen, Kanäle, Rollen, Mitglieder und Emojis. */
export function FormatField({
  value,
  onChange,
  label,
  max,
  rows,
  placeholder,
  className,
  inputClassName,
  mode = 'full',
  variables = [],
  id,
  ...aria
}: FormatFieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const toast = useToast();
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const [open, setOpen] = useState<PickerKind | null>(null);
  const [tabStop, setTabStop] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const apply = (make: (value: string, start: number, end: number) => TextEdit) => {
    const el = field.current;
    if (!el) return;
    // Noch nie angeklickt: hinten anfügen statt am Anfang
    const start = focused.current ? (el.selectionStart ?? value.length) : value.length;
    const end = focused.current ? (el.selectionEnd ?? value.length) : value.length;
    const edit = make(value, start, end);
    const next = value.slice(0, edit.from) + edit.text + value.slice(edit.to);
    if (max && next.length > max && next.length > value.length) {
      toast.error(t('Kein Platz mehr'), t('Hier sind höchstens {max} Zeichen möglich.', { max }));
      return;
    }
    el.focus();
    el.setSelectionRange(edit.from, edit.to);
    // Als Eingabe einfügen, damit Strg+Z weiter funktioniert
    if (edit.text) document.execCommand('insertText', false, edit.text);
    else if (edit.from !== edit.to) document.execCommand('delete');
    const select = () => el.setSelectionRange(edit.selStart, edit.selEnd);
    if (el.value === next) select();
    else {
      onChange(next);
      requestAnimationFrame(select);
    }
  };

  const actions: { icon: typeof Bold; name: string; run?: () => void; picker?: PickerKind }[] = [];
  const mark = (m: string) => () => apply((v, s, e) => wrap(v, s, e, m));
  const lines = (p: string) => () => apply((v, s, e) => prefixLines(v, s, e, p));
  if (mode !== 'plain')
    actions.push(
      { icon: Bold, name: t('Fett'), run: mark('**') },
      { icon: Italic, name: t('Kursiv'), run: mark('*') },
      { icon: Underline, name: t('Unterstrichen'), run: mark('__') },
      { icon: Strikethrough, name: t('Durchgestrichen'), run: mark('~~') },
    );
  if (mode === 'full') {
    actions.push(
      { icon: EyeOff, name: t('Spoiler'), run: mark('||') },
      { icon: Code, name: t('Code'), run: () => apply(code) },
      { icon: Link2, name: t('Link'), run: () => apply((v, s, e) => link(v, s, e, t('Text'))) },
    );
    if (rows)
      actions.push(
        { icon: Heading, name: t('Überschrift'), run: lines('# ') },
        { icon: Quote, name: t('Zitat'), run: lines('> ') },
        { icon: List, name: t('Liste'), run: lines('- ') },
      );
  }
  if (variables.length) actions.push({ icon: Braces, name: t('Variable einfügen'), picker: 'variable' });
  if (mode === 'full')
    actions.push(
      { icon: Hash, name: t('Kanal einfügen'), picker: 'channel' },
      { icon: AtSign, name: t('Rolle einfügen'), picker: 'role' },
      { icon: UserRound, name: t('Mitglied einfügen'), picker: 'member' },
    );
  if (mode !== 'plain') actions.push({ icon: Smile, name: t('Emoji einfügen'), picker: 'emoji' });

  const onToolbarKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (tabStop + step + actions.length) % actions.length;
    setTabStop(next);
    e.currentTarget.querySelectorAll('button')[next]?.focus();
  };

  const props = {
    ...aria,
    id: fieldId,
    ref: field,
    value,
    placeholder,
    maxLength: max,
    className: inputClassName,
    onFocus: () => {
      focused.current = true;
    },
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onKeyDown: (e: KeyboardEvent) => {
      if (mode === 'plain' || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey)) return;
      const m = { b: '**', i: '*', u: '__' }[e.key.toLowerCase()];
      if (!m) return;
      e.preventDefault();
      mark(m)();
    },
  };

  return (
    <div className={cn('space-y-1', className)}>
      <div ref={root} className="relative flex flex-wrap items-center gap-x-2 gap-y-1">
        {label && <Label htmlFor={fieldId}>{label}</Label>}
        {max && (
          <span
            className={`text-[11px] ${value.length > max ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {value.length}/{max}
          </span>
        )}
        <div
          role="toolbar"
          aria-label={
            label || aria['aria-label']
              ? t('Formatierung: {name}', { name: label ?? aria['aria-label']! })
              : t('Formatierung')
          }
          aria-controls={fieldId}
          onKeyDown={onToolbarKey}
          className="ml-auto flex flex-wrap items-center"
        >
          {actions.map((a, i) => (
            <button
              key={a.name}
              type="button"
              title={a.name}
              aria-label={a.name}
              aria-expanded={a.picker ? open === a.picker : undefined}
              tabIndex={i === Math.min(tabStop, actions.length - 1) ? 0 : -1}
              // Auswahl im Textfeld behalten
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setTabStop(i);
                setOpen(a.picker && open !== a.picker ? a.picker : null);
                a.run?.();
              }}
              className={cn(
                'rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                a.picker && open === a.picker && 'bg-muted text-foreground',
              )}
            >
              <a.icon className="size-3.5" aria-hidden />
            </button>
          ))}
        </div>
        {open && (
          <Picker
            key={open}
            kind={open}
            variables={variables}
            onPick={(text) => {
              setOpen(null);
              apply((_v, s, e) => insert(s, e, text));
            }}
            onClose={() => {
              setOpen(null);
              field.current?.focus();
            }}
          />
        )}
      </div>
      {rows ? <Textarea {...props} rows={rows} /> : <Input {...props} />}
    </div>
  );
}
