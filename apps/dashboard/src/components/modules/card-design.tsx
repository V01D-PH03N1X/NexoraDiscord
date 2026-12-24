'use client';
import {
  CARD_BACKGROUNDS,
  CARD_IMAGE_MAX_BYTES,
  CARD_PRESETS,
  CARD_SIZE,
  drawRankCard,
  drawWelcomeCard,
  intlLocale,
  t,
  type CardBackground,
  type CardContext,
  type CardKind,
  type CardLook,
} from '@nexora/shared';
import { Alert, Button, Input, cn, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Field } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { API_BASE, ApiRequestError, api, errorMessage } from '@/lib/api';

const MAX_FILE = 10 * 1024 * 1024;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t('Datei konnte nicht gelesen werden')));
    img.src = src;
  });

/** Schneidet ein Bild mittig auf die Kartengröße zu und verkleinert es, bis es unter die Grenze passt. */
async function toCardImage(file: File, kind: CardKind): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(t('Nur PNG, JPEG oder WebP'));
  if (file.size > MAX_FILE) throw new Error(t('Bild zu groß (max. 10 MB)'));
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const { width, height } = CARD_SIZE[kind];
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    for (const quality of [0.88, 0.75, 0.6]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length * 0.75 <= CARD_IMAGE_MAX_BYTES) return data;
    }
    throw new Error(t('Bild zu groß (max. 1 MB)'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function useCardImage(kind: CardKind) {
  const { guildId } = useGuild();
  const path = `/guilds/${guildId}/cards/${kind}/image`;
  const key = ['guild', guildId, 'card-image', kind];
  const image = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await fetch(`${API_BASE}${path}`, { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 404) return null;
      if (!res.ok) throw new ApiRequestError(res.status, 'ERROR', t('Bild konnte nicht geladen werden'));
      const url = URL.createObjectURL(await res.blob());
      try {
        return await loadImage(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    staleTime: Infinity,
  });
  return { path, key, image };
}

function Preview({
  kind,
  background,
  accent,
  image,
  headline,
  subline,
}: {
  kind: CardKind;
  background: CardBackground;
  accent: string | null;
  image: HTMLImageElement | null;
  headline?: string;
  subline?: string;
}) {
  const { meta } = useGuild();
  const ref = useRef<HTMLCanvasElement>(null);
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    void document.fonts.ready.then(() => setFonts(true));
  }, []);
  const { width, height } = CARD_SIZE[kind];
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d') as CardContext | null | undefined;
    if (!canvas || !ctx) return;
    canvas.width = width; // leert die Zeichenfläche
    const look: CardLook = {
      background,
      accent: accent && /^#[0-9a-f]{6}$/i.test(accent) ? accent : null,
      image,
      avatar: null,
      font: () => 'Inter, system-ui, sans-serif',
    };
    if (kind === 'rank')
      drawRankCard(ctx, look, {
        name: 'Alex',
        rank: 3,
        level: 12,
        current: 1840,
        needed: 2600,
        locale: intlLocale(),
      });
    else {
      const members = (meta.guild as { memberCount?: number }).memberCount ?? 128;
      const fill = (text = '') =>
        text
          .replaceAll('{user(name)}', 'Alex')
          .replaceAll('{server(name)}', meta.guild.name)
          .replaceAll('{membercount}', String(members));
      drawWelcomeCard(ctx, look, {
        name: 'Alex',
        headline: fill(t(headline ?? '')),
        subline: fill(t(subline ?? '')),
      });
    }
  }, [kind, background, accent, image, headline, subline, meta, width, fonts]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role="img"
      aria-label={kind === 'rank' ? t('Vorschau der Rangkarte') : t('Vorschau der Willkommenskarte')}
      className="w-full max-w-2xl"
    />
  );
}

const presetStyle = (b: CardBackground) =>
  b === 'image'
    ? undefined
    : { background: `linear-gradient(135deg, ${CARD_PRESETS[b].from}, ${CARD_PRESETS[b].to})` };

