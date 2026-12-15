'use client';
import { Alert, Button, Switch, TagInput } from '@nexora/ui';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import { DurationInput, Field, RoleMultiSelect, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { ModuleConfigForm, PageHeader, Section } from './page';
import { t } from '@nexora/shared';

export function AutorolesPage() {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits['autoroles.roles'] ?? 3;
  return (
    <>
      <PageHeader
        title={t('Autorollen')}
        description={t(
          'Rollen automatisch beim Beitritt vergeben – sofort oder verzögert – und Rollen beim erneuten Beitritt wiederherstellen.',
        )}
        module="autoroles"
      />
      <ModuleConfigForm module="autoroles">{(f) => <Form f={f} limit={limit} />}</ModuleConfigForm>
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Form({ f, limit }: { f: any; limit: number }) {
  const roles = useFieldArray({ control: f.control, name: 'roles' });
  const atLimit = limit >= 0 && roles.fields.length >= limit;
  const sticky = f.watch('sticky.enabled');
  return (
    <>
      <Section
        title={t('Rollen beim Beitritt')}
        description={`${roles.fields.length} / ${limit < 0 ? '∞' : limit}`}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={atLimit}
            onClick={() => roles.append({ roleId: '', delaySeconds: 0 })}
          >
            <Plus /> {t('Rolle')}
          </Button>
        }
      >
        {atLimit && (
          <Alert variant="info">{t('Limit erreicht – mit Premium sind mehr Autorollen möglich.')}</Alert>
        )}
        {roles.fields.map((r, i) => (
          <div key={r.id} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
            <Field label={t('Rolle')} className="min-w-56 flex-1">
              <Controller
                control={f.control}
                name={`roles.${i}.roleId`}
                render={({ field }) => (
                  <RoleSelect
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? '')}
                    nullable={false}
                  />
                )}
              />
            </Field>
            <Field label={t('Verzögerung')} description={t('0 = sofort (max. 7 Tage)')}>
              <Controller
                control={f.control}
                name={`roles.${i}.delaySeconds`}
                render={({ field }) => (
                  <DurationInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} />
                )}
              />
            </Field>
            <Button variant="ghost" size="icon" aria-label={t('Entfernen')} onClick={() => roles.remove(i)}>
              <Trash2 />
            </Button>
          </div>
        ))}
        <ToggleRow label={t('Bots überspringen')}>
          <Controller
            control={f.control}
            name="skipBots"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        <Field label={t('Rollen für Bots')} description={t('Werden Bots beim Beitritt zugewiesen.')}>
          <Controller
            control={f.control}
            name="botRoleIds"
            render={({ field }) => (
              <RoleMultiSelect value={field.value} onChange={field.onChange} assignableOnly />
            )}
          />
        </Field>
        <Field label={t('Ausgenommene Benutzer-IDs')}>
          <Controller
            control={f.control}
            name="excludedUserIds"
            render={({ field }) => (
              <TagInput
                value={field.value}
                onChange={field.onChange}
                max={250}
                placeholder={t('Benutzer-ID')}
                validate={(v) => (/^\d{17,20}$/.test(v) ? null : t('Ungültige ID'))}
              />
            )}
          />
        </Field>
      </Section>
      <Section
        title={t('Sticky Roles')}
        description={t('Speichert Rollen beim Verlassen und stellt sie beim erneuten Beitritt wieder her.')}
      >
        <ToggleRow label={t('Sticky Roles aktiv')}>
          <Controller
            control={f.control}
            name="sticky.enabled"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        {sticky && (
          <>
            <Field label={t('Nur diese Rollen')} description={t('Leer = alle zuweisbaren Rollen.')}>
              <Controller
                control={f.control}
                name="sticky.roleIds"
                render={({ field }) => (
                  <RoleMultiSelect value={field.value} onChange={field.onChange} assignableOnly />
                )}
              />
            </Field>
            <Field label={t('Ausgeschlossene Rollen')}>
              <Controller
                control={f.control}
                name="sticky.excludedRoleIds"
                render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </>
        )}
      </Section>
    </>
  );
}
