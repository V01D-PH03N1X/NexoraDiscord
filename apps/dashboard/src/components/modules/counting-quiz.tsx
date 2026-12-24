'use client';
import { t, type QuizQuestion } from '@nexora/shared';
import { Alert, Button, EmptyState, Input, Switch, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Brain, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useController, useFieldArray, type Control } from 'react-hook-form';
import { renderInline } from '@/components/discord/markdown';
import { ChannelMultiSelect, ChannelSelect, Field, NumberInput, ToggleRow } from '@/components/forms/fields';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

/** Schalter in einer `ToggleRow`; Beschriftung kommt als aria-Attribut herein. */
export function FormSwitch({
  control,
  name,
  ...a11y
}: {
  control: object;
  name: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}) {
  return (
    <Controller
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      control={control as Control<any>}
      name={name}
      render={({ field }) => (
        <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} {...a11y} />
      )}
    />
  );
}

/* ------------------------------------------------------------------ Zählkanal */

export function CountingPage() {
  const { guildId } = useGuild();
  const q = useQuery({
    queryKey: ['guild', guildId, 'counting'],
    queryFn: () => api<{ current: number; record: number }>(`/guilds/${guildId}/counting`),
    refetchInterval: 30_000,
  });
  return (
    <>
      <PageHeader
        title={t('Zählkanal')}
        description={t(
          'Mitglieder zählen gemeinsam hoch: 1, 2, 3 und so weiter. Yukora prüft jede Zahl und merkt sich den Rekord.',
        )}
        module="counting"
      />
      <ModuleConfigForm module="counting">
        {(f) => (
          <>
            <Section title={t('Stand')} description={t('Ändern kannst du ihn in Discord mit /counting set.')}>
              {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
              {q.data && (
                <dl className="flex gap-10">
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('Letzte Zahl')}</dt>
                    <dd className="text-2xl font-semibold tabular-nums">{q.data.current}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('Rekord')}</dt>
                    <dd className="text-2xl font-semibold tabular-nums">{q.data.record}</dd>
                  </div>
                </dl>
              )}
            </Section>
            <Section title={t('Regeln')}>
              <Field
                label={t('Kanal zum Zählen')}
                description={t(
                  'Nimm einen eigenen Kanal. Dort gibt es keine XP, Trigger und Sticky Messages. Yukora braucht das Recht „Reaktionen hinzufügen“.',
                )}
              >
                <Controller
                  control={f.control}
                  name="channelId"
                  render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />}
                />
              </Field>
              <ToggleRow
                label={t('Bei einem Fehler von vorn')}
                description={t('Nach einer falschen Zahl geht es wieder bei 1 los.')}
              >
                <FormSwitch control={f.control} name="resetOnMistake" />
              </ToggleRow>
              <ToggleRow
                label={t('Mehrmals hintereinander erlauben')}
                description={t('Sonst muss nach jeder Zahl erst jemand anderes weiterzählen.')}
              >
                <FormSwitch control={f.control} name="allowSameUser" />
              </ToggleRow>
              <ToggleRow
                label={t('Nur Zahlen erlauben')}
                description={t('Löscht alle anderen Nachrichten in diesem Kanal.')}
              >
                <FormSwitch control={f.control} name="numbersOnly" />
              </ToggleRow>
            </Section>
          </>
        )}
      </ModuleConfigForm>
    </>
  );
}

/* ------------------------------------------------------------------ Quiz */

const newQuestion = (): QuizQuestion => ({ question: '', answers: ['', ''], correct: 0 });

export function QuizPage() {
  return (
    <>
      <PageHeader
        title={t('Quiz')}
        description={t(
          'Mit /quiz start stellt Yukora Fragen mit Antwortknöpfen. Richtige Antworten geben einen Punkt, die schnellste gibt zwei.',
        )}
        module="quiz"
      />
      <div className="space-y-6">
        <ModuleConfigForm module="quiz">
          {(f) =>
            f.watch('questions') && (
              <>
                <Section title={t('Ablauf')}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('Zeit zum Antworten (Sekunden)')}>
                      <Controller
                        control={f.control}
                        name="answerSeconds"
                        render={({ field }) => (
                          <NumberInput
                            value={field.value}
                            onChange={field.onChange}
                            min={10}
                            max={60}
                            className="block w-32"
                          />
                        )}
                      />
                    </Field>
                    <Field label={t('Erlaubte Kanäle')} description={t('Leer = überall.')}>
                      <Controller
                        control={f.control}
                        name="channelIds"
                        render={({ field }) => (
                          <ChannelMultiSelect kind="messages" value={field.value} onChange={field.onChange} />
                        )}
                      />
                    </Field>
                  </div>
                  <ToggleRow
                    label={t('Mitgelieferte Fragen verwenden')}
                    description={t(
                      '60 Fragen zu Natur, Technik, Geografie und Kultur, passend zur Bot-Sprache.',
                    )}
                  >
                    <FormSwitch control={f.control} name="useBuiltin" />
                  </ToggleRow>
                  {!f.watch('useBuiltin') && f.watch('questions').length === 0 && (
                    <Alert variant="warning">
                      {t('Ohne mitgelieferte Fragen brauchst du mindestens eine eigene.')}
                    </Alert>
                  )}
                </Section>
                <Questions control={f.control} errors={f.formState.errors.questions} />
              </>
            )
          }
        </ModuleConfigForm>
        <Scores />
      </div>
    </>
  );
}

