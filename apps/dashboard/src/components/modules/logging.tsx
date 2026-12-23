'use client';
import { t, LOG_EVENTS, type LogEvent } from '@nexora/shared';
import { Alert, Button, Checkbox, Switch } from '@nexora/ui';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import { EmbedPreview } from '@/components/discord/message-preview';
import {
  ChannelMultiSelect,
  ChannelSelect,
  Field,
  RoleMultiSelect,
  ToggleRow,
} from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { ModuleConfigForm, PageHeader, Section } from './page';

export const LOG_EVENT_LABEL: Record<LogEvent, string> = {
  messageDelete: 'Nachricht gelöscht',
  messageEdit: 'Nachricht bearbeitet',
  messageBulkDelete: 'Massenlöschung',
  messagePin: 'Nachricht angepinnt/losgelöst',
  memberJoin: 'Beitritt',
  memberLeave: 'Austritt',
  memberBan: 'Bann',
  memberUnban: 'Entbannung',
  memberKick: 'Kick',
  memberTimeout: 'Timeout verhängt',
  memberTimeoutRemove: 'Timeout aufgehoben',
  memberRoleUpdate: 'Rollenänderung',
  memberNicknameUpdate: 'Nickname geändert',
  memberAvatarUpdate: 'Server-Avatar geändert',
  roleCreate: 'Rolle erstellt',
  roleDelete: 'Rolle gelöscht',
  roleUpdate: 'Rolle geändert',
  channelCreate: 'Kanal erstellt',
  channelDelete: 'Kanal gelöscht',
  channelUpdate: 'Kanal geändert',
  threadCreate: 'Thread erstellt',
  threadDelete: 'Thread gelöscht',
  threadUpdate: 'Thread bearbeitet',
  voiceJoin: 'Voice beigetreten',
  voiceLeave: 'Voice verlassen',
  voiceMove: 'Voice gewechselt',
  voiceStateUpdate: 'Voice-Status (Mute/Deaf)',
  guildUpdate: 'Server geändert',
  inviteCreate: 'Einladung erstellt',
  inviteDelete: 'Einladung gelöscht',
  emojiUpdate: 'Emojis geändert',
  stickerUpdate: 'Sticker geändert',
  webhookUpdate: 'Webhooks geändert',
  botAdd: 'Bot hinzugefügt',
  moderationAction: 'Moderationsaktion',
};

export const LOG_EVENT_GROUPS: { label: string; events: LogEvent[] }[] = [
  { label: 'Nachrichten', events: ['messageDelete', 'messageEdit', 'messageBulkDelete', 'messagePin'] },
  {
    label: 'Mitglieder',
    events: [
      'memberJoin',
      'memberLeave',
      'memberBan',
      'memberUnban',
      'memberKick',
      'memberTimeout',
      'memberTimeoutRemove',
      'memberRoleUpdate',
      'memberNicknameUpdate',
      'memberAvatarUpdate',
    ],
  },
  {
    label: 'Server',
    events: [
      'roleCreate',
      'roleDelete',
      'roleUpdate',
      'channelCreate',
      'channelDelete',
      'channelUpdate',
      'guildUpdate',
      'inviteCreate',
      'inviteDelete',
      'emojiUpdate',
      'stickerUpdate',
      'webhookUpdate',
      'botAdd',
    ],
  },
  { label: 'Threads', events: ['threadCreate', 'threadDelete', 'threadUpdate'] },
  { label: 'Voice', events: ['voiceJoin', 'voiceLeave', 'voiceMove', 'voiceStateUpdate'] },
  { label: 'Moderation', events: ['moderationAction'] },
];

