'use client';
import { t, embedSchema, messageTemplateSchema, type EmbedData, type MessageTemplate } from '@nexora/shared';
import { Alert, Button, Checkbox, Input, Label, Switch, Tabs, Textarea } from '@nexora/ui';
import { ArrowDown, ArrowUp, Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useGuild } from '@/hooks/use-guild';
import { MessagePreview } from './message-preview';

const EMPTY_EMBED: EmbedData = { fields: [], timestamp: false };

function Counter({ value, max }: { value: string | undefined; max: number }) {
  const n = value?.length ?? 0;
  return (
    <span className={`text-[11px] ${n > max ? 'text-destructive' : 'text-muted-foreground'}`}>
      {n}/{max}
    </span>
  );
}

/** Entfernt leere optionale Felder, damit die API-Validierung nicht an leeren Strings scheitert. */
export function cleanEmbed(e: EmbedData): EmbedData {
  const s = (v?: string) => (v && v.trim() ? v : undefined);
  return {
    title: s(e.title),
    description: s(e.description),
    url: s(e.url),
    color: s(e.color),
    timestamp: e.timestamp ?? false,
    author:
      e.author && s(e.author.name)
        ? { name: e.author.name, url: s(e.author.url), iconUrl: s(e.author.iconUrl) }
        : undefined,
    footer: e.footer && s(e.footer.text) ? { text: e.footer.text, iconUrl: s(e.footer.iconUrl) } : undefined,
    thumbnailUrl: s(e.thumbnailUrl),
    imageUrl: s(e.imageUrl),
    fields: (e.fields ?? []).filter((f) => f.name.trim() && f.value.trim()),
  };
}

/** Bereinigt rekursiv alle Embeds in einem Konfigurationsobjekt (vor der Validierung/Übertragung). */
export function deepCleanEmbeds<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => deepCleanEmbeds(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = k === 'embed' && v && typeof v === 'object' ? cleanEmbed(v as EmbedData) : deepCleanEmbeds(v);
    }
    return out as T;
  }
  return value;
}

export function cleanMessage(m: Partial<MessageTemplate> | undefined): MessageTemplate {
  return { content: m?.content ?? '', embed: m?.embed ? cleanEmbed(m.embed) : undefined };
}