function Questions({ control: formControl, errors }: { control: object; errors: unknown }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const control = formControl as Control<any>;
  const list = useFieldArray({ control, name: 'questions' });
  const full = useAtLimit('quiz.questions', list.fields.length);
  // Der Fehler einer Frage kann an ihr selbst, an einer Antwort oder an der ganzen Liste hängen
  const messageOf = (e: unknown): string | undefined => {
    if (!e || typeof e !== 'object') return undefined;
    const message = (e as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
    for (const [k, v] of Object.entries(e)) {
      const inner = k === 'ref' ? undefined : messageOf(v);
      if (inner) return inner;
    }
    return undefined;
  };
  return (
    <Section
      title={t('Eigene Fragen')}
      description={t('Markiere jeweils die richtige Antwort. Die Reihenfolge mischt Yukora.')}
      actions={<LimitBadge used={list.fields.length} feature="quiz.questions" />}
    >
      {list.fields.map((row, i) => {
        const error = messageOf((errors as unknown[] | undefined)?.[i]);
        return (
          <fieldset key={row.id} className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium">{t('Frage {n}', { n: i + 1 })}</legend>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Field label={t('Fragetext')}>
                  <Input {...control.register(`questions.${i}.question`)} maxLength={250} />
                </Field>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Frage {n} entfernen', { n: i + 1 })}
                onClick={() => list.remove(i)}
              >
                <Trash2 />
              </Button>
            </div>
            <Answers control={control} index={i} />
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {t(error)}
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
        onClick={() => list.append(newQuestion())}
      >
        <Plus /> {t('Frage hinzufügen')}
      </Button>
    </Section>
  );
}

function Answers({ control, index }: { control: object; index: number }) {
  // Jedes Feld einzeln gebunden: Ein gemeinsames Objekt überschriebe den gerade getippten Fragetext
  const c = control as Control<{ questions: QuizQuestion[] }>;
  const answers = useController({ control: c, name: `questions.${index}.answers` }).field;
  const correct = useController({ control: c, name: `questions.${index}.correct` }).field;
  const n = index + 1;
  return (
    <div className="space-y-2">
      {answers.value.map((a, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="radio"
            name={`quiz-richtig-${n}`}
            checked={correct.value === i}
            onChange={() => correct.onChange(i)}
            aria-label={t('Antwort {i} von Frage {n} ist richtig', { i: i + 1, n })}
            className="size-4 accent-[var(--color-primary)]"
          />
          <Input
            value={a}
            maxLength={80}
            placeholder={t('Antwort {i}', { i: i + 1 })}
            aria-label={t('Antwort {i} von Frage {n}', { i: i + 1, n })}
            onChange={(e) => answers.onChange(answers.value.map((x, k) => (k === i ? e.target.value : x)))}
          />
          {answers.value.length > 2 && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('Antwort {i} von Frage {n} entfernen', { i: i + 1, n })}
              onClick={() => {
                answers.onChange(answers.value.filter((_, k) => k !== i));
                if (correct.value === i) correct.onChange(0);
                else if (correct.value > i) correct.onChange(correct.value - 1);
              }}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
      {answers.value.length < 4 && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => answers.onChange([...answers.value, ''])}
        >
          <Plus /> {t('Antwort hinzufügen')}
        </Button>
      )}
    </div>
  );
}

function Scores() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const key = ['guild', guildId, 'quiz-scores'];
  const q = useQuery({
    queryKey: key,
    queryFn: () =>
      api<{ userId: string; points: number; correct: number }[]>(`/guilds/${guildId}/quiz/scores`),
  });
  const reset = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/quiz/scores`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Bestenliste geleert'));
      setAsk(false);
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(t('Aktion fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Bestenliste')}
      actions={
        (q.data?.length ?? 0) > 0 && (
          <Button size="sm" variant="outline" onClick={() => setAsk(true)}>
            <RotateCcw /> {t('Zurücksetzen')}
          </Button>
        )
      }
    >
      {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
      {q.data?.length === 0 && <EmptyState icon={<Brain />} title={t('Noch keine Punkte')} />}
      <ol className="space-y-1 text-sm">
        {q.data?.map((r, i) => (
          <li key={r.userId} className="flex gap-3 [&_span]:text-foreground">
            <span className="w-6 text-right tabular-nums">{i + 1}.</span>
            <span className="flex-1">{renderInline(`<@${r.userId}>`)}</span>
            <span className="tabular-nums">
              {t('{points} Punkte · {correct} richtig', { points: r.points, correct: r.correct })}
            </span>
          </li>
        ))}
      </ol>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        title={t('Bestenliste leeren?')}
        description={t(
          'Alle Quizpunkte dieses Servers werden gelöscht. Das lässt sich nicht rückgängig machen.',
        )}
        confirmLabel={t('Leeren')}
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
      />
    </Section>
  );
}