export function LoggingPage() {
  const { meta } = useGuild();
  const limit = meta.entitlements.limits['logging.channels'] ?? 3;
  return (
    <>
      <PageHeader
        title={t('Logging')}
        description={t(
          'Server-Ereignisse in einen oder mehrere Kanäle protokollieren. Jeder Kanal kann eigene Ereignisse erhalten.',
        )}
        module="logging"
      />
      <ModuleConfigForm module="logging">{(f) => <LoggingForm f={f} limit={limit} />}</ModuleConfigForm>
    </>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function LoggingForm({ f, limit }: { f: any; limit: number }) {
  const routes = useFieldArray({ control: f.control, name: 'routes' });
  const atLimit = limit >= 0 && routes.fields.length >= limit;
  return (
    <>
      <Section
        title={t('Log-Kanäle')}
        description={t('{count} / {limit} Kanäle', {
          count: routes.fields.length,
          limit: limit < 0 ? '∞' : limit,
        })}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={atLimit}
            onClick={() => routes.append({ channelId: '', events: [...LOG_EVENTS] })}
          >
            <Plus /> {t('Kanal')}
          </Button>
        }
      >
        <Alert variant="info">
          {t(
            'Für Timeouts, Kicks, Pins, Emojis, Sticker, Webhooks und neue Bots braucht Yukora die Berechtigung „Audit-Log anzeigen“.',
          )}
        </Alert>
        {atLimit && <Alert variant="info">{t('Mit Premium sind mehr Log-Kanäle möglich.')}</Alert>}
        {routes.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('Noch kein Log-Kanal eingerichtet.')}</p>
        )}
        {routes.fields.map((r, i) => (
          <div key={r.id} className="space-y-3 rounded-lg border border-border p-4">
            <div className="flex items-end gap-2">
              <Field
                label={t('Kanal')}
                className="flex-1"
                error={f.formState.errors.routes?.[i]?.channelId?.message}
              >
                <Controller
                  control={f.control}
                  name={`routes.${i}.channelId`}
                  render={({ field }) => (
                    <ChannelSelect
                      value={field.value || null}
                      onChange={(v) => field.onChange(v ?? '')}
                      nullable={false}
                    />
                  )}
                />
              </Field>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('Kanal entfernen')}
                onClick={() => routes.remove(i)}
              >
                <Trash2 />
              </Button>
            </div>
            <Controller
              control={f.control}
              name={`routes.${i}.events`}
              render={({ field }) => {
                const val: LogEvent[] = field.value ?? [];
                const toggle = (e: LogEvent, on: boolean) =>
                  field.onChange(on ? [...val, e] : val.filter((x) => x !== e));
                return (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {LOG_EVENT_GROUPS.map((g) => (
                      <div key={g.label}>
                        <label className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          <Checkbox
                            checked={g.events.every((e) => val.includes(e))}
                            onChange={(e) =>
                              field.onChange(
                                e.target.checked
                                  ? [...new Set([...val, ...g.events])]
                                  : val.filter((x) => !g.events.includes(x)),
                              )
                            }
                          />
                          {t(g.label)}
                        </label>
                        {g.events.map((e) => (
                          <label key={e} className="flex items-center gap-2 py-0.5 text-sm">
                            <Checkbox
                              checked={val.includes(e)}
                              onChange={(ev) => toggle(e, ev.target.checked)}
                            />{' '}
                            {t(LOG_EVENT_LABEL[e])}
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                );
              }}
            />
          </div>
        ))}
      </Section>
      <Section title={t('Filter')}>
        <ToggleRow
          label={t('Bots ignorieren')}
          description={t('Nachrichten-Ereignisse von Bots nicht protokollieren.')}
        >
          <Controller
            control={f.control}
            name="ignoreBots"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </ToggleRow>
        <Field label={t('Ignorierte Kanäle')}>
          <Controller
            control={f.control}
            name="ignoredChannelIds"
            render={({ field }) => (
              <ChannelMultiSelect value={field.value} onChange={field.onChange} kind="any" />
            )}
          />
        </Field>
        <Field label={t('Ignorierte Rollen')}>
          <Controller
            control={f.control}
            name="ignoredRoleIds"
            render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />}
          />
        </Field>
      </Section>
      <Section title={t('Beispiel-Log')} description={t('So sieht ein Eintrag im Log-Kanal aus.')}>
        <div className="discord-preview rounded-lg p-4">
          <EmbedPreview
            embed={{
              title: t('Nachricht gelöscht'),
              description: t('**Autor:** @Alex\n**Kanal:** #allgemein\n\nHallo zusammen!'),
              color: '#ef4444',
              fields: [],
              timestamp: true,
              footer: { text: t('Benutzer-ID: 123456789012345678') },
            }}
          />
        </div>
      </Section>
    </>
  );
}
