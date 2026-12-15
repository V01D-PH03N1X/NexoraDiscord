'use client';
import { t, TEMP_VOICE_PRIVACY, type ModuleConfigs } from '@nexora/shared';
import { Badge, Button, EmptyState, Input, NativeSelect, Switch, TagInput, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, Mic, Plus, Send, Trash2, Unlock } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { ChannelSelect, Field, NumberInput, RoleMultiSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, ModuleConfigForm, PageHeader, Section, useConfirm } from './page';

type Form = UseFormReturn<ModuleConfigs['tempChannels']>;

const PRIVACY_LABEL: Record<(typeof TEMP_VOICE_PRIVACY)[number], string> = {
  open: 'Offen – alle können sehen und beitreten',
  locked: 'Gesperrt – sichtbar, nur Vertraute können beitreten',
  hidden: 'Versteckt – nur Besitzer und Vertraute sehen den Kanal',
};

interface ActiveChannel {
  channelId: string;
  ownerId: string;
  generatorId: string;
  locked: boolean;
  hidden: boolean;
  trustedIds: string[];
  blockedIds: string[];
  waitingRoomId: string | null;
  createdAt: string;
}

export function TempVoicePage() {
  const { guildId, meta } = useGuild();
  const limit = meta.entitlements.limits['tempChannels.generators'] ?? 1;
  return (
    <>
      <PageHeader
        title={t('Temp Voice')}
        description={t(
          'Mitglieder betreten einen Lobby-Sprachkanal und erhalten einen eigenen Kanal, den sie über Buttons oder /voice selbst verwalten: umbenennen, Limit, sperren, verstecken, vertrauen, blockieren, übertragen und mehr.',
        )}
        module="tempChannels"
      />
      <div className="space-y-6">
        <ModuleConfigForm module="tempChannels">
          {(f) => (
            <>
              <GeneratorsSection f={f} limit={limit} />
              <BehaviourSection f={f} />
              <InterfaceSection f={f} guildId={guildId} />
            </>
          )}
        </ModuleConfigForm>
        <ActiveChannels />
      </div>
    </>
  );
}

function SwitchField({ f, name }: { f: Form; name: Parameters<Form['control']['register']>[0] }) {
  return (
    <Controller
      control={f.control}
      name={name}
      render={({ field }) => <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} />}
    />
  );
}

