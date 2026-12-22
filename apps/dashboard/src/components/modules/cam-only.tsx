'use client';
import { t } from '@nexora/shared';
import { Switch } from '@nexora/ui';
import { Controller } from 'react-hook-form';
import {
  ChannelMultiSelect,
  DurationInput,
  Field,
  RoleMultiSelect,
  ToggleRow,
} from '@/components/forms/fields';
import { ModuleConfigForm, PageHeader, Section } from './page';

export function CamOnlyPage() {
  return (
    <>
      <PageHeader
        title={t('CamOnly-Kanäle')}
        description={t(
          'Sprachkanäle, in denen die Kamera an sein muss. Beitreten kann jeder; wer die Kamera zu lange aus hat, wird getrennt.',
        )}
        module="camOnly"
      />
      <ModuleConfigForm module="camOnly">
        {(f) => (
          <>
            <Section
              title={t('Kanäle und Frist')}
              description={t(
                'Die Frist beginnt beim Beitreten ohne Kamera oder beim Ausschalten und endet, sobald die Kamera an ist. Eine Bildschirmübertragung zählt nicht als Kamera.',
              )}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t('CamOnly-Sprachkanäle')}
                  description={t('Mitglieder brauchen dort in Discord das Recht „Video“.')}
                  error={f.formState.errors.channelIds?.message}
                >
                  <Controller
                    control={f.control}
                    name="channelIds"
                    render={({ field }) => (
                      <ChannelMultiSelect kind="camera" value={field.value} onChange={field.onChange} />
                    )}
                  />
                </Field>
                <Field
                  label={t('Trennen nach')}
                  description={t('30 Sekunden bis 1 Stunde')}
                  error={f.formState.errors.graceSeconds?.message}
                >
                  <Controller
                    control={f.control}
                    name="graceSeconds"
                    render={({ field }) => (
                      <DurationInput value={field.value} onChange={(v) => field.onChange(v ?? 300)} />
                    )}
                  />
                </Field>
                <Field
                  label={t('Ausgenommene Rollen')}
                  description={t('Diese Rollen werden nie getrennt. Bots sind immer ausgenommen.')}
                >
                  <Controller
                    control={f.control}
                    name="exemptRoleIds"
                    render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
                  />
                </Field>
              </div>
            </Section>
            <Section title={t('Hinweise an Mitglieder')}>
              <ToggleRow
                label={t('Vorher erinnern')}
                description={t(
                  'Erwähnt das Mitglied eine Minute vor Ablauf im Chat des Sprachkanals (bei kurzen Fristen nach der Hälfte)',
                )}
              >
                <Controller
                  control={f.control}
                  name="warn"
                  render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                />
              </ToggleRow>
              <ToggleRow
                label={t('Direktnachricht nach dem Trennen')}
                description={t('Erklärt, warum die Verbindung getrennt wurde')}
              >
                <Controller
                  control={f.control}
                  name="dmOnDisconnect"
                  render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                />
              </ToggleRow>
            </Section>
          </>
        )}
      </ModuleConfigForm>
    </>
  );
}
