'use client';
import { MODULE_CONFIG_SCHEMAS, MODULES, t, type ModuleKey } from '@nexora/shared';
import { Alert, Badge, Button, Card, CardContent, cn, useToast } from '@nexora/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Lightbulb,
  ListChecks,
  Lock,
  PartyPopper,
  Power,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { NAV } from '@/components/layout/nav';
import { deepCleanEmbeds } from '@/components/discord/message-editor';
import { ConfirmDialog, LoadingPage, moduleName, PageHeader } from '@/components/modules/page';
import { useGuild, useSettings, type GuildSettingsDTO } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ChoiceField, MissingHelp, type SetupValues } from './fields';
import { sameJson, SETUP, type Existing, type SetupStep } from './modules';

type StepId = 'start' | ModuleKey | 'done';
const CATEGORIES = [...new Set(MODULES.map((m) => m.category))];
/** Gleiche Reihenfolge wie in der Liste, sonst spränge „Weiter“ zwischen den Bereichen hin und her. */
const ORDER: StepId[] = [
  'start',
  ...CATEGORIES.flatMap((c) => MODULES.filter((m) => m.category === c).map((m) => m.key)),
  'done',
];

const navItem = (key: ModuleKey) => NAV.flatMap((s) => s.items).find((i) => i.module === key);
const stepName = (id: StepId) =>
  id === 'start' ? t('Willkommen') : id === 'done' ? t('Fertig') : moduleName(id);

/** Setzt den Fokus nach jedem Schrittwechsel auf die neue Überschrift, nicht aber beim ersten Laden. */
function StepHeading({ children, focus }: { children: React.ReactNode; focus: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const initial = useRef(focus);
  useEffect(() => {
    if (initial.current) ref.current?.focus();
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold tracking-tight outline-none">
      {children}
    </h2>
  );
}

function StepList({
  current,
  enabled,
  onSelect,
}: {
  current: StepId;
  enabled: Record<ModuleKey, boolean>;
  onSelect: (id: StepId) => void;
}) {
  const item = (id: StepId) => {
    const on = id !== 'start' && id !== 'done' && enabled[id];
    const Icon = id === 'start' ? ListChecks : id === 'done' ? PartyPopper : on ? CheckCircle2 : Circle;
    return (
      <li key={id}>
        <button
          type="button"
          onClick={() => onSelect(id)}
          aria-current={id === current ? 'step' : undefined}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors',
            id === current
              ? 'bg-primary/10 font-medium text-foreground'
              : 'text-muted-foreground hover:bg-muted',
          )}
        >
          <Icon className={cn('size-4 shrink-0', on && 'text-emerald-500')} aria-hidden />
          <span className="flex-1">{stepName(id)}</span>
          {on && <span className="sr-only">{t('Aktiv')}</span>}
        </button>
      </li>
    );
  };
  return (
    <div className="space-y-4">
      <ul>{item('start')}</ul>
      {CATEGORIES.map((c) => (
        <div key={c}>
          <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{t(c)}</p>
          <ul>{MODULES.filter((m) => m.category === c).map((m) => item(m.key))}</ul>
        </div>
      ))}
      <ul>{item('done')}</ul>
    </div>
  );
}

function Start({ onNext }: { onNext: () => void }) {
  const { meta } = useGuild();
  const own = meta.roles.filter((r) => !r.managed);
  const roleTooLow = own.length > 0 && !own.some((r) => r.assignable);
  return (
    <>
      <p>
        {t(
          'Schön, dass du da bist! Dieser Assistent geht mit dir alle Funktionen von Yukora durch. Du erfährst, was jede Funktion macht, entscheidest, ob du sie nutzen möchtest, und richtest sie gleich ein.',
        )}
      </p>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>
          {t('Jede Funktion wird einzeln gespeichert. Du kannst jederzeit aufhören und später weitermachen.')}
        </li>
        <li>{t('Du kannst Schritte überspringen oder in der Liste direkt zu einer Funktion springen.')}</li>
        <li>
          {t(
            'Was schon eingerichtet ist, bleibt erhalten. Du findest den Assistenten immer im Menü unter „Allgemein“.',
          )}
        </li>
      </ul>
      {roleTooLow && (
        <Alert variant="warning" title={t('Yukora kann noch keine Rollen vergeben')}>
          {t(
            'Die Rolle von Yukora steht ganz unten. Öffne in Discord die Servereinstellungen → Rollen und ziehe sie über die Rollen, die Yukora vergeben soll. Das brauchst du für Autorollen, Reaction Roles und Level-Belohnungen.',
          )}
        </Alert>
      )}
      <Button onClick={onNext}>
        {t('Los geht’s')} <ArrowRight />
      </Button>
    </>
  );
}