/** Hintergrund, Akzentfarbe und Texte einer Karte mit Live-Vorschau. */
export function CardDesign({
  control,
  watch,
  name,
  kind,
}: {
  control: object;
  watch: (name: string) => unknown;
  name: string;
  kind: CardKind;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ctl = control as Control<any>;
  const { guildId, meta } = useGuild();
  const id = useId();
  const qc = useQueryClient();
  const toast = useToast();
  const { path, key, image } = useCardImage(kind);
  const allowed = meta.entitlements.features['cards.image'] ?? false;
  const background = (watch(`${name}.background`) as CardBackground | undefined) ?? 'aurora';
  const accent = (watch(`${name}.accent`) as string | null | undefined) ?? null;
  const upload = useMutation({
    mutationFn: async (file: File) =>
      api(path, { method: 'PUT', body: { image: await toCardImage(file, kind) } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      toast.success(t('Bild gespeichert'));
    },
    onError: (e) => toast.error(t('Bild nicht gespeichert'), errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => api(path, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      toast.success(t('Bild entfernt'));
    },
    onError: (e) => toast.error(t('Bild nicht entfernt'), errorMessage(e)),
  });
  return (
    <div className="space-y-4">
      <Preview
        kind={kind}
        background={background === 'image' && !allowed ? 'aurora' : background}
        accent={accent}
        image={image.data ?? null}
        headline={watch(`${name}.headline`) as string | undefined}
        subline={watch(`${name}.subline`) as string | undefined}
      />
      <Controller
        control={ctl}
        name={`${name}.background`}
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t('Hintergrund')}</legend>
            <div className="flex flex-wrap gap-2">
              {CARD_BACKGROUNDS.map((b) => (
                <label
                  key={b}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    background === b ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted',
                    b === 'image' && !allowed && 'cursor-not-allowed text-muted-foreground',
                  )}
                >
                  <input
                    type="radio"
                    name={id}
                    className="sr-only"
                    checked={background === b}
                    disabled={b === 'image' && !allowed}
                    onChange={() => field.onChange(b)}
                  />
                  {b === 'image' ? (
                    <ImagePlus className="size-4" aria-hidden />
                  ) : (
                    <span className="size-4 rounded-full" style={presetStyle(b)} aria-hidden />
                  )}
                  {b === 'image' ? t('Eigenes Bild (Premium)') : t(CARD_PRESETS[b].label)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      />
      {!allowed && (
        <p className="text-xs text-muted-foreground">
          {t('Mit Premium lädst du ein eigenes Hintergrundbild hoch.')}{' '}
          <Link href={`/servers/${guildId}/premium`} className="text-primary underline">
            {t('Premium ansehen')}
          </Link>
        </p>
      )}
      {background === 'image' && allowed && (
        <div className="space-y-2">
          {image.isSuccess && !image.data && (
            <Alert variant="info">{t('Lade ein Bild hoch. Bis dahin gilt die Vorlage „Polarlicht“.')}</Alert>
          )}
          {image.isError && <Alert variant="error">{errorMessage(image.error)}</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <ImagePlus className="size-4" aria-hidden />
              {upload.isPending ? t('Lädt …') : t('Bild hochladen')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={upload.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) upload.mutate(file);
                }}
              />
            </label>
            {image.data && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                loading={remove.isPending}
                onClick={() => remove.mutate()}
              >
                <Trash2 /> {t('Bild entfernen')}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              'Am besten {width} × {height} Pixel. Andere Größen schneiden wir mittig zu. Das Bild gilt sofort.',
              {
                width: CARD_SIZE[kind].width,
                height: CARD_SIZE[kind].height,
              },
            )}
          </p>
        </div>
      )}
      <Controller
        control={ctl}
        name={`${name}.accent`}
        render={({ field }) => (
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t('Akzentfarbe')}>
              <input
                type="color"
                value={field.value ?? CARD_PRESETS[background === 'image' ? 'aurora' : background].accent}
                onChange={(e) => field.onChange(e.target.value)}
                className="block h-9 w-14 cursor-pointer rounded border border-input bg-transparent"
              />
            </Field>
            {field.value && (
              <Button type="button" size="sm" variant="ghost" onClick={() => field.onChange(null)}>
                {t('Farbe der Vorlage nutzen')}
              </Button>
            )}
          </div>
        )}
      />
      {kind === 'welcome' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ['headline', t('Überschrift')],
              ['subline', t('Zeile unter dem Namen')],
            ] as const
          ).map(([part, label]) => (
            <Controller
              key={part}
              control={ctl}
              name={`${name}.${part}`}
              render={({ field }) => (
                <Field label={label} description="{user(name)}, {server(name)}, {membercount}">
                  <Input value={field.value ?? ''} onChange={field.onChange} maxLength={100} />
                </Field>
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
