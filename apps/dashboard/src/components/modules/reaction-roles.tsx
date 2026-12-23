'use client';
import { t, reactionRoleInputSchema, type ReactionRoleInput } from '@nexora/shared';
import { Alert, Badge, Button, Dialog, EmptyState, Input, NativeSelect, useToast } from '@nexora/ui';
import { useMutation } from '@tanstack/react-query';
import { ChevronDown, Pencil, Plus, Send, Smile, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { renderInline } from '@/components/discord/markdown';
import { cleanMessage, MessageEditor } from '@/components/discord/message-editor';
import { MessagePreview } from '@/components/discord/message-preview';
import {
  ChannelSelect,
  DurationInput,
  Field,
  NumberInput,
  RoleMultiSelect,
  RoleSelect,
} from '@/components/forms/fields';
import { useCollection, useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { ConfirmDialog, LimitBadge, PageHeader, Section, useAtLimit } from './page';

type RR = ReactionRoleInput & { id: string; messageId: string | null };

const MODES: Record<ReactionRoleInput['mode'], string> = {
  normal: 'Normal – Rolle hinzufügen/entfernen',
  unique: 'Unique – nur eine Rolle dieser Nachricht',
  verify: 'Verify – nur hinzufügen, nie entfernen',
  reverse: 'Reverse – Reaktion entfernt die Rolle',
  binding: 'Binding – Auswahl ist endgültig',
  drop: 'Drop – nur entfernen',
};

const STYLE_CLASS: Record<string, string> = {
  primary: 'bg-[#5865f2] text-white',
  secondary: 'bg-[#4e5058] text-white',
  success: 'bg-[#248046] text-white',
  danger: 'bg-[#da373c] text-white',
};

function emptyRR(): ReactionRoleInput {
  return {
    name: t('Rollenauswahl'),
    channelId: '',
    type: 'button',
    mode: 'normal',
    message: {
      content: '',
      embed: {
        title: t('Wähle deine Rollen'),
        description: t('Klicke auf die Buttons, um Rollen zu erhalten oder zu entfernen.'),
        color: '#6366f1',
        fields: [],
        timestamp: false,
      },
    },
    options: [],
    tempDurationSeconds: 0,
    maxSelect: 25,
    requiredRoleIds: [],
    blacklistedRoleIds: [],
  };
}

function ComponentsPreview({ rr }: { rr: ReactionRoleInput }) {
  const { meta } = useGuild();
  const roleName = (id: string) => meta.roles.find((r) => r.id === id)?.name ?? t('Rolle');
  if (rr.type === 'reaction') {
    return (
      <div className="mt-2 flex flex-wrap gap-1">
        {rr.options.map((o, i) => (
          <span key={i} className="rounded-md border border-[#5865f2]/50 bg-[#5865f2]/20 px-2 py-0.5 text-sm">
            {renderInline(o.emoji ?? '')} 1
          </span>
        ))}
      </div>
    );
  }
  if (rr.type === 'select') {
    return (
      <div
        className="mt-2 flex max-w-md items-center justify-between rounded bg-[#1e1f22] px-3 py-2 text-sm"
        style={{ color: 'var(--dp-muted)' }}
      >
        {t('Rollen auswählen…')} <ChevronDown className="size-4" />
      </div>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {rr.options.map((o, i) => (
        <span
          key={i}
          className={`rounded px-3 py-1.5 text-sm font-medium ${STYLE_CLASS[o.style] ?? STYLE_CLASS.secondary}`}
        >
          {renderInline(o.emoji ?? '')} {o.label || (!o.emoji ? roleName(o.roleId) : '')}
        </span>
      ))}
    </div>
  );
}

function RREditor({
  initial,
  onClose,
  onSave,
  saving,
}: {
  initial: ReactionRoleInput;
  onClose: () => void;
  onSave: (v: ReactionRoleInput) => void;
  saving: boolean;
}) {
  const { meta } = useGuild();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ReactionRoleInput>(k: K, val: ReactionRoleInput[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const maxRoles = meta.entitlements.limits['reactionRoles.rolesPerMessage'] ?? 10;
  const setOpt = (i: number, patch: Partial<ReactionRoleInput['options'][number]>) =>
    set(
      'options',
      v.options.map((o, j) => (j === i ? { ...o, ...patch } : o)),
    );
  const submit = () => {
    const cleaned = {
      ...v,
      message: cleanMessage(v.message),
      options: v.options.map((o) => ({
        ...o,
        emoji: o.emoji?.trim() || undefined,
        label: o.label?.trim() || undefined,
        description: o.description?.trim() || undefined,
      })),
    };
    const parsed = reactionRoleInputSchema.safeParse(cleaned);
    if (!parsed.success)
      return setError(
        parsed.error.issues.map((i) => `${i.path.join('.') || 'Eingabe'}: ${i.message}`).join('; '),
      );
    setError(null);
    onSave(parsed.data);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('Reaction Roles')}
      className="max-w-5xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Abbrechen')}
          </Button>
          <Button onClick={submit} loading={saving}>
            {t('Speichern')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Name (intern)')}>
            <Input value={v.name} onChange={(e) => set('name', e.target.value)} maxLength={64} />
          </Field>
          <Field label={t('Kanal')}>
            <ChannelSelect
              value={v.channelId || null}
              onChange={(c) => set('channelId', c ?? '')}
              nullable={false}
            />
          </Field>
          <Field label={t('Typ')}>
            <NativeSelect
              value={v.type}
              onChange={(e) => set('type', e.target.value as ReactionRoleInput['type'])}
            >
              <option value="button">{t('Buttons')}</option>
              <option value="select">{t('Auswahlmenü')}</option>
              <option value="reaction">{t('Reaktionen')}</option>
            </NativeSelect>
          </Field>
          <Field label={t('Modus')} className="sm:col-span-2">
            <NativeSelect
              value={v.mode}
              onChange={(e) => set('mode', e.target.value as ReactionRoleInput['mode'])}
            >
              {Object.entries(MODES).map(([k, l]) => (
                <option key={k} value={k}>
                  {t(l)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {v.type === 'select' && (
            <Field label={t('Max. Auswahl')}>
              <NumberInput value={v.maxSelect} onChange={(n) => set('maxSelect', n)} min={1} max={25} />
            </Field>
          )}
        </div>
        <Section
          title={t('Optionen ({count}/{v})', { count: v.options.length, v: maxRoles < 0 ? 25 : maxRoles })}
          actions={
            <Button
              size="sm"
              variant="outline"
              disabled={v.options.length >= (maxRoles < 0 ? 25 : Math.min(maxRoles, 25))}
              onClick={() =>
                set('options', [
                  ...v.options,
                  { roleId: '', style: 'secondary', emoji: v.type === 'reaction' ? '✅' : undefined },
                ])
              }
            >
              <Plus /> {t('Option')}
            </Button>
          }
        >
          {v.options.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('Füge mindestens eine Rolle hinzu.')}</p>
          )}
          {v.options.map((o, i) => (
            <div
              key={i}
              className="grid items-end gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1.4fr_0.6fr_1fr_1fr_auto]"
            >
              <Field label={t('Rolle')}>
                <RoleSelect
                  value={o.roleId || null}
                  onChange={(r) => setOpt(i, { roleId: r ?? '' })}
                  nullable={false}
                />
              </Field>
              <Field label={t('Emoji')} description={t('Unicode oder <:name:id>')}>
                <Input
                  value={o.emoji ?? ''}
                  onChange={(e) => setOpt(i, { emoji: e.target.value })}
                  list="guild-emojis"
                />
              </Field>
              {v.type !== 'reaction' ? (
                <Field label={t('Beschriftung')}>
                  <Input
                    value={o.label ?? ''}
                    onChange={(e) => setOpt(i, { label: e.target.value })}
                    maxLength={80}
                  />
                </Field>
              ) : (
                <div />
              )}
              {v.type === 'button' ? (
                <Field label={t('Stil')}>
                  <NativeSelect
                    value={o.style}
                    onChange={(e) => setOpt(i, { style: e.target.value as 'primary' })}
                  >
                    <option value="primary">{t('Blau')}</option>
                    <option value="secondary">{t('Grau')}</option>
                    <option value="success">{t('Grün')}</option>
                    <option value="danger">{t('Rot')}</option>
                  </NativeSelect>
                </Field>
              ) : v.type === 'select' ? (
                <Field label={t('Beschreibung')}>
                  <Input
                    value={o.description ?? ''}
                    onChange={(e) => setOpt(i, { description: e.target.value })}
                    maxLength={100}
                  />
                </Field>
              ) : (
                <div />
              )}
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Option entfernen')}
                onClick={() =>
                  set(
                    'options',
                    v.options.filter((_, j) => j !== i),
                  )
                }
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <datalist id="guild-emojis">
            {meta.emojis.map((e) => (
              <option key={e.id} value={`<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`}>
                {e.name}
              </option>
            ))}
          </datalist>
        </Section>
        <Section title={t('Nachricht')}>
          <MessageEditor value={v.message} onChange={(m) => set('message', m)} channelId={v.channelId} />
          <div>
            <p className="mb-2 text-sm font-medium">{t('Vorschau mit Komponenten')}</p>
            <MessagePreview message={v.message} channelId={v.channelId}>
              <ComponentsPreview rr={v} />
            </MessagePreview>
          </div>
        </Section>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label={t('Temporäre Rolle')}
            description={t('0 = dauerhaft. Rolle wird nach Ablauf automatisch entfernt.')}
          >
            <DurationInput
              value={v.tempDurationSeconds}
              onChange={(n) => set('tempDurationSeconds', n ?? 0)}
            />
          </Field>
          <Field label={t('Erforderliche Rollen')}>
            <RoleMultiSelect value={v.requiredRoleIds} onChange={(r) => set('requiredRoleIds', r)} />
          </Field>
          <Field label={t('Ausgeschlossene Rollen')}>
            <RoleMultiSelect value={v.blacklistedRoleIds} onChange={(r) => set('blacklistedRoleIds', r)} />
          </Field>
        </div>
        {error && <Alert variant="error">{error}</Alert>}
      </div>
    </Dialog>
  );
}

export function ReactionRolesPage() {
  const { guildId, meta } = useGuild();
  const { list, create, update, remove, invalidate } = useCollection<RR>('/reaction-roles');
  const [editing, setEditing] = useState<{ id?: string; value: ReactionRoleInput } | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const toast = useToast();
  const items = list.data ?? [];
  const atLimit = useAtLimit('reactionRoles.messages', items.length);
  const publish = useMutation({
    mutationFn: (id: string) =>
      api<{ messageId?: string; adopted?: boolean }>(`/guilds/${guildId}/reaction-roles/${id}/publish`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: (r) => {
      if (r.adopted)
        toast.success(
          t('Rollen synchronisiert'),
          t('Die Nachricht stammt von einem anderen Autor, ihr Text lässt sich nur dort ändern.'),
        );
      else toast.success(t('Nachricht in Discord veröffentlicht'));
      void invalidate();
    },
    onError: (e) => toast.error(t('Veröffentlichen fehlgeschlagen'), errorMessage(e)),
  });
  const save = (value: ReactionRoleInput) => {
    const opts = {
      onSuccess: (row: RR) => {
        setEditing(null);
        publish.mutate(row.id);
      },
    };
    if (editing?.id) update.mutate({ id: editing.id, body: value }, opts);
    else create.mutate(value, opts);
  };
  const channelName = (id: string) => meta.channels.find((c) => c.id === id)?.name ?? 'unbekannt';
  return (
    <>
      <PageHeader
        title={t('Reaction Roles')}
        description={t(
          'Rollen per Reaktion, Button oder Auswahlmenü vergeben. Änderungen werden nach dem Speichern automatisch mit Discord synchronisiert.',
        )}
        module="reactionRoles"
      />
      <Section
        title={t('Nachrichten')}
        actions={
          <div className="flex items-center gap-2">
            <LimitBadge used={items.length} feature="reactionRoles.messages" />
            <Button size="sm" disabled={atLimit} onClick={() => setEditing({ value: emptyRR() })}>
              <Plus /> {t('Neu')}
            </Button>
          </div>
        }
      >
        {items.length === 0 && !list.isPending && (
          <EmptyState icon={<Smile />} title={t('Noch keine Reaction Roles')} />
        )}
        <ul className="space-y-2">
          {items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.name}</p>
                <div className="mt-1 flex flex-wrap gap-1 text-xs">
                  <Badge variant="secondary">#{channelName(r.channelId)}</Badge>
                  <Badge variant="outline">{r.type}</Badge>
                  <Badge variant="outline">{r.mode}</Badge>
                  <Badge variant="outline">{t('{count} Rollen', { count: r.options.length })}</Badge>
                  {r.messageId ? (
                    <Badge variant="success">{t('veröffentlicht')}</Badge>
                  ) : (
                    <Badge variant="warning">{t('nicht veröffentlicht')}</Badge>
                  )}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                loading={publish.isPending && publish.variables === r.id}
                onClick={() => publish.mutate(r.id)}
              >
                <Send /> {r.messageId ? t('Synchronisieren') : t('Veröffentlichen')}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('Bearbeiten')}
                onClick={() => setEditing({ id: r.id, value: r })}
              >
                <Pencil />
              </Button>
              <Button size="icon" variant="ghost" aria-label={t('Löschen')} onClick={() => setDel(r.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      </Section>
      {editing && (
        <RREditor
          initial={editing.value}
          onClose={() => setEditing(null)}
          onSave={save}
          saving={create.isPending || update.isPending}
        />
      )}
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('Reaction Roles löschen?')}
        description={t('Die Nachricht wird auch in Discord gelöscht.')}
        onConfirm={() => remove.mutate(del!, { onSuccess: () => setDel(null) })}
        loading={remove.isPending}
      />
    </>
  );
}