function Done({ settings, onSelect }: { settings: GuildSettingsDTO; onSelect: (id: StepId) => void }) {
  const { guildId } = useGuild();
  const list = (on: boolean) => MODULES.filter((m) => m.key !== 'general' && settings.enabled[m.key] === on);
  const more: [string, string, string][] = [
    ['commands', t('Befehle & Rechte'), t('Lege fest, wer welchen Befehl in welchem Kanal nutzen darf.')],
    [
      'embeds',
      t('Embed Builder'),
      t('Gestalte schöne Nachrichten mit Farbe und Bildern und schicke sie in einen Kanal.'),
    ],
    [
      'import',
      t('Umzug von einem anderen Bot'),
      t('Übernimm Einstellungen, wenn du vorher einen anderen Bot genutzt hast.'),
    ],
    [
      'branding',
      t('Bot-Branding'),
      t('Gib dem Bot auf deinem Server einen eigenen Auftritt (Premium Plus).'),
    ],
    ['premium', t('Premium'), t('Höhere Limits und zusätzliche Funktionen im Überblick.')],
  ];
  return (
    <>
      <p>
        {t(
          'Geschafft! Deine Einstellungen sind gespeichert und sofort aktiv. Probiere am besten gleich in Discord aus, ob alles so läuft, wie du es dir vorstellst.',
        )}
      </p>
      {([true, false] as const).map((on) => (
        <section key={String(on)} className="space-y-2">
          <h3 className="text-sm font-medium">{on ? t('Das nutzt du') : t('Das ist ausgeschaltet')}</h3>
          <div className="flex flex-wrap gap-2">
            {list(on).map((m) => (
              <Button key={m.key} size="sm" variant="outline" onClick={() => onSelect(m.key)}>
                {on ? <CheckCircle2 className="text-emerald-500" /> : <Circle />} {t(m.name)}
              </Button>
            ))}
            {list(on).length === 0 && <p className="text-sm text-muted-foreground">{t('Nichts')}</p>}
          </div>
        </section>
      ))}
      <section className="space-y-2">
        <h3 className="text-sm font-medium">{t('Was es sonst noch gibt')}</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {more.map(([slug, title, text]) => (
            <li key={slug}>
              <Link
                href={`/servers/${guildId}/${slug}`}
                className="block h-full rounded-lg border border-border p-3 transition-colors hover:border-primary/40"
              >
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted-foreground">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Link href={`/servers/${guildId}`} className="inline-block text-sm text-primary hover:underline">
        {t('Zur Übersicht')}
      </Link>
    </>
  );
}

type ZodIssue = NonNullable<
  ReturnType<(typeof MODULE_CONFIG_SCHEMAS)['general']['safeParse']>['error']
>['issues'][number];

/** Eigene Meldungen der Schemas übersetzen, die englischen Standardmeldungen verständlich ersetzen. */
function issueMessage(i: ZodIssue): string {
  if (!/^(Too|Invalid)\b/.test(i.message)) return t(i.message);
  if (i.code === 'too_small' && i.origin === 'string') return t('Ein Textfeld ist noch leer oder zu kurz.');
  if (i.code === 'too_big' && i.origin === 'string')
    return t('Ein Text ist zu lang. Erlaubt sind höchstens {n} Zeichen.', { n: Number(i.maximum) });
  if (i.code === 'too_small' && i.origin === 'number')
    return t('Eine Zahl ist zu klein. Erlaubt ist mindestens {n}.', { n: Number(i.minimum) });
  if (i.code === 'too_big' && i.origin === 'number')
    return t('Eine Zahl ist zu groß. Erlaubt ist höchstens {n}.', { n: Number(i.maximum) });
  return t('Eine Angabe fehlt oder ist ungültig.');
}

interface Created {
  id: string;
  body: string;
  published: boolean;
}

function ModuleSetup({
  module,
  settings,
  existing,
  focus,
  onBack,
  onNext,
  onDirty,
}: {
  module: ModuleKey;
  settings: GuildSettingsDTO;
  existing: Existing[];
  focus: boolean;
  onBack: () => void;
  onNext: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const { guildId, meta } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const def = SETUP[module];
  const enabled = settings.enabled[module];
  const limits = meta.entitlements.limits;
  const locked = def.lockedBy !== undefined && (limits[def.lockedBy] ?? 0) === 0;
  const platformOff = settings.platformDisabled.includes(module);
  const limit = def.create ? (limits[def.create.feature] ?? 0) : -1;
  const full = limit >= 0 && existing.length >= limit;

  // Startwerte nur einmal festhalten: Ein Neuladen im Hintergrund darf Eingaben nicht überschreiben
  const [ctx] = useState(() => ({ configs: settings.configs, existing, roles: meta.roles }));
  const [defaults] = useState<SetupValues>(() => {
    const prepared = def.prepare?.(ctx);
    return structuredClone({
      config: prepared?.config ?? (def.config ? ctx.configs[def.config] : {}),
      extra: { ...prepared?.extra, create: full || existing.length > 0 ? 'no' : 'yes' },
    }) as SetupValues;
  });
  const form = useForm<SetupValues>({ defaultValues: defaults });
  const values = form.watch();
  const [index, setIndex] = useState(-1);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [moved, setMoved] = useState(focus);
  // Bereits angelegte Einträge, damit ein zweiter Versuch nach einem Fehler nichts doppelt anlegt
  const created = useRef(new Map<string, Created>());

  const ask = def.create?.ask?.();
  const steps: SetupStep[] = [
    ...(ask
      ? [
          {
            title: () => ask.question,
            text: () =>
              full
                ? t(
                    'Das Limit deines Tarifs ist erreicht. Vorhandene Einträge kannst du auf der Modulseite ändern.',
                  )
                : ask.none,
            render: () => (
              <>
                {existing.length > 0 && (
                  <Alert variant="info" title={t('Schon eingerichtet')}>
                    {t('Vorhandene Einträge: {n}. Sie bleiben unverändert.', { n: existing.length })}
                  </Alert>
                )}
                {!full && (
                  <ChoiceField
                    name="extra.create"
                    legend={t('Deine Wahl')}
                    choices={[
                      { value: 'yes', label: t('Ja, jetzt anlegen') },
                      { value: 'no', label: t('Nein, nur das Modul einschalten') },
                    ]}
                  />
                )}
              </>
            ),
          },
        ]
      : []),
    ...def.steps,
  ];
  const visible = steps.filter((s) => !s.when || s.when(values));
  const step = index >= 0 ? visible[index] : undefined;
  const last = index === visible.length - 1;

  const dirty = index >= 0 && form.formState.isDirty;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const go = (i: number) => {
    setProblem(null);
    setMoved(true);
    setIndex(i);
  };

  const cleanConfig = (v: SetupValues) => {
    const config = deepCleanEmbeds(v.config);
    return def.clean ? def.clean(config) : config;
  };
  const issueText = (issues: ZodIssue[]) => [...new Set(issues.map(issueMessage))].join(' · ');

  /** Prüft einen Schritt mit demselben Schema wie die API; liefert eine Meldung oder null. */
  const validate = (s: SetupStep, v: SetupValues): string | null => {
    const own = s.check?.(v, ctx);
    if (own) return own;
    if (!def.config || !s.fields) return null;
    const res = MODULE_CONFIG_SCHEMAS[def.config].safeParse(cleanConfig(v));
    const issues = res.success ? [] : res.error.issues.filter((i) => s.fields!.includes(String(i.path[0])));
    return issues.length ? issueText(issues) : null;
  };

  const setEnabled = async (on: boolean) => {
    if (settings.enabled[module] !== on)
      await api(`/guilds/${guildId}/modules/${module}/enabled`, { method: 'PATCH', body: { enabled: on } });
  };
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] }),
      ...(def.create ? [qc.invalidateQueries({ queryKey: ['guild', guildId, def.create.path] })] : []),
    ]);

  const turnOff = async () => {
    setBusy('no');
    setProblem(null);
    try {
      await setEnabled(false);
      await refresh();
      if (enabled) toast.success(t('{v} ist ausgeschaltet', { v: moduleName(module) }));
      onNext();
    } catch (e) {
      setProblem(errorMessage(e));
      setBusy(null);
    }
  };

  const save = async () => {
    const v = form.getValues();
    // Alle Schritte prüfen: Über „Zurück“ kann ein früherer wieder unvollständig geworden sein
    for (const [i, s] of visible.entries()) {
      const p = validate(s, v);
      if (p) {
        if (i !== index) go(i);
        return setProblem(p);
      }
    }
    let config: unknown;
    if (def.config) {
      const res = MODULE_CONFIG_SCHEMAS[def.config].safeParse(cleanConfig(v));
      if (!res.success) return setProblem(issueText(res.error.issues));
      config = res.data;
    }
    const create = def.create;
    const wanted =
      create && (!create.ask || v.extra.create === 'yes')
        ? create.build(v, { ...ctx, roles: meta.roles })
        : [];
    if (limit >= 0 && ctx.existing.length + wanted.length > limit)
      return setProblem(
        t('Dein Tarif erlaubt {limit} Einträge, {n} gibt es schon. Wähle weniger aus.', {
          limit,
          n: ctx.existing.length,
        }),
      );
    const entries: { key: string; body: unknown }[] = [];
    for (const e of wanted) {
      const res = create!.schema.safeParse(e.body);
      if (!res.success) return setProblem(issueText(res.error.issues));
      entries.push({ key: e.key, body: res.data });
    }

    setBusy('yes');
    setProblem(null);
    try {
      if (def.config && !sameJson(config, settings.configs[def.config]))
        await api(`/guilds/${guildId}/modules/${def.config}`, { method: 'PUT', body: { config } });
      for (const e of entries) {
        const url = `/guilds/${guildId}${create!.path}`;
        const body = JSON.stringify(e.body);
        const before = created.current.get(e.key);
        let entry = before;
        if (!entry) {
          const row = await api<{ id: string }>(url, { method: 'POST', body: e.body });
          entry = { id: row.id, body, published: false };
        } else if (entry.body !== body) {
          await api(`${url}/${entry.id}`, { method: 'PUT', body: e.body });
          entry = { id: entry.id, body, published: false };
        }
        created.current.set(e.key, entry);
        if (create!.publish && !entry.published) {
          await api(`${url}/${entry.id}/publish`, { method: 'POST', body: {} });
          created.current.set(e.key, { ...entry, published: true });
        }
      }
      await setEnabled(true);
      await refresh();
      toast.success(
        module === 'general'
          ? t('Gespeichert')
          : t('{v} ist eingerichtet und aktiv', { v: moduleName(module) }),
      );
      onNext();
    } catch (e) {
      // Teilweise Gespeichertes neu laden, damit die Anzeige stimmt; auf dem Schritt bleiben
      void refresh();
      setProblem(errorMessage(e));
      setBusy(null);
    }
  };

  const next = () => {
    if (!step) return visible.length ? go(0) : void save();
    if (last) return void save();
    const p = validate(step, form.getValues());
    if (p) setProblem(p);
    else go(index + 1);
  };

  const link = navItem(module);
  const error = problem && (
    <Alert variant="error" title={t('Das hat noch nicht geklappt')}>
      {problem}
    </Alert>
  );

  if (!step)
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <StepHeading key="ask" focus={moved}>
            {moduleName(module)}
          </StepHeading>
          {module !== 'general' && (
            <Badge variant={enabled ? 'success' : 'secondary'}>{enabled ? t('Aktiv') : t('Inaktiv')}</Badge>
          )}
        </div>
        <p>{def.about()}</p>
        <div className="flex gap-3 rounded-lg bg-muted p-3 text-sm">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
          <div className="space-y-1.5">
            <p>
              <span className="font-medium">{t('Beispiel:')}</span> {def.example()}
            </p>
            {def.needs && (
              <p>
                <span className="font-medium">{t('Das brauchst du:')}</span> {def.needs()}
              </p>
            )}
          </div>
        </div>
        {locked && (
          <Alert variant="info" title={t('In deinem Tarif nicht enthalten')}>
            {t('Diese Funktion gehört zu Premium. Du kannst sie jetzt überspringen und später einrichten.')}{' '}
            <Link href={`/servers/${guildId}/premium`} className="underline">
              {t('Premium ansehen')}
            </Link>
          </Alert>
        )}
        {platformOff && (
          <Alert variant="warning" title={t('Vorübergehend deaktiviert')}>
            {t('Der Betreiber hat diese Funktion gerade abgeschaltet. Schau später noch einmal vorbei.')}
          </Alert>
        )}
        {error}
        {module === 'general' ? (
          <Button onClick={next}>
            {t('Einrichten')} <ArrowRight />
          </Button>
        ) : (
          <div className="space-y-3">
            <p className="font-medium">{t('Möchtest du diese Funktion nutzen?')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={next}
                disabled={locked || platformOff || busy !== null}
                loading={busy === 'yes'}
              >
                {locked ? <Lock /> : <Check />} {t('Ja, nutzen')}
              </Button>
              <Button
                variant="outline"
                onClick={() => void turnOff()}
                disabled={busy !== null}
                loading={busy === 'no'}
              >
                {enabled ? <Power /> : null} {enabled ? t('Nein, ausschalten') : t('Nein, nicht nutzen')}
              </Button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <Button variant="ghost" onClick={onBack} disabled={busy !== null}>
            <ArrowLeft /> {t('Zurück')}
          </Button>
          <Button variant="ghost" onClick={onNext} disabled={busy !== null}>
            {enabled ? t('So lassen und weiter') : t('Später entscheiden')} <ArrowRight />
          </Button>
        </div>
      </>
    );

  return (
    <FormProvider {...form}>
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) next();
        }}
      >
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {t('{module}: Schritt {n} von {total}', {
              module: moduleName(module),
              n: index + 1,
              total: visible.length,
            })}
          </p>
          <StepHeading key={index} focus>
            {step.title()}
          </StepHeading>
        </div>
        <p className="text-sm text-muted-foreground">{step.text()}</p>
        <div key={`fields-${index}`} className="space-y-4">
          {step.render()}
        </div>
        <MissingHelp />
        {error}
        {last && link && (
          <p className="text-xs text-muted-foreground">
            {t('Alle weiteren Einstellungen findest du später im Menü unter „{v}“.', { v: t(link.label) })}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <Button variant="ghost" onClick={() => go(index - 1)} disabled={busy !== null}>
            <ArrowLeft /> {t('Zurück')}
          </Button>
          <Button type="submit" loading={busy === 'yes'} disabled={busy !== null}>
            {!last ? t('Weiter') : module === 'general' ? t('Speichern') : t('Speichern und aktivieren')}{' '}
            {last ? <Check /> : <ArrowRight />}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

/** Lädt vorhandene Einträge, bevor der Schritt beginnt – sonst würden Vorlagen doppelt vorgeschlagen. */
function ModuleLoader(props: Omit<Parameters<typeof ModuleSetup>[0], 'existing'>) {
  const { guildId } = useGuild();
  const path = SETUP[props.module].create?.path;
  const q = useQuery({
    queryKey: ['guild', guildId, path],
    queryFn: () => api<Existing[]>(`/guilds/${guildId}${path}`),
    enabled: path !== undefined,
    refetchOnMount: 'always',
  });
  if (path && q.isError && !q.data)
    return (
      <Alert variant="error" title={t('Einträge konnten nicht geladen werden')}>
        {errorMessage(q.error)}
      </Alert>
    );
  // Auf frische Daten warten: Im Zwischenspeicher können gerade angelegte Einträge noch fehlen
  if (path && !q.isFetchedAfterMount) return <LoadingPage />;
  return <ModuleSetup {...props} existing={q.data ?? []} />;
}

function Wizard() {
  const { guildId } = useGuild();
  const router = useRouter();
  const params = useSearchParams();
  const settings = useSettings();
  const [dirty, setDirty] = useState(false);
  const [target, setTarget] = useState<StepId | null>(null);
  const [moved, setMoved] = useState(false);
  const raw = params.get('step') as StepId | null;
  const current: StepId = raw && ORDER.includes(raw) ? raw : 'start';
  const index = ORDER.indexOf(current);

  const open = (id: StepId) => {
    setMoved(true);
    setTarget(null);
    router.push(`/servers/${guildId}/setup${id === 'start' ? '' : `?step=${id}`}`);
  };
  const select = (id: StepId) => {
    if (id === current) return;
    if (dirty) setTarget(id);
    else open(id);
  };

  if (settings.isPending) return <LoadingPage />;
  // Nur ohne Daten abbrechen: Ein fehlgeschlagenes Neuladen darf laufende Eingaben nicht verwerfen
  if (!settings.data) return <Alert variant="error" title={t('Konfiguration konnte nicht geladen werden')} />;

  const progress = t('{n} von {total}', { n: index + 1, total: ORDER.length });
  const list = <StepList current={current} enabled={settings.data.enabled} onSelect={select} />;
  return (
    <>
      <PageHeader
        title={t('Einrichtungsassistent')}
        description={t('Schritt für Schritt durch alle Funktionen. Du kannst jederzeit zurückkommen.')}
      />
      <div className="mb-6 space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{stepName(current)}</span>
          <span>{progress}</span>
        </div>
        <div
          role="progressbar"
          aria-label={t('Fortschritt')}
          aria-valuemin={1}
          aria-valuemax={ORDER.length}
          aria-valuenow={index + 1}
          aria-valuetext={progress}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${((index + 1) / ORDER.length) * 100}%` }}
          />
        </div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={t('Schritte der Einrichtung')} className="hidden lg:block">
          {list}
        </nav>
        <details key={current} className="rounded-lg border border-border lg:hidden">
          <summary className="cursor-pointer p-3 text-sm font-medium">{t('Alle Schritte anzeigen')}</summary>
          <nav aria-label={t('Schritte der Einrichtung')} className="border-t border-border p-2">
            {list}
          </nav>
        </details>
        <Card>
          <CardContent className="space-y-5 p-6">
            {current === 'start' || current === 'done' ? (
              <>
                <StepHeading key={current} focus={moved}>
                  {current === 'start' ? t('Willkommen bei Yukora') : t('Alles eingerichtet')}
                </StepHeading>
                {current === 'start' ? (
                  <Start onNext={() => open(ORDER[1]!)} />
                ) : (
                  <Done settings={settings.data} onSelect={open} />
                )}
              </>
            ) : (
              <ModuleLoader
                key={current}
                module={current}
                settings={settings.data}
                focus={moved}
                onBack={() => open(ORDER[index - 1]!)}
                onNext={() => open(ORDER[index + 1]!)}
                onDirty={setDirty}
              />
            )}
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={t('Eingaben verwerfen?')}
        description={t('Deine Eingaben in diesem Schritt sind noch nicht gespeichert.')}
        confirmLabel={t('Verwerfen')}
        onConfirm={() => target && open(target)}
      />
    </>
  );
}

export function SetupPage() {
  return (
    <Suspense fallback={<LoadingPage />}>
      <Wizard />
    </Suspense>
  );
}

/** Einstieg auf der Übersicht: groß, solange noch nichts Eigenes eingerichtet ist, danach nur ein Link. */
export function SetupBanner() {
  const { guildId } = useGuild();
  const settings = useSettings();
  if (!settings.data) return null;
  const fresh = MODULES.every((m) => settings.data.enabled[m.key] === m.defaultEnabled);
  const href = `/servers/${guildId}/setup`;
  if (!fresh)
    return (
      <Link href={href} className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
        <ListChecks className="size-4" aria-hidden /> {t('Einrichtungsassistent öffnen')}
      </Link>
    );
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="flex flex-wrap items-center gap-4 p-5">
        <ListChecks className="size-8 text-primary" aria-hidden />
        <div className="min-w-56 flex-1">
          <p className="font-medium">{t('Neu hier? Richte Yukora Schritt für Schritt ein')}</p>
          <p className="text-sm text-muted-foreground">
            {t('Der Assistent erklärt jede Funktion und hilft dir bei allen Einstellungen.')}
          </p>
        </div>
        <Link
          href={href}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          {t('Einrichtung starten')}
        </Link>
      </CardContent>
    </Card>
  );
}
