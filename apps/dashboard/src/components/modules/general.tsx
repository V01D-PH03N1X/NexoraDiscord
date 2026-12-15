'use client';
import { Input, NativeSelect } from '@nexora/ui';
import { Controller } from 'react-hook-form';
import { Field, NumberInput, RoleMultiSelect } from '@/components/forms/fields';
import { ModuleConfigForm, PageHeader, Section } from './page';

const TIMEZONES = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Europe/Berlin', 'UTC'];

export function GeneralSettings() {
  return (
    <>
      <PageHeader title="Einstellungen" description="Grundlegende Einstellungen für diesen Server." module="general" />
      <ModuleConfigForm module="general">
        {(f) => (
          <>
            <Section title="Region & Darstellung">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Zeitzone" description="Standard für neue geplante Nachrichten." error={f.formState.errors.timezone?.message}>
                  <NativeSelect {...f.register('timezone')}>
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Standard-Embedfarbe" error={f.formState.errors.embedColor?.message}>
                  <Controller
                    control={f.control}
                    name="embedColor"
                    render={({ field }) => (
                      <div className="flex gap-2">
                        <input type="color" aria-label="Farbe" value={field.value ?? '#6366f1'} onChange={(e) => field.onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-input bg-transparent" />
                        <Input value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value || undefined)} className="w-32" />
                      </div>
                    )}
                  />
                </Field>
                <Field label="Präfix für Tags & Custom Commands" description="Slash Commands funktionieren unabhängig davon." error={f.formState.errors.prefix?.message}>
                  <Input {...f.register('prefix')} maxLength={5} className="w-24" />
                </Field>
              </div>
            </Section>
            <Section title="Dashboard-Zugriff" description="Mitglieder mit „Server verwalten“ haben immer Zugriff. Zusätzlich können hier Manager-Rollen festgelegt werden.">
              <Field label="Manager-Rollen" description="Mitglieder mit einer dieser Rollen können dieses Dashboard bedienen (Prüfung bei jeder Anfrage, 60 s Cache).">
                <Controller control={f.control} name="managerRoleIds" render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />} />
              </Field>
            </Section>
            <Section title="Datenaufbewahrung" description="Moderationsfälle, Statistiken und Audit-Logs, die älter sind, werden täglich automatisch gelöscht.">
              <Field label="Aufbewahrung (Tage)" description="0 = unbegrenzt. Statistiken unterliegen zusätzlich dem Limit deiner Stufe.">
                <Controller control={f.control} name="dataRetentionDays" render={({ field }) => <NumberInput value={field.value} onChange={field.onChange} min={0} max={3650} />} />
              </Field>
            </Section>
          </>
        )}
      </ModuleConfigForm>
    </>
  );
}
