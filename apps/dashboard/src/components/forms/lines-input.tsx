'use client';
import { t } from '@nexora/shared';
import { Textarea } from '@nexora/ui';
import { useState } from 'react';

const parse = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Liste als mehrzeiliges Textfeld: ein Eintrag pro Zeile. */
export function LinesInput({
  value,
  onChange,
  maxLength,
  rows = 6,
  placeholder,
  ...a11y
}: {
  value: string[] | undefined;
  onChange: (v: string[]) => void;
  /** Höchstlänge eines Eintrags. */
  maxLength: number;
  rows?: number;
  placeholder?: string;
  id?: string;
  'aria-describedby'?: string;
}) {
  const list = value ?? [];
  const [text, setText] = useState(() => list.join('\n'));
  // Von außen geändert (verworfen, neu geladen). Beim Tippen bleiben Leerzeilen und Leerzeichen stehen.
  if (parse(text).join('\n') !== list.join('\n')) setText(list.join('\n'));
  const tooLong = list.findIndex((l) => l.length > maxLength);
  return (
    <div className="space-y-1.5">
      <Textarea
        {...a11y}
        rows={rows}
        value={text}
        placeholder={placeholder}
        aria-invalid={tooLong >= 0 || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parse(e.target.value));
        }}
      />
      {tooLong >= 0 && (
        <p role="alert" className="text-xs text-destructive">
          {t('Eintrag {n} ist zu lang. Erlaubt sind {max} Zeichen.', { n: tooLong + 1, max: maxLength })}
        </p>
      )}
    </div>
  );
}
