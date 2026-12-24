'use client';
import { Alert, Button, Switch } from '@nexora/ui';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import { MessageEditor } from '@/components/discord/message-editor';
import type { VariableGroup } from '@/components/discord/variables';
import { ChannelSelect, Field, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { CardDesign } from './card-design';
import { FormSwitch } from './counting-quiz';
import { ModuleConfigForm, PageHeader, Section } from './page';
import { t } from '@nexora/shared';

const HINT =
  'Variablen: {user(mention)}, {user(name)}, {server(name)}, {membercount}. Vollständige TagScript-Syntax unter Custom Commands.';

export function WelcomePage() {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits['welcome.configs'] ?? 1;
  return (
    <>
      <PageHeader
        title={t('Welcome & Farewell')}
        description={t('Begrüßungs-, Abschieds- und DM-Nachrichten sowie Bann-Ankündigungen.')}
        module="welcome"
      />
      <ModuleConfigForm module="welcome">{(f) => <Form f={f} limit={limit} />}</ModuleConfigForm>
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Form({ f, limit }: { f: any; limit: number }) {
  const msgs = useFieldArray({ control: f.control, name: 'messages' });
  const atLimit = limit >= 0 && msgs.fields.length >= limit;
  const dmOn = f.watch('dm.enabled');
  const farewellOn = f.watch('farewell.enabled');
  const banOn = f.watch('banAnnouncement.enabled');
  const cardOn = (f.watch('messages') ?? []).some((m: { card?: boolean }) => m.card);
  const msgField = (name: string, variables: readonly VariableGroup[], channelId?: string | null) => (
    <Controller
      control={f.control}
      name={name}
      render={({ field }) => (
        <MessageEditor
          value={field.value}
          onChange={field.onChange}
          hint={t(HINT)}
          variables={variables}
          channelId={channelId}
        />
      )}
    />
  );
  return (
    <>
      <Section
        title={t('Begrüßung')}
        description={t('{count} / {limit} Begrüßungen (z. B. in mehreren Kanälen)', {
          count: msgs.fields.length,
          limit: limit < 0 ? '∞' : limit,
        })}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={atLimit}
            onClick={() =>
              msgs.append({
                id: crypto.randomUUID().slice(0, 12),
                enabled: true,
                channelId: '',
                message: {
                  content: t(
                    'Willkommen {user(mention)} auf **{server(name)}**! Du bist Mitglied Nr. {membercount}.',
                  ),
                },
                card: false,
              })
            }
          >
            <Plus /> {t('Begrüßung')}
          </Button>
        }
      >
        {atLimit && msgs.fields.length > 0 && (
          <Alert variant="info">{t('Mit Premium sind mehrere Begrüßungen möglich.')}</Alert>
        )}
        {msgs.fields.map((m, i) => (
          <div key={m.id} className="space-y-3 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t('Kanal')} className="min-w-56 flex-1">
                <Controller
                  control={f.control}
                  name={`messages.${i}.channelId`}
                  render={({ field }) => (
                    <ChannelSelect
                      value={field.value || null}
                      onChange={(v) => field.onChange(v ?? '')}
                      nullable={false}
                    />
                  )}
                />
              </Field>
              <Controller
                control={f.control}
                name={`messages.${i}.enabled`}
                render={({ field }) => (
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={field.value} onCheckedChange={field.onChange} /> {t('Aktiv')}
                  </label>
                )}
              />
              <Button variant="ghost" size="icon" aria-label={t('Entfernen')} onClick={() => msgs.remove(i)}>
                <Trash2 />
              </Button>
            </div>
            {msgField(
              `messages.${i}.message`,
              ['user', 'server', 'channel', 'position'],
              f.watch(`messages.${i}.channelId`),
            )}
            <ToggleRow
              label={t('Willkommenskarte anhängen')}
              description={t('Ein Bild mit Profilbild und Name. Das Aussehen stellst du unten ein.')}
            >
              <FormSwitch control={f.control} name={`messages.${i}.card`} />
            </ToggleRow>
          </div>
        ))}
      </Section>
      {cardOn && (
        <Section
          title={t('Willkommenskarte')}
          description={t(
            'Gilt für alle Begrüßungen mit Karte. Yukora braucht dort das Recht „Dateien anhängen“.',
          )}
        >
          <CardDesign control={f.control} watch={f.watch} name="card" kind="welcome" />
        </Section>
      )}
      <Section title={t('Direktnachricht beim Beitritt')}>
        <ToggleRow label={t('DM senden')}>
          <Controller
            control={f.control}
            name="dm.enabled"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={(v) => {
                  field.onChange(v);
                  if (v && !f.getValues('dm.message'))
                    f.setValue(
                      'dm.message',
                      { content: t('Willkommen auf {server(name)}!') },
                      { shouldDirty: true },
                    );
                }}
              />
            )}
          />
        </ToggleRow>
        {dmOn && msgField('dm.message', ['user', 'server', 'position'])}
      </Section>
      <Section title={t('Abschied')}>
        <ToggleRow label={t('Abschiedsnachricht')}>
          <Controller
            control={f.control}
            name="farewell.enabled"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={(v) => {
                  field.onChange(v);
                  if (v && !f.getValues('farewell.message'))
                    f.setValue(
                      'farewell.message',
                      { content: t('**{user(name)}** hat den Server verlassen.') },
                      { shouldDirty: true },
                    );
                }}
              />
            )}
          />
        </ToggleRow>
        {farewellOn && (
          <>
            <Field label={t('Kanal')}>
              <Controller
                control={f.control}
                name="farewell.channelId"
                render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
              />
            </Field>
            {msgField('farewell.message', ['user', 'server', 'channel'], f.watch('farewell.channelId'))}
          </>
        )}
      </Section>
      <Section title={t('Bann-Ankündigung')}>
        <ToggleRow label={t('Banns öffentlich ankündigen')}>
          <Controller
            control={f.control}
            name="banAnnouncement.enabled"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={(v) => {
                  field.onChange(v);
                  if (v && !f.getValues('banAnnouncement.message'))
                    f.setValue(
                      'banAnnouncement.message',
                      { content: t('🔨 **{user(name)}** wurde gebannt.') },
                      { shouldDirty: true },
                    );
                }}
              />
            )}
          />
        </ToggleRow>
        {banOn && (
          <>
            <Field label={t('Kanal')}>
              <Controller
                control={f.control}
                name="banAnnouncement.channelId"
                render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
              />
            </Field>
            {msgField(
              'banAnnouncement.message',
              ['user', 'server', 'channel', 'reason'],
              f.watch('banAnnouncement.channelId'),
            )}
          </>
        )}
      </Section>
    </>
  );
}
