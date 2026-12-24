'use client';
import { intlLocale, STAT_COUNTER_TYPES, t, type StatCounter, type StatCounterType } from '@nexora/shared';
import { Button, Input, NativeSelect, useToast } from '@nexora/ui';
import { useMutation } from '@tanstack/react-query';
import { Lock, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useWatch, type Control } from 'react-hook-form';
import { ChannelSelect, Field, RoleSelect } from '@/components/forms/fields';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

const typeMeta = (type: StatCounterType): { label: string; name: string } =>
  ({
    members: { label: t('Alle Mitglieder'), name: t('👥 Mitglieder: {count}') },
    humans: { label: t('Mitglieder ohne Bots'), name: t('🧑 Menschen: {count}') },
    bots: { label: t('Bots'), name: t('🤖 Bots: {count}') },
    online: { label: t('Gerade online (ungefähr)'), name: t('🟢 Online: {count}') },
    role: { label: t('Mitglieder mit einer Rolle'), name: t('⭐ Team: {count}') },
    voice: { label: t('In Sprachkanälen'), name: t('🔊 Im Voice: {count}') },
    boosts: { label: t('Server-Boosts'), name: t('💎 Boosts: {count}') },
    channels: { label: t('Kanäle'), name: t('💬 Kanäle: {count}') },
    roles: { label: t('Rollen'), name: t('🏷️ Rollen: {count}') },
  })[type];

export const newStatCounter = (type: StatCounterType = 'members'): StatCounter => ({
  id: crypto.randomUUID().slice(0, 12),
  type,
  roleId: null,
  name: typeMeta(type).name,
});

/** Liste der Zähler; Modulseite und Einrichtungsassistent nutzen dieselbe. */
export function StatCounters({ control: formControl, name }: { control: object; name: string }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const control = formControl as Control<any>;
  const list = useFieldArray({ control, name, keyName: 'key' });
  const values = (useWatch({ control, name }) ?? []) as StatCounter[];
  const full = useAtLimit('statChannels.count', list.fields.length);
  return (
    <div className="space-y-3">
      {list.fields.map((row, i) => {
        const v = values[i];
        if (!v) return null;
        return (
          <fieldset key={row.key} className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium">{t('Zähler {n}', { n: i + 1 })}</legend>
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <Field label={t('Was wird gezählt?')}>
                <NativeSelect
                  value={v.type}
                  onChange={(e) => {
                    const type = e.target.value as StatCounterType;
                    list.update(i, {
                      ...v,
                      type,
                      // Nur eine unveränderte Vorlage austauschen
                      name: v.name === typeMeta(v.type).name || !v.name ? typeMeta(type).name : v.name,
                    });
                  }}
                >
                  {STAT_COUNTER_TYPES.map((x) => (
                    <option key={x} value={x}>
                      {typeMeta(x).label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t('Kanalname')}>
                <Controller
                  control={control}
                  name={`${name}.${i}.name`}
                  render={({ field }) => (
                    <Input value={field.value} onChange={field.onChange} maxLength={80} />
                  )}
                />
              </Field>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Zähler {n} entfernen', { n: i + 1 })}
                onClick={() => list.remove(i)}
              >
                <Trash2 />
              </Button>
            </div>
            {v.type === 'role' && (
              <Field label={t('Rolle')}>
                <Controller
                  control={control}
                  name={`${name}.${i}.roleId`}
                  render={({ field }) => (
                    <RoleSelect value={field.value} onChange={field.onChange} assignableOnly={false} />
                  )}
                />
              </Field>
            )}
            {v.name.includes('{count}') ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Lock className="size-3.5" aria-hidden />
                {t('So sieht es aus:')}{' '}
                <span className="font-medium text-foreground">
                  {v.name.replaceAll('{count}', (1234).toLocaleString(intlLocale()))}
                </span>
              </p>
            ) : (
              <p role="alert" className="text-xs text-destructive">
                {t('Der Name muss {count} enthalten')}
              </p>
            )}
          </fieldset>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={full}
        onClick={() => list.append(newStatCounter())}
      >
        <Plus /> {t('Zähler hinzufügen')}
      </Button>
    </div>
  );
}

export function StatChannelsPage() {
  const { guildId } = useGuild();
  const toast = useToast();
  const enabled = useSettings().data?.enabled.statChannels ?? false;
  const sync = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/stat-channels/sync`, { method: 'POST', body: {} }),
    onSuccess: () => toast.success(t('Kanäle sind auf dem neuesten Stand')),
    onError: (e) => toast.error(t('Aktualisieren fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <>
      <PageHeader
        title={t('Statistik-Kanäle')}
        description={t(
          'Sprachkanäle, deren Name eine Zahl anzeigt, zum Beispiel „Mitglieder: 1.234“. Beitreten kann dort niemand.',
        )}
        module="statChannels"
      />
      <ModuleConfigForm module="statChannels">
        {(f) =>
          f.watch('counters') && (
            <Section
              title={t('Zähler')}
              description={t(
                'Yukora legt die Kanäle beim Speichern an und erneuert die Zahlen etwa alle 10 Minuten, öfter erlaubt Discord nicht. Entfernst du einen Zähler oder schaltest das Modul aus, löscht Yukora den zugehörigen Kanal.',
              )}
              actions={<LimitBadge used={f.watch('counters').length} feature="statChannels.count" />}
            >
              <Field
                label={t('Discord-Kategorie')}
                description={t('Leer = ganz oben ohne Kategorie. Yukora braucht dort „Kanäle verwalten“.')}
              >
                <Controller
                  control={f.control}
                  name="parentId"
                  render={({ field }) => (
                    <ChannelSelect kind="category" value={field.value} onChange={field.onChange} />
                  )}
                />
              </Field>
              <StatCounters control={f.control} name="counters" />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!enabled || f.formState.isDirty}
                  loading={sync.isPending}
                  onClick={() => sync.mutate()}
                >
                  <RefreshCw /> {t('Jetzt aktualisieren')}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'Nötig, wenn du einen Kanal von Hand gelöscht hast oder keiner erscheint. Fehlende Rechte werden dann hier angezeigt.',
                  )}
                </p>
              </div>
            </Section>
          )
        }
      </ModuleConfigForm>
    </>
  );
}
