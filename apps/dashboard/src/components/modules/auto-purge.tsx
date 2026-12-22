'use client';
import { AUTO_PURGE_AUTHORS, intlLocale, t, type AutoPurgeStatus, type ModuleConfigs } from '@nexora/shared';
import { Alert, Button, NativeSelect, Switch } from '@nexora/ui';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { ChannelSelect, DurationInput, Field, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api } from '@/lib/api';
import { LimitBadge, ModuleConfigForm, PageHeader, PremiumGate, Section } from './page';

type Form = UseFormReturn<ModuleConfigs['autoPurge']>;

const AUTHOR_LABEL: Record<(typeof AUTO_PURGE_AUTHORS)[number], string> = {
  all: 'Alle Nachrichten',
  users: 'Nur Nachrichten von Mitgliedern',
  bots: 'Nur Nachrichten von Bots und Webhooks',
};

export function AutoPurgePage() {
  const { meta } = useGuild();
  // Limit statt Stufe prüfen, damit individuell vergebene Erweiterungen ebenfalls freischalten
  const available = (meta.entitlements.limits['autoPurge.channels'] ?? 0) !== 0;
  const form = <ModuleConfigForm module="autoPurge">{(f) => <Rules f={f} />}</ModuleConfigForm>;
  return (
    <>
      <PageHeader
        title={t('AutoPurge')}
        description={t(
          'Hält Kanäle sauber: Nachrichten, die älter als die eingestellte Zeit sind, werden laufend automatisch gelöscht.',
        )}
        module={available ? 'autoPurge' : undefined}
      />
      {available ? (
        form
      ) : (
        <PremiumGate tier="PREMIUM" feature={t('AutoPurge')}>
          {form}
        </PremiumGate>
      )}
    </>
  );
}

function Rules({ f }: { f: Form }) {
  const { guildId, meta } = useGuild();
  const rules = useFieldArray({ control: f.control, name: 'rules', keyName: 'key' });
  const limit = meta.entitlements.limits['autoPurge.channels'] ?? 0;
  const status = useQuery({
    queryKey: ['guild', guildId, 'auto-purge-status'],
    queryFn: () => api<Record<string, AutoPurgeStatus>>(`/guilds/${guildId}/auto-purge/status`),
    refetchInterval: 60_000,
  });
  const listError = f.formState.errors.rules?.root?.message ?? f.formState.errors.rules?.message;
  return (
    <>
      <Alert variant="warning" title={t('Gelöschte Nachrichten lassen sich nicht wiederherstellen')}>
        {t(
          'Nach dem Speichern werden auch vorhandene Nachrichten gelöscht, die älter als die eingestellte Zeit sind. Nachrichten über 14 Tage bleiben stehen, weil Discord sie nicht gesammelt löschen lässt. Reaction Roles, Sticky Messages, Temp-Voice-Bedienfelder und offene Vorschläge bleiben immer erhalten.',
        )}
      </Alert>
      <Section
        title={t('Kanäle')}
        description={t(
          'Der Bot prüft jede Minute und braucht dort die Rechte „Kanal ansehen“, „Nachrichtenverlauf anzeigen“ und „Nachrichten verwalten“, in Sprachkanälen auch „Verbinden“. Löschungen durch AutoPurge erscheinen nicht im Logging.',
        )}
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={rules.fields.length} feature="autoPurge.channels" />
            <Button
              size="sm"
              variant="outline"
              disabled={limit >= 0 && rules.fields.length >= limit}
              onClick={() =>
                rules.append({
                  channelId: '',
                  enabled: true,
                  maxAgeSeconds: 86_400,
                  authors: 'all',
                  keepPinned: true,
                })
              }
            >
              <Plus /> {t('Kanal hinzufügen')}
            </Button>
          </div>
        }
      >
        {listError && (
          <p role="alert" className="text-sm text-destructive">
            {t(listError)}
          </p>
        )}
        {rules.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('Noch kein Kanal eingerichtet.')}</p>
        )}
        {rules.fields.map((r, i) => {
          const last = status.data?.[f.watch(`rules.${i}.channelId`)];
          const errors = f.formState.errors.rules?.[i];
          return (
            <div key={r.key} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
              <Field label={t('Kanal')} error={errors?.channelId?.message}>
                <Controller
                  control={f.control}
                  name={`rules.${i}.channelId`}
                  render={({ field }) => (
                    <ChannelSelect
                      kind="messages"
                      value={field.value || null}
                      onChange={(v) => field.onChange(v ?? '')}
                      nullable={false}
                    />
                  )}
                />
              </Field>
              <Field
                label={t('Löschen, wenn älter als')}
                description={t('1 Minute bis 13 Tage')}
                error={errors?.maxAgeSeconds?.message}
              >
                <Controller
                  control={f.control}
                  name={`rules.${i}.maxAgeSeconds`}
                  render={({ field }) => (
                    <DurationInput value={field.value} onChange={(v) => field.onChange(v ?? 86_400)} />
                  )}
                />
              </Field>
              <Field label={t('Welche Nachrichten')}>
                <NativeSelect {...f.register(`rules.${i}.authors`)}>
                  {AUTO_PURGE_AUTHORS.map((a) => (
                    <option key={a} value={a}>
                      {t(AUTHOR_LABEL[a])}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div>
                <ToggleRow label={t('Angepinnte behalten')}>
                  <Controller
                    control={f.control}
                    name={`rules.${i}.keepPinned`}
                    render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                  />
                </ToggleRow>
                <ToggleRow label={t('Aktiv')}>
                  <Controller
                    control={f.control}
                    name={`rules.${i}.enabled`}
                    render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                  />
                </ToggleRow>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                <p className={`text-xs ${last?.error ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {last?.error === 'permissions'
                    ? t(
                        'Dem Bot fehlen hier Rechte: Kanal ansehen, Nachrichtenverlauf anzeigen und Nachrichten verwalten.',
                      )
                    : last?.error
                      ? t('Letzter Durchlauf fehlgeschlagen. Der Bot versucht es in 15 Minuten erneut.')
                      : last
                        ? t('Letzter Durchlauf: {time} · {count} gelöscht', {
                            time: new Date(last.at).toLocaleTimeString(intlLocale()),
                            count: last.deleted,
                          })
                        : ''}
                </p>
                <Button size="sm" variant="ghost" onClick={() => rules.remove(i)}>
                  <Trash2 /> {t('Entfernen')}
                </Button>
              </div>
            </div>
          );
        })}
      </Section>
    </>
  );
}