function GeneratorsSection({ f, limit }: { f: Form; limit: number }) {
  const gens = useFieldArray({ control: f.control, name: 'generators', keyName: 'key' });
  return (
    <Section
      title={t('Generatoren')}
      description={t('Je Generator ein Lobby-Kanal. {count} / {v}', {
        count: gens.fields.length,
        v: limit < 0 ? '∞' : limit,
      })}
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={limit >= 0 && gens.fields.length >= limit}
          onClick={() =>
            gens.append({
              id: crypto.randomUUID().slice(0, 12),
              lobbyChannelId: '',
              categoryId: null,
              nameTemplate: t("{user(name)}'s Kanal"),
              userLimit: 0,
              bitrate: null,
              privacy: 'open',
              sendInterface: true,
              createTextChannel: false,
              ownerCanManage: false,
            })
          }
        >
          <Plus /> {t('Generator')}
        </Button>
      }
    >
      {gens.fields.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t(
            'Noch kein Generator eingerichtet. Lege einen Sprachkanal als Lobby an (z. B. „➕ Kanal erstellen“) und wähle ihn hier aus.',
          )}
        </p>
      )}
      <div className="space-y-4">
        {gens.fields.map((g, i) => (
          <div key={g.key} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
            <Field
              label={t('Lobby-Sprachkanal')}
              description={t('Wer ihn betritt, bekommt einen eigenen Kanal')}
            >
              <Controller
                control={f.control}
                name={`generators.${i}.lobbyChannelId`}
                render={({ field }) => (
                  <ChannelSelect
                    kind="voice"
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? '')}
                    nullable={false}
                  />
                )}
              />
            </Field>
            <Field label={t('Kategorie')} description={t('Leer = Kategorie der Lobby')}>
              <Controller
                control={f.control}
                name={`generators.${i}.categoryId`}
                render={({ field }) => (
                  <ChannelSelect kind="category" value={field.value} onChange={field.onChange} />
                )}
              />
            </Field>
            <Field
              label={t('Kanalname')}
              description={t('TagScript, z. B. {user(name)}. Mitglieder können ihn später ändern.')}
            >
              <Input {...f.register(`generators.${i}.nameTemplate`)} maxLength={90} />
            </Field>
            <Field label={t('Standard-Privatsphäre')}>
              <NativeSelect {...f.register(`generators.${i}.privacy`)}>
                {TEMP_VOICE_PRIVACY.map((p) => (
                  <option key={p} value={p}>
                    {t(PRIVACY_LABEL[p])}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('Benutzerlimit')} description={t('0 = unbegrenzt')}>
              <Controller
                control={f.control}
                name={`generators.${i}.userLimit`}
                render={({ field }) => (
                  <NumberInput value={field.value} onChange={field.onChange} min={0} max={99} />
                )}
              />
            </Field>
            <Field
              label={t('Bitrate (kbit/s)')}
              description={t('Leer = Server-Standard; wird auf das Server-Maximum begrenzt')}
            >
              <Controller
                control={f.control}
                name={`generators.${i}.bitrate`}
                render={({ field }) => (
                  <Input
                    type="number"
                    min={8}
                    max={384}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value === '' ? null : Number(e.target.value))}
                    placeholder={t('z. B. 64')}
                  />
                )}
              />
            </Field>
            <ToggleRow
              label={t('Steuerungs-Interface im Kanal-Chat')}
              description={t('Buttons zum Verwalten direkt im Chat des Sprachkanals')}
            >
              <SwitchField f={f} name={`generators.${i}.sendInterface`} />
            </ToggleRow>
            <ToggleRow
              label={t('Zusätzlichen Textkanal erstellen')}
              description={t('Nur für Mitglieder im Sprachkanal sichtbar')}
            >
              <SwitchField f={f} name={`generators.${i}.createTextChannel`} />
            </ToggleRow>
            <ToggleRow
              label={t('Besitzer erhält Discord-Rechte')}
              description={t('Kanal verwalten, verschieben, stummschalten – zusätzlich zum Interface')}
            >
              <SwitchField f={f} name={`generators.${i}.ownerCanManage`} />
            </ToggleRow>
            <div className="flex items-end justify-end">
              <Button size="sm" variant="ghost" onClick={() => gens.remove(i)}>
                <Trash2 /> {t('Generator entfernen')}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function BehaviourSection({ f }: { f: Form }) {
  return (
    <Section title={t('Verhalten')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <ToggleRow
          label={t('Einstellungen merken')}
          description={t(
            'Name, Limit, Privatsphäre, Region, Vertraute und Blockierte werden pro Mitglied gespeichert und beim nächsten Kanal übernommen',
          )}
        >
          <SwitchField f={f} name="rememberSettings" />
        </ToggleRow>
        <ToggleRow
          label={t('Warteräume erlauben')}
          description={t(
            'Besitzer können einen Warteraum aktivieren: Wer ihn betritt, bittet im Kanal-Chat um Einlass und wird per Button hereingelassen',
          )}
        >
          <SwitchField f={f} name="allowWaitingRoom" />
        </ToggleRow>
        <ToggleRow
          label={t('Besitz automatisch übertragen')}
          description={t(
            'Verlässt der Besitzer den Kanal, wird das nächste Mitglied Besitzer. Sonst kann ein Mitglied ihn mit „Übernehmen“ beanspruchen.',
          )}
        >
          <SwitchField f={f} name="transferOnOwnerLeave" />
        </ToggleRow>
        <Field
          label={t('Verwalter-Rollen')}
          description={t('Dürfen jeden temporären Kanal steuern (zusätzlich zu „Kanäle verwalten“)')}
        >
          <Controller
            control={f.control}
            name="managerRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field
          label={t('Gesperrte Wörter in Kanalnamen')}
          description={t('Mit Enter hinzufügen; Groß-/Kleinschreibung egal')}
        >
          <Controller
            control={f.control}
            name="blockedNameWords"
            render={({ field }) => <TagInput value={field.value} onChange={field.onChange} max={100} />}
          />
        </Field>
      </div>
    </Section>
  );
}

function InterfaceSection({ f, guildId }: { f: Form; guildId: string }) {
  const toast = useToast();
  const channelId = f.watch('interfaceChannelId');
  const savedChannelId = f.formState.defaultValues?.interfaceChannelId ?? null;
  const send = useMutation({
    mutationFn: () =>
      api<{ url: string }>(`/guilds/${guildId}/temp-channels/interface`, {
        method: 'POST',
        body: { channelId },
      }),
    onSuccess: () => toast.success(t('Interface gesendet')),
    onError: (e) => toast.error(t('Senden fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Zentrales Interface')}
      description={t(
        'Optional: ein fester Kanal mit den Steuerungs-Buttons. Die Buttons wirken immer auf den Kanal, in dem sich das Mitglied gerade befindet.',
      )}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field label={t('Interface-Kanal')}>
            <Controller
              control={f.control}
              name="interfaceChannelId"
              render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={!channelId || channelId !== savedChannelId}
          loading={send.isPending}
          onClick={() => send.mutate()}
        >
          <Send /> {t('Interface senden')}
        </Button>
      </div>
      {channelId && channelId !== savedChannelId && (
        <p className="mt-2 text-xs text-muted-foreground">
          {t('Speichere zuerst, dann kannst du das Interface senden.')}
        </p>
      )}
    </Section>
  );
}

function ActiveChannels() {
  const { guildId, meta } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const key = ['guild', guildId, 'temp-channels'];
  const active = useQuery({
    queryKey: key,
    queryFn: () => api<ActiveChannel[]>(`/guilds/${guildId}/temp-channels`),
    refetchInterval: 30_000,
  });
  const close = useMutation({
    mutationFn: (channelId: string) =>
      api(`/guilds/${guildId}/temp-channels/${channelId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: key });
      toast.success(t('Kanal geschlossen'));
      confirm.close();
    },
    onError: (e) => toast.error(t('Schließen fehlgeschlagen'), errorMessage(e)),
  });
  const [now] = useState(() => Date.now());

  return (
    <Section title={t('Aktive Kanäle')} description={t('Wird alle 30 Sekunden aktualisiert')}>
      {active.data?.length === 0 && <EmptyState icon={<Mic />} title={t('Keine aktiven Kanäle')} />}
      <ul className="divide-y divide-border text-sm">
        {active.data?.map((c) => (
          <li key={c.channelId} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="min-w-40 flex-1 font-medium">
              {meta.channels.find((x) => x.id === c.channelId)?.name ?? c.channelId}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {t('Besitzer {ownerId}', { ownerId: c.ownerId })}
            </span>
            <Badge variant={c.locked ? 'warning' : 'secondary'}>
              {c.locked ? <Lock className="size-3" /> : <Unlock className="size-3" />}{' '}
              {c.locked ? 'gesperrt' : 'offen'}
            </Badge>
            <Badge variant="secondary">
              {c.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}{' '}
              {c.hidden ? 'versteckt' : 'sichtbar'}
            </Badge>
            {c.waitingRoomId && <Badge variant="default">{t('⏳ Warteraum')}</Badge>}
            <span className="text-xs text-muted-foreground">
              {t('{count} vertraut · {count2} blockiert · seit {v} Min.', {
                count: c.trustedIds.length,
                count2: c.blockedIds.length,
                v: Math.max(1, Math.round((now - new Date(c.createdAt).getTime()) / 60_000)),
              })}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => confirm.ask(c.channelId)}
              aria-label={t('Kanal schließen')}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={confirm.target !== null}
        onOpenChange={(v) => !v && confirm.close()}
        title={t('Kanal schließen?')}
        description={t('Der Sprachkanal wird gelöscht und alle Mitglieder werden getrennt.')}
        confirmLabel={t('Schließen')}
        loading={close.isPending}
        onConfirm={() => confirm.target && close.mutate(confirm.target)}
      />
    </Section>
  );
}
