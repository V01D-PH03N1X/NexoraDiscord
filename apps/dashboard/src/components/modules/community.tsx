'use client';
import { stickyInputSchema, type MessageTemplate } from '@nexora/shared';
import { Alert, Badge, Button, Dialog, EmptyState, Input, NativeSelect, Switch, Textarea, useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, MessageSquareQuote, Mic, Pencil, Pin, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { cleanMessage, MessageEditor } from '@/components/discord/message-editor';
import { ChannelMultiSelect, ChannelSelect, Field, NumberInput, RoleMultiSelect, ToggleRow } from '@/components/forms/fields';
import { useCollection, useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, ModuleConfigForm, PageHeader, Section, useAtLimit } from './page';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyForm = any;

function SwitchField({ f, name }: { f: AnyForm; name: string }) {
  return <Controller control={f.control} name={name} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />;
}

/* ------------------------------------------------------------------ Suggestions */
interface SuggestionRow {
  id: string;
  number: number;
  authorId: string | null;
  anonymous: boolean;
  content: string;
  status: string;
  upvotes: number;
  downvotes: number;
  decisionReason: string | null;
  createdAt: string;
}
const STATUS_LABEL: Record<string, string> = { PENDING: 'Offen', APPROVED: 'Angenommen', DENIED: 'Abgelehnt', CONSIDERED: 'In Prüfung', IMPLEMENTED: 'Umgesetzt' };

export function SuggestionsPage() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('PENDING');
  const [decide, setDecide] = useState<{ s: SuggestionRow; status: string } | null>(null);
  const [reason, setReason] = useState('');
  const q = useQuery({
    queryKey: ['guild', guildId, 'suggestions', status],
    queryFn: () => api<SuggestionRow[]>(`/guilds/${guildId}/suggestions${status ? `?status=${status}` : ''}`),
  });
  const mut = useMutation({
    mutationFn: () => api(`/guilds/${guildId}/suggestions/${decide!.s.id}/decision`, { method: 'POST', body: { status: decide!.status, reason: reason || null } }),
    onSuccess: () => {
      toast.success('Entscheidung gespeichert');
      setDecide(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'suggestions'] });
    },
    onError: (e) => toast.error('Fehler', errorMessage(e)),
  });
  return (
    <>
      <PageHeader title="Suggestions" description="Mitglieder reichen Vorschläge mit /suggest ein und stimmen per Button ab. Entscheidungen hier oder mit /suggestion." module="suggestions" />
      <div className="space-y-6">
        <ModuleConfigForm module="suggestions">
          {(f) => (
            <Section title="Einstellungen">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Vorschlagskanal">
                  <Controller control={f.control} name="channelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} />
                </Field>
                <Field label="Entscheidungs-Log">
                  <Controller control={f.control} name="decisionLogChannelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} />
                </Field>
                <Field label="Mindeststimmen für Entscheidung" description="0 = keine Mindestanzahl">
                  <Controller control={f.control} name="minVotesForDecision" render={({ field }) => <NumberInput value={field.value} onChange={field.onChange} min={0} max={1000} />} />
                </Field>
                <Field label="Prüferrollen" description="Dürfen mit /suggestion entscheiden">
                  <Controller control={f.control} name="reviewerRoleIds" render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />} />
                </Field>
              </div>
              <ToggleRow label="Anonyme Vorschläge erlauben">
                <SwitchField f={f} name="allowAnonymous" />
              </ToggleRow>
              <ToggleRow label="Autor bei Entscheidung per DM benachrichtigen">
                <SwitchField f={f} name="dmOnDecision" />
              </ToggleRow>
              <ToggleRow label="Diskussions-Thread erstellen">
                <SwitchField f={f} name="createThread" />
              </ToggleRow>
            </Section>
          )}
        </ModuleConfigForm>
        <Section
          title="Vorschläge"
          actions={
            <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" aria-label="Status filtern">
              <option value="">Alle</option>
              {Object.entries(STATUS_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          }
        >
          {q.isError && <Alert variant="error">{errorMessage(q.error)}</Alert>}
          {q.data?.length === 0 && <EmptyState icon={<MessageSquareQuote />} title="Keine Vorschläge" />}
          <ul className="space-y-2">
            {q.data?.map((s) => (
              <li key={s.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono">#{s.number}</span>
                  <Badge variant={s.status === 'APPROVED' || s.status === 'IMPLEMENTED' ? 'success' : s.status === 'DENIED' ? 'destructive' : 'secondary'}>{STATUS_LABEL[s.status]}</Badge>
                  <span className="text-muted-foreground">
                    Dafür {s.upvotes} · Dagegen {s.downvotes}
                  </span>
                  <span className="text-muted-foreground">{s.anonymous ? 'anonym' : s.authorId}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{s.content}</p>
                {s.decisionReason && <p className="mt-1 text-xs text-muted-foreground">Begründung: {s.decisionReason}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['APPROVED', 'DENIED', 'CONSIDERED', 'IMPLEMENTED'] as const).map((st) => (
                    <Button key={st} size="sm" variant="outline" disabled={s.status === st} onClick={() => setDecide({ s, status: st })}>
                      {STATUS_LABEL[st]}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      <Dialog
        open={Boolean(decide)}
        onOpenChange={(o) => !o && setDecide(null)}
        title={`Vorschlag #${decide?.s.number}: ${STATUS_LABEL[decide?.status ?? ''] ?? ''}`}
        footer={
          <Button onClick={() => mut.mutate()} loading={mut.isPending}>
            <Check /> Bestätigen
          </Button>
        }
      >
        <Field label="Begründung (optional)">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} />
        </Field>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ Starboard */
interface StarRow {
  sourceMessageId: string;
  sourceChannelId: string;
  authorId: string;
  stars: number;
  createdAt: string;
}

export function StarboardPage() {
  const { guildId, meta } = useGuild();
  const q = useQuery({ queryKey: ['guild', guildId, 'starboard'], queryFn: () => api<StarRow[]>(`/guilds/${guildId}/starboard`) });
  return (
    <>
      <PageHeader title="Starboard" description="Nachrichten mit genügend Reaktionen werden in einem eigenen Kanal hervorgehoben." module="starboard" />
      <div className="space-y-6">
        <ModuleConfigForm module="starboard">
          {(f) => (
            <Section title="Einstellungen">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Starboard-Kanal">
                  <Controller control={f.control} name="channelId" render={({ field }) => <ChannelSelect value={field.value} onChange={field.onChange} />} />
                </Field>
                <Field label="Emoji" description="Unicode oder <:name:id>">
                  <Input {...f.register('emoji')} maxLength={64} className="w-40" />
                </Field>
                <Field label="Schwelle">
                  <Controller control={f.control} name="threshold" render={({ field }) => <NumberInput value={field.value} onChange={field.onChange} min={1} max={100} />} />
                </Field>
                <Field label="Farbe">
                  <Controller
                    control={f.control}
                    name="color"
                    render={({ field }) => <input type="color" aria-label="Farbe" value={field.value ?? '#f59e0b'} onChange={(e) => field.onChange(e.target.value)} className="h-9 w-12 rounded border border-input" />}
                  />
                </Field>
                <Field label="Ignorierte Kanäle">
                  <Controller control={f.control} name="ignoredChannelIds" render={({ field }) => <ChannelMultiSelect value={field.value} onChange={field.onChange} />} />
                </Field>
                <Field label="Ignorierte Rollen">
                  <Controller control={f.control} name="ignoredRoleIds" render={({ field }) => <RoleMultiSelect value={field.value} onChange={field.onChange} />} />
                </Field>
              </div>
              <ToggleRow label="Eigene Nachrichten zählen (Self-Star)">
                <SwitchField f={f} name="allowSelfStar" />
              </ToggleRow>
              <ToggleRow label="Unter Schwelle wieder entfernen">
                <SwitchField f={f} name="removeBelowThreshold" />
              </ToggleRow>
              <ToggleRow label="NSFW-Kanäle zulassen">
                <SwitchField f={f} name="allowNsfw" />
              </ToggleRow>
            </Section>
          )}
        </ModuleConfigForm>
        <Section title="Top-Einträge">
          {q.data?.length === 0 && <EmptyState icon={<Star />} title="Noch keine Einträge" />}
          <ul className="divide-y divide-border text-sm">
            {q.data?.map((e) => (
              <li key={e.sourceMessageId} className="flex items-center gap-3 py-2">
                <Badge variant="warning">{e.stars} Sterne</Badge>
                <span className="text-muted-foreground">#{meta.channels.find((c) => c.id === e.sourceChannelId)?.name ?? 'unbekannt'}</span>
                <span className="font-mono text-xs">{e.authorId}</span>
                <a className="ml-auto text-xs text-primary hover:underline" href={`https://discord.com/channels/${guildId}/${e.sourceChannelId}/${e.sourceMessageId}`} target="_blank" rel="noopener noreferrer">
                  Öffnen
                </a>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Sticky Messages */
interface StickyRow {
  id: string;
  channelId: string;
  message: MessageTemplate;
  enabled: boolean;
  repostAfterMessages: number;
}
type StickyDraft = Omit<StickyRow, 'id'> & { id?: string };

export function StickyPage() {
  const { meta } = useGuild();
  const { list, create, update, remove } = useCollection<StickyRow>('/sticky');
  const [edit, setEdit] = useState<StickyDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const items = list.data ?? [];
  const atLimit = useAtLimit('sticky.count', items.length);
  const save = () => {
    if (!edit) return;
    const { id, ...rest } = edit;
    const parsed = stickyInputSchema.safeParse({ ...rest, message: cleanMessage(rest.message) });
    if (!parsed.success) return setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    setError(null);
    const opts = { onSuccess: () => setEdit(null) };
    if (id) update.mutate({ id, body: parsed.data }, opts);
    else create.mutate(parsed.data, opts);
  };
  return (
    <>
      <PageHeader title="Sticky Messages" description="Eine Nachricht bleibt immer am Ende des Kanals; der Bot postet sie nach neuen Nachrichten erneut." module="sticky" />
      <Section
        title="Sticky Messages"
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={items.length} feature="sticky.count" />
            <Button size="sm" disabled={atLimit} onClick={() => setEdit({ channelId: '', message: { content: '' }, enabled: true, repostAfterMessages: 1 })}>
              <Plus /> Neu
            </Button>
          </div>
        }
      >
        {items.length === 0 && !list.isPending && <EmptyState icon={<Pin />} title="Keine Sticky Messages" />}
        <ul className="space-y-2">
          {items.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">#{meta.channels.find((c) => c.id === s.channelId)?.name ?? 'unbekannt'}</p>
                <p className="truncate text-sm text-muted-foreground">{s.message.content || s.message.embed?.title || 'Embed'}</p>
              </div>
              <Switch
                checked={s.enabled}
                aria-label="Aktiv"
                onCheckedChange={(v) => update.mutate({ id: s.id, body: { channelId: s.channelId, repostAfterMessages: s.repostAfterMessages, enabled: v, message: cleanMessage(s.message) } })}
              />
              <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => setEdit(s)}>
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label="Löschen" onClick={() => setDel(s.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {edit && (
        <Dialog
          open
          onOpenChange={(o) => !o && setEdit(null)}
          title="Sticky Message"
          className="max-w-5xl"
          footer={
            <Button onClick={save} loading={create.isPending || update.isPending}>
              Speichern
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kanal">
                <ChannelSelect value={edit.channelId || null} onChange={(v) => setEdit({ ...edit, channelId: v ?? '' })} nullable={false} />
              </Field>
              <Field label="Erneut posten nach … Nachrichten" description="Schont Rate Limits in aktiven Kanälen.">
                <NumberInput value={edit.repostAfterMessages} onChange={(n) => setEdit({ ...edit, repostAfterMessages: n })} min={1} max={50} />
              </Field>
            </div>
            <MessageEditor value={edit.message} onChange={(m) => setEdit({ ...edit, message: m })} />
            {error && <Alert variant="error">{error}</Alert>}
          </div>
        </Dialog>
      )}
      <ConfirmDialog open={Boolean(del)} onOpenChange={(o) => !o && setDel(null)} title="Sticky Message löschen?" onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })} loading={remove.isPending} />
    </>
  );
}

/* ------------------------------------------------------------------ Temp Channels */
export function TempChannelsPage() {
  const { guildId, meta } = useGuild();
  const limit = meta.entitlements.limits['tempChannels.generators'] ?? 1;
  const active = useQuery({
    queryKey: ['guild', guildId, 'temp-channels'],
    queryFn: () => api<{ channelId: string; ownerId: string; createdAt: string }[]>(`/guilds/${guildId}/temp-channels`),
  });
  return (
    <>
      <PageHeader title="Temp Channels" description="Mitglieder betreten einen Lobby-Sprachkanal und erhalten einen eigenen, temporären Kanal, der beim Verlassen gelöscht wird." module="tempChannels" />
      <div className="space-y-6">
        <ModuleConfigForm module="tempChannels">{(f) => <TempForm f={f} limit={limit} />}</ModuleConfigForm>
        <Section title="Aktive temporäre Kanäle">
          {active.data?.length === 0 && <EmptyState icon={<Mic />} title="Keine aktiven Kanäle" />}
          <ul className="divide-y divide-border text-sm">
            {active.data?.map((c) => (
              <li key={c.channelId} className="flex justify-between py-2">
                <span>{meta.channels.find((x) => x.id === c.channelId)?.name ?? c.channelId}</span>
                <span className="font-mono text-xs text-muted-foreground">Besitzer {c.ownerId}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}

function TempForm({ f, limit }: { f: AnyForm; limit: number }) {
  const gens = useFieldArray({ control: f.control, name: 'generators' });
  return (
    <Section
      title="Generatoren"
      description={`${gens.fields.length} / ${limit < 0 ? '∞' : limit}`}
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={limit >= 0 && gens.fields.length >= limit}
          onClick={() => gens.append({ id: crypto.randomUUID().slice(0, 12), lobbyChannelId: '', categoryId: null, nameTemplate: "{user(name)}'s Kanal", userLimit: 0, createTextChannel: false, ownerCanManage: true })}
        >
          <Plus /> Generator
        </Button>
      }
    >
      {gens.fields.length === 0 && <p className="text-sm text-muted-foreground">Noch kein Generator eingerichtet.</p>}
      {gens.fields.map((g, i) => (
        <div key={g.id} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
          <Field label="Lobby-Sprachkanal">
            <Controller control={f.control} name={`generators.${i}.lobbyChannelId`} render={({ field }) => <ChannelSelect kind="voice" value={field.value || null} onChange={(v) => field.onChange(v ?? '')} nullable={false} />} />
          </Field>
          <Field label="Kategorie" description="Leer = Kategorie der Lobby">
            <Controller control={f.control} name={`generators.${i}.categoryId`} render={({ field }) => <ChannelSelect kind="category" value={field.value} onChange={field.onChange} />} />
          </Field>
          <Field label="Name" description="{user(name)}">
            <Input {...f.register(`generators.${i}.nameTemplate`)} maxLength={90} />
          </Field>
          <Field label="Benutzerlimit" description="0 = unbegrenzt">
            <Controller control={f.control} name={`generators.${i}.userLimit`} render={({ field }) => <NumberInput value={field.value} onChange={field.onChange} min={0} max={99} />} />
          </Field>
          <ToggleRow label="Besitzer darf Kanal verwalten">
            <SwitchField f={f} name={`generators.${i}.ownerCanManage`} />
          </ToggleRow>
          <ToggleRow label="Zusätzlichen Textkanal erstellen">
            <SwitchField f={f} name={`generators.${i}.createTextChannel`} />
          </ToggleRow>
          <div className="sm:col-span-2">
            <Button size="sm" variant="ghost" onClick={() => gens.remove(i)}>
              <Trash2 /> Generator entfernen
            </Button>
          </div>
        </div>
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ Fun */
export const FUN_COMMANDS = ['8ball', 'roll', 'coinflip', 'choose', 'poll'];

export function FunPage() {
  return (
    <>
      <PageHeader title="Fun" description="Unterhaltungsbefehle. Einzelne Befehle können deaktiviert werden; das gesamte Modul über den Schalter oben." module="fun" />
      <ModuleConfigForm module="fun">
        {(f) => (
          <Section title="Befehle">
            <Controller
              control={f.control}
              name="disabledCommands"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-3">
                  {FUN_COMMANDS.map((c) => (
                    <ToggleRow key={c} label={`/${c}`}>
                      <Switch checked={!field.value.includes(c)} onCheckedChange={(on) => field.onChange(on ? field.value.filter((x: string) => x !== c) : [...field.value, c])} />
                    </ToggleRow>
                  ))}
                </div>
              )}
            />
          </Section>
        )}
      </ModuleConfigForm>
    </>
  );
}
