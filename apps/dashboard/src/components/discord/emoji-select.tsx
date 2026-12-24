'use client';
import { t } from '@nexora/shared';
import { cn } from '@nexora/ui';
import { ChevronDown, Smile, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { emojiName, STANDARD_EMOJIS } from './emojis';
import { Picker } from './format-field';
import { renderInline } from './markdown';

/** Auswahl genau eines Emojis: eigene des Servers und Standard-Emojis, mit Suche. */
export function EmojiSelect({
  value,
  onChange,
  nullable = false,
  className,
  id,
  ...aria
}: {
  value: string | undefined;
  onChange: (emoji: string) => void;
  /** Erlaubt, das Emoji wieder zu entfernen (liefert dann ''). */
  nullable?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [side, setSide] = useState<'left' | 'right' | null>(null);
  useEffect(() => {
    if (!side) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setSide(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [side]);
  const close = () => {
    setSide(null);
    button.current?.focus();
  };
  const standard = STANDARD_EMOJIS.find((e) => e.char === value);
  const name = standard ? emojiName(standard) : value?.replace(/^<a?(:\w+:)\d+>$/, '$1');

  return (
    <div ref={root} className={cn('relative flex w-fit items-center gap-1', className)}>
      <button
        {...aria}
        ref={button}
        id={id}
        type="button"
        title={name || undefined}
        aria-haspopup="dialog"
        aria-expanded={side !== null}
        onClick={() => {
          if (side) return setSide(null);
          // Zur Seite mit genug Platz öffnen (Breite der Auswahl: 18rem)
          const left = root.current?.getBoundingClientRect().left ?? 0;
          setSide(left + 300 < window.innerWidth ? 'left' : 'right');
        }}
        className="flex h-9 min-w-20 items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {value ? (
          <span className="text-lg leading-none">{renderInline(value)}</span>
        ) : (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Smile className="size-4" aria-hidden /> {t('Auswählen')}
          </span>
        )}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>
      {nullable && value && (
        <button
          type="button"
          aria-label={t('Emoji entfernen')}
          title={t('Emoji entfernen')}
          onClick={() => {
            onChange('');
            button.current?.focus();
          }}
          className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
      {side && (
        <Picker
          kind="emoji"
          variables={[]}
          className={side === 'left' ? 'left-0 right-auto max-w-none' : 'max-w-none'}
          onPick={(emoji) => {
            onChange(emoji);
            close();
          }}
          onClose={close}
        />
      )}
    </div>
  );
}
