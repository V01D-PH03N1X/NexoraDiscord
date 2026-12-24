'use client';
import { intlLocale, t } from '@nexora/shared';
import { Alert, Badge, Button, EmptyState, Input, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gamepad2, MessageCircleQuestion, X } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { ChannelSelect, DurationInput, Field, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { LinesInput } from '@/components/forms/lines-input';
import { useGuild, useSettings } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { FormSwitch } from './counting-quiz';
import { LimitBadge, ModuleConfigForm, PageHeader, Section } from './page';

/* ------------------------------------------------------------------ Mitspielersuche */

interface LfgRow {
  id: string;
  channelId: string;
  messageId: string | null;
  game: string;
  slots: number;
  playerIds: string[];
  expiresAt: string;
}

function OpenSearches() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['guild', guildId, 'lfg'];
  const q = useQuery({ queryKey: key, queryFn: () => api<LfgRow[]>(`/guilds/${guildId}/lfg`) });
  const close = useMutation({
    mutationFn: (id: string) => api(`/guilds/${guildId}/lfg/${id}/close`, { method: 'POST', body: {} }),
    onSuccess: () => toast.success(t('Suche beendet')),
    onError: (e) => toast.error(t('Nicht beendet'), errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  return (
    <Section
      title={t('Offene Suchen')}
      actions={<LimitBadge used={q.data?.length ?? 0} feature="lfg.active" />}
    >
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.length === 0 && (
        <EmptyState
          icon={<Gamepad2 />}
          title={t('Gerade sucht niemand')}
          description={t('Mitglieder starten eine Suche in Discord mit /lfg.')}
        />
      )}
      <ul className="space-y-2">
        {q.data?.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"
          >
            <span className="font-medium">{p.game}</span>
            <Badge variant={p.playerIds.length >= p.slots ? 'success' : 'secondary'}>
              {t('{n} von {slots} dabei', { n: p.playerIds.length, slots: p.slots })}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {t('Offen bis {date}', { date: new Date(p.expiresAt).toLocaleString(intlLocale()) })}
            </span>
            <span className="ml-auto flex items-center gap-2">
              {p.messageId && (
                <a
                  href={`https://discord.com/channels/${guildId}/${p.channelId}/${p.messageId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                  aria-label={t('{name} in Discord öffnen', { name: p.game })}
                >
                  {t('In Discord öffnen')}
                </a>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('{name} beenden', { name: p.game })}
                loading={close.isPending && close.variables === p.id}
                onClick={() => close.mutate(p.id)}
              >
                <X /> {t('Beenden')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function LfgPage() {
  return (
    <>
      <PageHeader
        title={t('Mitspielersuche')}
        description={t(
          'Mit /lfg nennen Mitglieder ein Spiel und die Größe der Gruppe. Andere treten per Knopf bei, und Yukora legt gleich einen Sprachkanal an.',
        )}
        module="lfg"
      />
      <div className="space-y-6">
        <OpenSearches />
        <ModuleConfigForm module="lfg">
          {(f) => (
            <>
              <Section title={t('Suchen')}>
                <Field
                  label={t('Kanal für Suchen')}
                  description={t('Leer = dort, wo jemand den Befehl benutzt.')}
                >
                  <Controller
                    control={f.control}
                    name="channelId"
                    render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
                  />
                </Field>
                <Field
                  label={t('Rolle erwähnen')}
                  description={t('Höchstens einmal in 10 Minuten, damit es nicht nervt.')}
                >
                  <Controller
                    control={f.control}
                    name="pingRoleId"
                    render={({ field }) => (
                      <RoleSelect value={field.value} onChange={field.onChange} assignableOnly={false} />
                    )}
                  />
                </Field>
                <Field label={t('So lange bleibt eine Suche offen')}>
                  <Controller
                    control={f.control}
                    name="expireMinutes"
                    render={({ field }) => (
                      <DurationInput
                        value={(field.value ?? 120) * 60}
                        onChange={(v) => field.onChange(Math.round((v ?? 7200) / 60))}
                      />
                    )}
                  />
                </Field>
                <Field
                  label={t('Spiele als Vorschläge')}
                  description={t('Ein Spiel pro Zeile. Andere Spiele bleiben trotzdem möglich.')}
                >
                  <Controller
                    control={f.control}
                    name="games"
                    render={({ field }) => (
                      <LinesInput
                        value={field.value}
                        onChange={field.onChange}
                        maxLength={60}
                        placeholder={'Minecraft\nValorant'}
                      />
                    )}
                  />
                </Field>
              </Section>
              <Section title={t('Sprachkanal')}>
                <ToggleRow
                  label={t('Zu jeder Suche einen Sprachkanal anlegen')}
                  description={t('Er verschwindet, sobald die Suche beendet und der Kanal leer ist.')}
                >
                  <FormSwitch control={f.control} name="createVoice" />
                </ToggleRow>
                {f.watch('createVoice') && (
                  <>
                    <ToggleRow
                      label={t('Nur für die Gruppe')}
                      description={t('Andere sehen den Kanal, können aber nicht beitreten.')}
                    >
                      <FormSwitch control={f.control} name="playersOnly" />
                    </ToggleRow>
                    <Field
                      label={t('Kategorie der Sprachkanäle')}
                      description={t('Leer = dieselbe Kategorie wie die Suche.')}
                    >
                      <Controller
                        control={f.control}
                        name="voiceCategoryId"
                        render={({ field }) => (
                          <ChannelSelect kind="category" value={field.value} onChange={field.onChange} />
                        )}
                      />
                    </Field>
                  </>
                )}
              </Section>
            </>
          )}
        </ModuleConfigForm>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Frage des Tages */

function LastQuestion() {
  const { guildId } = useGuild();
  const settings = useSettings();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['guild', guildId, 'qotd'];
  const q = useQuery({
    queryKey: key,
    queryFn: () =>
      api<{ lastQuestion: string | null; lastPostedAt: string | null }>(`/guilds/${guildId}/qotd`),
  });
  const post = useMutation({
    mutationFn: () =>
      api<{ threadFailed?: boolean } | undefined>(`/guilds/${guildId}/qotd/post`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: key });
      if (res?.threadFailed)
        toast.error(
          t('Frage gestellt, aber ohne Thread'),
          t('Yukora fehlt das Recht „Öffentliche Threads erstellen“.'),
        );
      else toast.success(t('Frage gestellt'));
    },
    onError: (e) => toast.error(t('Frage nicht gestellt'), errorMessage(e)),
  });
  const ready = settings.data?.enabled.qotd && settings.data.configs.qotd.channelId;
  return (
    <Section
      title={t('Zuletzt gestellt')}
      actions={
        <Button size="sm" disabled={!ready} loading={post.isPending} onClick={() => post.mutate()}>
          <MessageCircleQuestion /> {t('Jetzt eine Frage stellen')}
        </Button>
      }
    >
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.lastQuestion ? (
        <div>
          <p>{q.data.lastQuestion}</p>
          {q.data.lastPostedAt && (
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(q.data.lastPostedAt).toLocaleString(intlLocale())}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('Noch keine Frage gestellt.')}</p>
      )}
      {!ready && (
        <p className="text-sm text-muted-foreground">
          {t('Schalte das Modul ein und speichere einen Kanal, dann kannst du sofort eine Frage stellen.')}
        </p>
      )}
    </Section>
  );
}

export function QotdPage() {
  const settings = useSettings();
  return (
    <>
      <PageHeader
        title={t('Frage des Tages')}
        description={t(
          'Yukora stellt jeden Tag eine Frage und bringt so Gespräche in Gang. Bis alle dran waren, wiederholt sich keine.',
        )}
        module="qotd"
      />
      <div className="space-y-6">
        <LastQuestion />
        <ModuleConfigForm module="qotd">
          {(f) => (
            <>
              <Section title={t('Zeit und Ort')}>
                <Field label={t('Kanal')}>
                  <Controller
                    control={f.control}
                    name="channelId"
                    render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
                  />
                </Field>
                <Field
                  label={t('Uhrzeit')}
                  description={t('Zeitzone: {v}', { v: settings.data?.configs.general.timezone ?? '' })}
                  error={f.formState.errors.time?.message}
                >
                  <Input type="time" className="block w-32" {...f.register('time')} />
                </Field>
                <Field label={t('Rolle erwähnen')}>
                  <Controller
                    control={f.control}
                    name="pingRoleId"
                    render={({ field }) => (
                      <RoleSelect value={field.value} onChange={field.onChange} assignableOnly={false} />
                    )}
                  />
                </Field>
                <ToggleRow
                  label={t('Thread zu jeder Frage öffnen')}
                  description={t('Die Antworten sammeln sich dort, und der Kanal bleibt übersichtlich.')}
                >
                  <FormSwitch control={f.control} name="createThread" />
                </ToggleRow>
              </Section>
              <Section
                title={t('Fragen')}
                actions={<LimitBadge used={f.watch('questions')?.length ?? 0} feature="qotd.questions" />}
              >
                <ToggleRow
                  label={t('Mitgelieferte Fragen verwenden')}
                  description={t('100 Fragen auf Deutsch und Englisch, passend zur Bot-Sprache.')}
                >
                  <FormSwitch control={f.control} name="useBuiltin" />
                </ToggleRow>
                <Field label={t('Eigene Fragen')} description={t('Eine Frage pro Zeile.')}>
                  <Controller
                    control={f.control}
                    name="questions"
                    render={({ field }) => (
                      <LinesInput
                        value={field.value}
                        onChange={field.onChange}
                        maxLength={300}
                        rows={8}
                        placeholder={t('Welches Spiel spielst du gerade?')}
                      />
                    )}
                  />
                </Field>
                {f.watch('useBuiltin') === false && f.watch('questions')?.length === 0 && (
                  <Alert variant="warning">
                    {t('Ohne mitgelieferte Fragen brauchst du mindestens eine eigene.')}
                  </Alert>
                )}
              </Section>
            </>
          )}
        </ModuleConfigForm>
      </div>
    </>
  );
}
