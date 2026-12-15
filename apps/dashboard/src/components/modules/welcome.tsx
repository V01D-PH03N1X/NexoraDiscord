'use client';
import { Alert, Button, Switch } from '@nexora/ui';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import { MessageEditor } from '@/components/discord/message-editor';
import { ChannelSelect, Field, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { ModuleConfigForm, PageHeader, Section } from './page';

const HINT = 'Variablen: {user(mention)}, {user(name)}, {server(name)}, {membercount}. Vollständige TagScript-Syntax unter Custom Commands.';

export function WelcomePage() {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits['welcome.configs'] ?? 1;
  return (
    <>
      <PageHeader title="Welcome & Farewell" description="Begrüßungs-, Abschieds- und DM-Nachrichten sowie Bann-Ankündigungen." module="welcome" />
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
  const msgField = (name: string) => (
    <Controller control={f.control} name={name} render={({ field }) => <MessageEditor value={field.value} onChange={field.onChange} hint={HINT} />} />
  );
  return (
    <>
      <Section
        title="Begrüßung"
        description={`${msgs.fields.length} / ${limit < 0 ? '∞' : limit} Begrüßungen (z. B. in mehreren Kanälen)`}
        actions={<Button size="sm" variant="outline" disabled={atLimit} onClick={() => msgs.append({ id: crypto.randomUUID().slice(0, 12), enabled: true, channelId: '', message: { content: 'Willkommen {user(mention)} auf **{server(name)}**! Du bist Mitglied Nr. {membercount}.' } })}><Plus /> Begrüßung</Button>}
      >
        {atLimit && msgs.fields.length > 0 && <Alert variant="info">Mit Premium sind mehrere Begrüßungen möglich.</Alert>}
        {msgs.fields.map((m, i) => (
          <div key={m.id} className="space-y-3 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Kanal" className="min-w-56 flex-1"><Controller control={f.control} name={`messages.${i}.channelId`} render={({ field }) => <ChannelSelect value={field.value || null} onChange={(v) => field.onChange(v ?? '')} nullable={false} />} /></Field>
              <Controller control={f.control} name={`messages.${i}.enabled`} render={({ field }) => <label className="flex items-center gap-2 text-sm"><Switch checked={field.value} onCheckedChange={field.onChange} /> Aktiv</label>} />
              <Button variant="ghost" size="icon" aria-label="Entfernen" onClick={() => msgs.remove(i)}><Trash2 /></Button>
            </div>
            {msgField(`messages.${i}.message`)}
          </div>
        ))}
      </Section>
      <Section title="Direktnachricht beim Beitritt">
        <ToggleRow label="DM senden"><Controller control={f.control} name="dm.enabled" render={({ field }) => <Switch checked={field.value} onCheckedChange={(v) => { field.onChange(v); if (v && !f.getValues('dm.message')) f.setValue('dm.message', { content: 'Willkommen auf {server(name)}!' }, { shouldDirty: true }); }} />} /></ToggleRow>
        {dmOn && msgField('dm.message')}
      </Section>
      <Section title="Abschied">
        <ToggleRow label="Abschiedsnachricht"><Controller control={f.control} name="farewell.enabled" render={({ field }) => <Switch checked={field.value} onCheckedChange={(v) => { field.onChange(v); if (v && !f.getValues('farewell.message')) f.setValue('farewell.message', { content: '**{user(name)}** hat den Server verlassen.' }, { shouldDirty: true }); }} />} /></ToggleRow>
        {farewellOn && (
          <>
            <Field label="Kanal"><Controller control={f.control} name="farewell.channelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} /></Field>
            {msgField('farewell.message')}
          </>
        )}
      </Section>
      <Section title="Bann-Ankündigung">
        <ToggleRow label="Banns öffentlich ankündigen"><Controller control={f.control} name="banAnnouncement.enabled" render={({ field }) => <Switch checked={field.value} onCheckedChange={(v) => { field.onChange(v); if (v && !f.getValues('banAnnouncement.message')) f.setValue('banAnnouncement.message', { content: '🔨 **{user(name)}** wurde gebannt.' }, { shouldDirty: true }); }} />} /></ToggleRow>
        {banOn && (
          <>
            <Field label="Kanal"><Controller control={f.control} name="banAnnouncement.channelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} /></Field>
            {msgField('banAnnouncement.message')}
          </>
        )}
      </Section>
    </>
  );
}
