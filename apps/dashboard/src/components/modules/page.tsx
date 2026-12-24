'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  t,
  MODULE_COMMANDS,
  MODULE_CONFIG_SCHEMAS,
  MODULES,
  type ConfigurableModule,
  type ModuleConfigs,
  type ModuleKey,
  type PlanTier,
} from '@nexora/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  Skeleton,
  Switch,
} from '@nexora/ui';
import { Crown, RotateCcw, Save } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { TIER_LABEL, TIER_RANK } from '@/components/layout/nav';
import { deepCleanEmbeds } from '@/components/discord/message-editor';
import { useGuild, useSaveModule, useSettings, useToggleModule } from '@/hooks/use-guild';

export function PageHeader({
  title,
  description,
  module,
  actions,
}: {
  title: string;
  description?: string;
  module?: ModuleKey;
  actions?: React.ReactNode;
}) {
  const settings = useSettings();
  const toggle = useToggleModule();
  const enabled = module ? settings.data?.enabled[module] : undefined;
  const commands = (module && MODULE_COMMANDS[module]) ?? [];
  const platformOff = module ? (settings.data?.platformDisabled ?? []).includes(module) : false;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {module && enabled !== undefined && (
              <Badge variant={enabled ? 'success' : 'secondary'}>{enabled ? t('Aktiv') : t('Inaktiv')}</Badge>
            )}
          </div>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex items-center gap-3">
          {actions}
          {module && module !== 'general' && enabled !== undefined && (
            <label className="flex items-center gap-2 text-sm">
              {t('Modul aktiv')}
              <Switch
                checked={enabled}
                onCheckedChange={(v) => toggle.mutate({ module, enabled: v })}
                disabled={toggle.isPending || platformOff}
                aria-label={t('Modul aktivieren')}
              />
            </label>
          )}
        </div>
      </div>
      {module && module !== 'general' && enabled === false && !platformOff && (
        <Alert variant="warning" title={t('Dieses Modul ist ausgeschaltet')} className="mb-6">
          <p>
            {commands.length > 0
              ? t('Diese Befehle antworten erst, wenn du es einschaltest: {v}', {
                  v: commands.map((c) => `/${c}`).join(', '),
                })
              : t('Deine Einstellungen wirken erst, wenn du es einschaltest.')}
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-3"
            loading={toggle.isPending}
            onClick={() => toggle.mutate({ module, enabled: true })}
          >
            {t('Jetzt einschalten')}
          </Button>
        </Alert>
      )}
      {platformOff && (
        <Alert variant="warning" title={t('Vorübergehend deaktiviert')} className="mb-6">
          {t(
            'Dieses Modul wurde vom Betreiber vorübergehend abgeschaltet (z. B. wegen einer Störung). Deine Einstellungen bleiben erhalten und gelten wieder, sobald es freigegeben ist.',
          )}
        </Alert>
      )}
    </>
  );
}

export function Section({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function LoadingPage() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

/** Formular für eine Modulkonfiguration mit Validierung (gleiches Zod-Schema wie die API) und Speicherleiste. */
export function ModuleConfigForm<M extends ConfigurableModule>({
  module,
  children,
}: {
  module: M;
  children: (form: UseFormReturn<ModuleConfigs[M]>) => React.ReactNode;
}) {
  const settings = useSettings();
  const save = useSaveModule(module);
  const form = useForm<ModuleConfigs[M]>({
    // Embeds werden vor der Validierung bereinigt (leere optionale Felder entfernen)
    /* eslint-disable @typescript-eslint/no-explicit-any */
    resolver: ((values: any, ctx: any, opts: any) =>
      (zodResolver(MODULE_CONFIG_SCHEMAS[module] as any) as any)(deepCleanEmbeds(values), ctx, opts)) as any,
    /* eslint-enable @typescript-eslint/no-explicit-any */
    defaultValues: settings.data?.configs[module] as never,
  });
  const loaded = settings.data?.configs[module];
  useEffect(() => {
    if (loaded) form.reset(loaded as never);
  }, [loaded, form]);

  if (settings.isPending) return <LoadingPage />;
  if (settings.isError)
    return <Alert variant="error" title={t('Konfiguration konnte nicht geladen werden')} />;

  const errors = Object.keys(form.formState.errors);
  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-6 pb-24" noValidate>
      {children(form)}
      {errors.length > 0 && (
        <Alert variant="error" title={t('Bitte Eingaben prüfen')}>
          {t('Fehlerhafte Felder: {v}', { v: errors.join(', ') })}
        </Alert>
      )}
      <div
        className={`fixed bottom-4 left-1/2 z-20 flex w-[min(42rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-popover p-3 shadow-2xl transition-all ${form.formState.isDirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}
        inert={!form.formState.isDirty}
      >
        <p className="flex-1 text-sm">{t('Ungespeicherte Änderungen')}</p>
        <Button variant="ghost" size="sm" onClick={() => form.reset(loaded as never)}>
          <RotateCcw /> {t('Verwerfen')}
        </Button>
        <Button type="submit" size="sm" loading={save.isPending}>
          <Save /> {t('Speichern')}
        </Button>
      </div>
    </form>
  );
}

export function moduleName(key: ModuleKey) {
  return t(MODULES.find((m) => m.key === key)?.name ?? key);
}

/** Hinweis, wenn eine Funktion eine höhere Stufe benötigt. Die eigentliche Durchsetzung erfolgt serverseitig. */
export function PremiumGate({
  tier,
  children,
  feature,
}: {
  tier: PlanTier;
  children: React.ReactNode;
  feature: string;
}) {
  const { meta, guildId } = useGuild();
  if (TIER_RANK[meta.entitlements.tier] >= TIER_RANK[tier]) return <>{children}</>;
  return (
    <Card className="border-amber-500/30 bg-gradient-to-br from-amber-500/5 to-orange-500/5">
      <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
        <Crown className="size-8 text-amber-500" />
        <p className="font-medium">{t('{feature} ist ab {v} verfügbar', { feature, v: TIER_LABEL[tier] })}</p>
        <p className="max-w-md text-sm text-muted-foreground">
          {t('Upgrade diesen Server, um die Funktion freizuschalten.')}
        </p>
        <Link
          href={`/servers/${guildId}/premium`}
          className="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-medium text-white"
        >
          {t('Premium ansehen')}
        </Link>
      </CardContent>
    </Card>
  );
}

/** Anzeige "x / Limit" inkl. Upgrade-Hinweis. */
export function LimitBadge({ used, feature }: { used: number; feature: string }) {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits[feature] ?? 0;
  if (limit < 0) return <Badge variant="secondary">{used} / ∞</Badge>;
  return (
    <Badge variant={used >= limit ? 'warning' : 'secondary'}>
      {used} / {limit}
    </Badge>
  );
}

export function useAtLimit(feature: string, used: number) {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits[feature] ?? 0;
  return limit >= 0 && used >= limit;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = t('Löschen'),
  onConfirm,
  loading,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  loading?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('Abbrechen')}
          </Button>
          <Button variant="destructive" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}

export function useConfirm() {
  const [target, setTarget] = useState<string | null>(null);
  return { target, ask: setTarget, close: () => setTarget(null) };
}