export function EmbedEditor({ value, onChange }: { value: EmbedData; onChange: (e: EmbedData) => void }) {
  const set = <K extends keyof EmbedData>(k: K, v: EmbedData[K]) => onChange({ ...value, [k]: v });
  const fields = value.fields ?? [];
  const setField = (i: number, patch: Partial<EmbedData['fields'][number]>) =>
    set(
      'fields',
      fields.map((f, j) => (j === i ? { ...f, ...patch } : f)),
    );
  const move = (i: number, d: number) => {
    const next = [...fields];
    const [f] = next.splice(i, 1);
    next.splice(i + d, 0, f!);
    set('fields', next);
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1">
          <div className="flex justify-between">
            <Label>{t('Titel')}</Label>
            <Counter value={value.title} max={256} />
          </div>
          <Input value={value.title ?? ''} onChange={(e) => set('title', e.target.value)} maxLength={256} />
        </div>
        <div className="space-y-1">
          <Label>{t('Farbe')}</Label>
          <div className="flex gap-2">
            <input
              type="color"
              aria-label={t('Farbe wählen')}
              value={value.color ?? '#6366f1'}
              onChange={(e) => set('color', e.target.value)}
              className="h-9 w-12 cursor-pointer rounded border border-input bg-transparent"
            />
            <Input
              value={value.color ?? ''}
              onChange={(e) => set('color', e.target.value)}
              placeholder="#6366f1"
              className="w-28"
            />
          </div>
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between">
          <Label>{t('Beschreibung')}</Label>
          <Counter value={value.description} max={4096} />
        </div>
        <Textarea
          value={value.description ?? ''}
          onChange={(e) => set('description', e.target.value)}
          rows={5}
          maxLength={4096}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>{t('Titel-Link')}</Label>
          <Input
            value={value.url ?? ''}
            onChange={(e) => set('url', e.target.value)}
            placeholder="https://…"
          />
        </div>
        <div className="space-y-1">
          <Label>{t('Autor')}</Label>
          <Input
            value={value.author?.name ?? ''}
            onChange={(e) => set('author', { ...value.author, name: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label>{t('Autor-Icon-URL')}</Label>
          <Input
            value={value.author?.iconUrl ?? ''}
            onChange={(e) =>
              set('author', { name: value.author?.name ?? '', ...value.author, iconUrl: e.target.value })
            }
            placeholder="https://…"
          />
        </div>
        <div className="space-y-1">
          <Label>{t('Thumbnail-URL')}</Label>
          <Input
            value={value.thumbnailUrl ?? ''}
            onChange={(e) => set('thumbnailUrl', e.target.value)}
            placeholder="https://…"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label>{t('Bild-URL')}</Label>
          <Input
            value={value.imageUrl ?? ''}
            onChange={(e) => set('imageUrl', e.target.value)}
            placeholder="https://…"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <Label>{t('Footer')}</Label>
            <Counter value={value.footer?.text} max={2048} />
          </div>
          <Input
            value={value.footer?.text ?? ''}
            onChange={(e) => set('footer', { ...value.footer, text: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label>{t('Footer-Icon-URL')}</Label>
          <Input
            value={value.footer?.iconUrl ?? ''}
            onChange={(e) =>
              set('footer', { text: value.footer?.text ?? '', ...value.footer, iconUrl: e.target.value })
            }
            placeholder="https://…"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={value.timestamp ?? false} onCheckedChange={(v) => set('timestamp', v)} />{' '}
        {t('Zeitstempel anzeigen')}
      </label>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>{t('Felder ({count}/25)', { count: fields.length })}</Label>
          <Button
            size="sm"
            variant="outline"
            disabled={fields.length >= 25}
            onClick={() => set('fields', [...fields, { name: '', value: '', inline: false }])}
          >
            <Plus /> {t('Feld')}
          </Button>
        </div>
        {fields.map((f, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex gap-2">
              <Input
                value={f.name}
                onChange={(e) => setField(i, { name: e.target.value })}
                placeholder={t('Name')}
                maxLength={256}
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Nach oben')}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Nach unten')}
                disabled={i === fields.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Feld löschen')}
                onClick={() =>
                  set(
                    'fields',
                    fields.filter((_, j) => j !== i),
                  )
                }
              >
                <Trash2 />
              </Button>
            </div>
            <Textarea
              value={f.value}
              onChange={(e) => setField(i, { value: e.target.value })}
              placeholder={t('Wert')}
              rows={2}
              maxLength={1024}
            />
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={f.inline} onChange={(e) => setField(i, { inline: e.target.checked })} />{' '}
              {t('Inline')}
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Vollständiger Nachrichteneditor: Text, Embed, JSON-Import/Export und Live-Vorschau. */
export function MessageEditor({
  value,
  onChange,
  allowEmbed = true,
  hint,
}: {
  value: Partial<MessageTemplate> | undefined;
  onChange: (m: MessageTemplate) => void;
  allowEmbed?: boolean;
  hint?: React.ReactNode;
}) {
  const { meta } = useGuild();
  const [tab, setTab] = useState<'text' | 'embed' | 'json'>('text');
  const [json, setJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const msg: MessageTemplate = { content: value?.content ?? '', embed: value?.embed };
  const exportJson = () => JSON.stringify(cleanMessage(msg), null, 2);
  const totalEmbed = msg.embed
    ? (msg.embed.title?.length ?? 0) +
      (msg.embed.description?.length ?? 0) +
      (msg.embed.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0) +
      (msg.embed.footer?.text.length ?? 0) +
      (msg.embed.author?.name.length ?? 0)
    : 0;

  const importJson = () => {
    try {
      const raw = JSON.parse(json) as unknown;
      // Unterstützt sowohl das eigene Format als auch {content, embeds:[…]}
      const obj = raw as { content?: string; embed?: unknown; embeds?: unknown[] };
      const candidate = { content: obj.content ?? '', embed: obj.embed ?? obj.embeds?.[0] };
      if (candidate.embed && typeof candidate.embed === 'object') {
        const e = candidate.embed as Record<string, unknown>;
        // Discord-API-Format (color als Zahl, image.url …) umwandeln
        if (typeof e.color === 'number') e.color = `#${e.color.toString(16).padStart(6, '0')}`;
        if (e.image && typeof e.image === 'object') e.imageUrl = (e.image as { url?: string }).url;
        if (e.thumbnail && typeof e.thumbnail === 'object')
          e.thumbnailUrl = (e.thumbnail as { url?: string }).url;
        if (e.author && typeof e.author === 'object' && 'icon_url' in e.author)
          (e.author as Record<string, unknown>).iconUrl = (e.author as Record<string, unknown>).icon_url;
        if (e.footer && typeof e.footer === 'object' && 'icon_url' in e.footer)
          (e.footer as Record<string, unknown>).iconUrl = (e.footer as Record<string, unknown>).icon_url;
        if (typeof e.timestamp === 'string') e.timestamp = true;
        delete e.image;
        delete e.thumbnail;
      }
      const parsed = messageTemplateSchema.safeParse(candidate);
      if (!parsed.success) {
        setJsonError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
        return;
      }
      onChange(parsed.data);
      setJsonError(null);
      setTab('text');
    } catch {
      setJsonError(t('Kein gültiges JSON'));
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-3">
        <Tabs
          value={tab}
          onChange={(item) => {
            if (item === 'json') setJson(exportJson());
            setTab(item);
          }}
          items={[
            { value: 'text', label: t('Text') },
            ...(allowEmbed ? [{ value: 'embed' as const, label: t('Embed') }] : []),
            { value: 'json', label: 'JSON' },
          ]}
        />
        {tab === 'text' && (
          <div className="space-y-1">
            <div className="flex justify-between">
              <Label>{t('Nachricht')}</Label>
              <Counter value={msg.content} max={2000} />
            </div>
            <Textarea
              value={msg.content}
              onChange={(e) => onChange({ ...msg, content: e.target.value })}
              rows={6}
              maxLength={2000}
              placeholder={t('Willkommen {user(mention)} auf {server(name)}!')}
            />
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
        )}
        {tab === 'embed' && allowEmbed && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={Boolean(msg.embed)}
                onCheckedChange={(v) =>
                  onChange({ ...msg, embed: v ? { ...EMPTY_EMBED, color: '#6366f1' } : undefined })
                }
              />{' '}
              {t('Embed verwenden')}
            </label>
            {msg.embed && (
              <>
                <EmbedEditor value={msg.embed} onChange={(embed) => onChange({ ...msg, embed })} />
                <p className={`text-xs ${totalEmbed > 6000 ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {t('Embed gesamt: {totalEmbed}/6000 Zeichen', { totalEmbed })}
                </p>
              </>
            )}
          </div>
        )}
        {tab === 'json' && (
          <div className="space-y-2">
            <Textarea
              value={json}
              onChange={(e) => setJson(e.target.value)}
              rows={14}
              className="font-mono text-xs"
              spellCheck={false}
            />
            {jsonError && <Alert variant="error">{jsonError}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={importJson}>
                <Upload /> {t('Importieren')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(exportJson())}>
                <Copy /> {t('Kopieren')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const blob = new Blob([exportJson()], { type: 'application/json' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = 'nachricht.json';
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                <Download /> {t('Herunterladen')}
              </Button>
            </div>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label>{t('Vorschau')}</Label>
        <MessagePreview message={msg} guildName={meta.guild.name} />
        {msg.embed && !embedSchema.safeParse(cleanEmbed(msg.embed)).success && (
          <Alert variant="warning">{t('Das Embed enthält ungültige Werte (z. B. URL oder Farbe).')}</Alert>
        )}
      </div>
    </div>
  );
}
