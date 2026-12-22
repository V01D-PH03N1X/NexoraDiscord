'use client';
import {
  CARL_LOG_GROUPS,
  convertCarlTagScript,
  customCommandInputSchema,
  decodeCarlLogCode,
  loggingConfigSchema,
  levelsConfigSchema,
  mergeLogRoutes,
  parseLevelLines,
  reactionRoleInputSchema,
  t,
  unescapeCarlMarkdown,
  welcomeConfigSchema,
  type CarlConversion,
  type CarlLogGroup,
  type CarlLeaderboardEntry,
  type CarlReactionMessage,
  type CarlReactionResult,
  type ReactionRoleInput,
} from '@nexora/shared';
import { Alert, Badge, Button, Input, NativeSelect, Switch, Textarea, useToast } from '@nexora/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChannelSelect, Field, RoleSelect, ToggleRow } from '@/components/forms/fields';
import { useGuild, type GuildSettingsDTO } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { PageHeader, Section } from './page';

/** Rollen und Kanäle für die Auflösung von Namen in Carl-bot-Texten. */
function useConvert() {
  const { meta } = useGuild();
  return (text: string, vars?: Record<string, string>) =>
    convertCarlTagScript(text, { refs: { roles: meta.roles, channels: meta.channels }, vars });
}

const hasIssues = (c: CarlConversion) => c.unsupported.length > 0 || c.unresolved.length > 0;

function Issues({ result, hint }: { result: CarlConversion; hint: string }) {
  if (!hasIssues(result)) return null;
  return (
    <Alert variant="warning" title={t('Bitte von Hand prüfen')}>
      <p>{hint}</p>
      {result.unsupported.length > 0 && (
        <p className="mt-1">
          {t('Nicht übertragbar:')}{' '}
          {result.unsupported.map((u) => (
            <code key={u} className="mr-2 break-all">
              {u}
            </code>
          ))}
        </p>
      )}
      {result.unresolved.length > 0 && (
        <p className="mt-1">
          {t('Rolle oder Kanal nicht gefunden: {v}', { v: result.unresolved.join(', ') })}
        </p>
      )}
    </Alert>
  );
}

/** Lädt den aktuellen Stand frisch, damit beim Zusammenführen nichts Neueres verloren geht. */
function useMergeSave() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  return {
    load: () => api<GuildSettingsDTO>(`/guilds/${guildId}/modules`),
    save: (module: string, config: unknown) =>
      api(`/guilds/${guildId}/modules/${module}`, { method: 'PUT', body: { config } }),
    done: () => qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] }),
  };
}

/* ------------------------------------------------------------------ Reaction Roles */

const MODES: Record<ReactionRoleInput['mode'], string> = {
  normal: 'normal',
  unique: 'unique',
  verify: 'verify',
  reverse: 'reversed',
  binding: 'binding',
  drop: 'drop',
};

function ReactionMessageCard({ message, onDone }: { message: CarlReactionMessage; onDone: () => void }) {
  const { guildId, meta } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(() => (message.text?.split('\n')[0] || t('Rollenauswahl')).slice(0, 64));
  const [mode, setMode] = useState<ReactionRoleInput['mode']>('normal');
  const [roles, setRoles] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(message.reactions.map((r) => [r.emoji, r.suggestedRoleId])),
  );
  const options = message.reactions.flatMap((r) => {
    const roleId = roles[r.emoji];
    return roleId ? [{ emoji: r.emoji, roleId, style: 'secondary' as const }] : [];
  });
  const adopt = useMutation({
    mutationFn: () => {
      const parsed = reactionRoleInputSchema.safeParse({
        name,
        channelId: message.channelId,
        type: 'reaction',
        mode,
        message: { content: message.text?.trim() || t('Reagiere, um Rollen zu erhalten.') },
        options,
      });
      if (!parsed.success) throw new Error(parsed.error.issues.map((i) => t(i.message)).join('; '));
      return api(`/guilds/${guildId}/reaction-roles/adopt`, {
        method: 'POST',
        body: { ...parsed.data, messageId: message.messageId },
      });
    },
    onSuccess: () => {
      toast.success(t('Reaction Role übernommen'));
      void qc.invalidateQueries({ queryKey: ['guild', guildId, '/reaction-roles'] });
      onDone();
    },
    onError: (e) => toast.error(t('Übernehmen fehlgeschlagen'), errorMessage(e)),
  });
  const channel = meta.channels.find((c) => c.id === message.channelId)?.name ?? message.channelId;
  return (
    <li className="space-y-4 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">#{channel}</Badge>
        <a
          className="text-sm text-primary underline"
          href={`https://discord.com/channels/${guildId}/${message.channelId}/${message.messageId}`}
          target="_blank"
          rel="noreferrer"
        >
          {t('In Discord ansehen')}
        </a>
        {message.linked && <Badge variant="success">{t('übernommen')}</Badge>}
      </div>
      <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">
        {message.fromBot
          ? message.text
          : t('Text wird nicht angezeigt, weil die Nachricht von einem Mitglied stammt.')}
      </p>
      {!message.linked && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Name (intern)')}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} />
            </Field>
            <Field label={t('Typ bei Carl-bot')} description={t('Steht in /reactionrole show.')}>
              <NativeSelect
                value={mode}
                onChange={(e) => setMode(e.target.value as ReactionRoleInput['mode'])}
              >
                {Object.entries(MODES).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {message.reactions.map((r) => (
              <Field
                key={r.emoji}
                label={t('Rolle für {emoji}', { emoji: r.emoji.replace(/^<a?(:\w+:)\d+>$/, '$1') })}
                description={
                  r.suggestedRoleId && !message.fromOverview
                    ? t('Aus dem Text erkannt, bitte prüfen.')
                    : undefined
                }
              >
                <RoleSelect
                  value={roles[r.emoji]}
                  onChange={(v) => setRoles((s) => ({ ...s, [r.emoji]: v }))}
                />
              </Field>
            ))}
          </div>
          <Button onClick={() => adopt.mutate()} loading={adopt.isPending} disabled={options.length === 0}>
            <Check /> {t('Nachricht übernehmen')}
          </Button>
        </>
      )}
    </li>
  );
}

function ReactionRolesImport() {
  const { guildId } = useGuild();
  const [channelId, setChannelId] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [found, setFound] = useState<CarlReactionResult | null>(null);
  const search = useMutation({
    mutationFn: (body: { link: string } | { channelId: string }) =>
      api<CarlReactionResult>(`/guilds/${guildId}/import/reaction-messages`, { method: 'POST', body }),
    onSuccess: setFound,
    onError: () => setFound(null),
  });
  return (
    <Section
      title={t('Reaction Roles')}
      description={t(
        'Nexora betreibt deine vorhandenen Nachrichten weiter. Text und Reaktionen bleiben, wie sie sind.',
      )}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Field
            label={t('Nachrichtenlink')}
            description={t(
              'Am schnellsten: /reactionrole show ausführen und den Link zur Antwort einfügen. Nexora findet dann alle Nachrichten samt Rollen. Der Link zu einer einzelnen Nachricht geht auch.',
            )}
          >
            <Input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://discord.com/channels/…"
            />
          </Field>
          <Button
            variant="outline"
            disabled={!link.trim() || search.isPending}
            onClick={() => search.mutate({ link })}
          >
            <Search /> {t('Nachricht laden')}
          </Button>
        </div>
        <div className="space-y-2">
          <Field
            label={t('Oder Kanal durchsuchen')}
            description={t('Findet Bot-Nachrichten mit Reaktionen unter den letzten 100 Nachrichten.')}
          >
            <ChannelSelect value={channelId} onChange={setChannelId} />
          </Field>
          <Button
            variant="outline"
            disabled={!channelId || search.isPending}
            onClick={() => search.mutate({ channelId: channelId! })}
          >
            <Search /> {t('Kanal durchsuchen')}
          </Button>
        </div>
      </div>
      {search.isError && <Alert variant="error">{errorMessage(search.error)}</Alert>}
      {found?.messages.length === 0 && found.missing.length === 0 && (
        <Alert variant="info">
          {t('Keine passenden Nachrichten gefunden. Nutze bei älteren Nachrichten den Link.')}
        </Alert>
      )}
      {found && found.missing.length > 0 && (
        <Alert variant="warning" title={t('Nicht gefunden')}>
          {t('Diese Nachrichten sind gelöscht oder in einem Kanal, den Nexora nicht lesen kann: {v}', {
            v: found.missing.join(', '),
          })}
        </Alert>
      )}
      {found && found.messages.length > 0 && (
        <ul className="space-y-3">
          {found.messages.map((m) => (
            <ReactionMessageCard
              key={m.messageId}
              message={m}
              onDone={() =>
                setFound((s) => ({
                  ...s!,
                  messages: s!.messages.map((x) =>
                    x.messageId === m.messageId ? { ...x, linked: true } : x,
                  ),
                }))
              }
            />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {t(
          'Nicht übertragbar: Rollenlimits (limit, maxroles) und verknüpfte Nachrichten (link). Pro Nachricht sind höchstens 20 Reaktionen möglich.',
        )}
      </p>
    </Section>
  );
}

/* ------------------------------------------------------------------ Tags */

function TagsImport() {
  const { guildId } = useGuild();
  const convert = useConvert();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [raw, setRaw] = useState(true);
  const result = convert(raw ? unescapeCarlMarkdown(content) : content);
  const review = hasIssues(result);
  const save = useMutation({
    mutationFn: () => {
      const parsed = customCommandInputSchema.safeParse({
        name: name.trim().toLowerCase(),
        kind: 'tag',
        responses: [result.output],
        allowedChannelIds: result.allowedChannelIds,
        deniedChannelIds: result.deniedChannelIds,
        enabled: !review,
      });
      if (!parsed.success)
        throw new Error(parsed.error.issues.map((i) => `${String(i.path[0])}: ${t(i.message)}`).join('; '));
      return api(`/guilds/${guildId}/custom-commands`, { method: 'POST', body: parsed.data });
    },
    onSuccess: () => {
      toast.success(review ? t('Tag gespeichert, aber noch ausgeschaltet') : t('Tag übernommen'));
      void qc.invalidateQueries({ queryKey: ['guild', guildId, '/custom-commands'] });
      setName('');
      setContent('');
    },
    onError: (e) => toast.error(t('Übernehmen fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Tags')}
      description={t(
        'Hol dir den Quelltext mit /tag raw oder aus dem Carl-bot-Dashboard. Nexora übersetzt die Variablen.',
      )}
    >
      <Field
        label={t('Name des Tags')}
        description={t('Kleinbuchstaben, Zahlen, - und _, höchstens 32 Zeichen.')}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
      </Field>
      <Field label={t('Quelltext')}>
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={5}
          className="font-mono"
          placeholder="Hi {mention}!"
        />
      </Field>
      <ToggleRow
        label={t('Aus /tag raw kopiert')}
        description={t('Entfernt die Backslashes vor Sonderzeichen. Bei Text aus dem Dashboard ausschalten.')}
      >
        <Switch checked={raw} onCheckedChange={setRaw} />
      </ToggleRow>
      {result.output && (
        <div>
          <p className="mb-1 text-sm font-medium">{t('Ergebnis')}</p>
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">
            {result.output}
          </pre>
        </div>
      )}
      <Issues
        result={result}
        hint={t(
          'Der Tag wird ausgeschaltet gespeichert, damit nichts Falsches passiert. Passe ihn unter „Custom Commands“ an und schalte ihn dann ein.',
        )}
      />
      <Button
        onClick={() => save.mutate()}
        loading={save.isPending}
        disabled={!name.trim() || !result.output}
      >
        <Check /> {t('Tag übernehmen')}
      </Button>
    </Section>
  );
}

/* ------------------------------------------------------------------ Level */

const EXAMPLE = '123456789012345678; 12500 XP\nbenutzername; Level 14';

function LevelsImport() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [adoptCurve, setAdoptCurve] = useState(true);
  const [overwrite, setOverwrite] = useState(false);
  const [ids, setIds] = useState<Record<string, string | null>>({});
  const lines = useMemo(() => parseLevelLines(text), [text]);
  const rows = lines.map((l) => ({ ...l, userId: l.userId ?? (l.name ? ids[l.name] : undefined) }));
  const names = [...new Set(lines.flatMap((l) => (l.name && !(l.name in ids) ? [l.name] : [])))];
  const hasValue = (l: (typeof rows)[number]) => l.xp !== undefined || l.level !== undefined;
  const seen = new Set<string>();
  const ready: typeof rows = [];
  const bad: string[] = [];
  for (const r of rows) {
    if (!hasValue(r)) bad.push(t('Zeile {line}: Wert nicht erkannt', { line: r.line }));
    else if (r.userId === null)
      bad.push(t('Zeile {line}: „{name}“ nicht eindeutig gefunden', { line: r.line, name: r.name ?? '' }));
    else if (r.userId && seen.has(r.userId))
      bad.push(t('Zeile {line}: Mitglied kommt doppelt vor', { line: r.line }));
    else if (r.userId) {
      seen.add(r.userId);
      ready.push(r);
    }
  }
  const load = useMutation({
    mutationFn: () =>
      api<CarlLeaderboardEntry[]>(`/guilds/${guildId}/import/leaderboard`, {
        method: 'POST',
        body: { link },
      }),
    onSuccess: (entries) => {
      const known = new Set(lines.map((l) => l.userId));
      const fresh = entries.filter((e) => !known.has(e.userId));
      const added = fresh.map(
        (e) => `${e.userId}; ${e.xp !== undefined ? `${e.xp} XP` : `Level ${e.level}`}`,
      );
      setText((s) => [s.trimEnd(), ...added].filter(Boolean).join('\n'));
      toast.success(t('{count} neue Zeilen eingelesen', { count: fresh.length }));
    },
    onError: (e) => toast.error(t('Einlesen fehlgeschlagen'), errorMessage(e)),
  });
  const resolve = useMutation({
    // Die API nimmt höchstens 10 Namen auf einmal
    mutationFn: async () => {
      for (let i = 0; i < names.length; i += 10) {
        const part = await api<Record<string, string | null>>(`/guilds/${guildId}/import/resolve-members`, {
          method: 'POST',
          body: { names: names.slice(i, i + 10) },
        });
        setIds((s) => ({ ...s, ...part }));
      }
    },
    onError: (e) => toast.error(t('Suche fehlgeschlagen'), errorMessage(e)),
  });
  const save = useMutation({
    mutationFn: () =>
      api<{ imported: number; kept: number }>(`/guilds/${guildId}/import/levels`, {
        method: 'POST',
        body: {
          entries: ready.map((r) => ({ userId: r.userId, xp: r.xp, level: r.level })),
          adoptCurve,
          overwrite,
        },
      }),
    onSuccess: (r) => {
      toast.success(
        t('{imported} Mitglieder übernommen', { imported: r.imported }),
        r.kept > 0
          ? t('{kept} hatten in Nexora schon gleich viel oder mehr XP.', { kept: r.kept })
          : undefined,
      );
      setText('');
      void qc.invalidateQueries({ queryKey: ['guild', guildId] });
    },
    onError: (e) => toast.error(t('Übernehmen fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Levels & XP')}
      description={t('Eine Zeile pro Mitglied: ID oder Benutzername, Semikolon, dann XP oder Level.')}
    >
      <Field
        label={t('Link zur Rangliste')}
        description={t(
          'Führe /level leaderboard aus und füge den Link zur Antwort ein. Bei mehreren Seiten: in Discord auf „Next“ klicken und hier erneut einlesen.',
        )}
      >
        <Input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://discord.com/channels/…"
        />
      </Field>
      <Button
        variant="outline"
        onClick={() => load.mutate()}
        loading={load.isPending}
        disabled={!link.trim()}
      >
        <Search /> {t('Seite einlesen')}
      </Button>
      <Field
        label={t('Rangliste')}
        description={t(
          'Eingelesene Zeilen erscheinen hier. Du kannst sie ändern oder eigene ergänzen, höchstens 1000 auf einmal.',
        )}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          className="font-mono"
          placeholder={EXAMPLE}
        />
      </Field>
      <ToggleRow
        label={t('Levelkurve von Carl-bot übernehmen')}
        description={t(
          'Stellt Basis 100 und Zuwachs 5 ein. Damit ergeben gleich viele XP genau dasselbe Level. Level bestehender Mitglieder werden neu berechnet.',
        )}
      >
        <Switch checked={adoptCurve} onCheckedChange={setAdoptCurve} />
      </ToggleRow>
      <ToggleRow
        label={t('Vorhandene Werte ersetzen')}
        description={t('Aus = der höhere XP-Wert bleibt erhalten.')}
      >
        <Switch checked={overwrite} onCheckedChange={setOverwrite} />
      </ToggleRow>
      {names.length > 0 && (
        <Button variant="outline" onClick={() => resolve.mutate()} loading={resolve.isPending}>
          <Search /> {t('{count} Namen auf dem Server suchen', { count: names.length })}
        </Button>
      )}
      {lines.length > 0 && (
        <p className="text-sm" role="status">
          {t('{ready} von {count} Zeilen bereit', { ready: ready.length, count: lines.length })}
        </p>
      )}
      {bad.length > 0 && (
        <Alert variant="warning" title={t('Diese Zeilen werden übersprungen')}>
          <ul>
            {bad.slice(0, 20).map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          {bad.length > 20 && <p>{t('… und {count} weitere', { count: bad.length - 20 })}</p>}
        </Alert>
      )}
      <Button
        onClick={() => save.mutate()}
        loading={save.isPending}
        disabled={ready.length === 0 || ready.length > 1000}
      >
        <Check /> {t('Level übernehmen')}
      </Button>
    </Section>
  );
}

/* ------------------------------------------------------------------ Logging */

const LOG_LABELS: Record<CarlLogGroup, string> = {
  message: 'Nachrichten',
  member: 'Mitglieder',
  join: 'Beitritt & Austritt',
  server: 'Server',
  voice: 'Sprachkanäle',
};

function LoggingImport() {
  const { load, save, done } = useMergeSave();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [channels, setChannels] = useState<Partial<Record<CarlLogGroup, string | null>>>({});
  const decoded = useMemo(() => decodeCarlLogCode(code), [code]);
  const groups = decoded ? CARL_LOG_GROUPS.filter((g) => decoded.events[g].length > 0) : [];
  const apply = useMutation({
    mutationFn: async () => {
      const current = (await load()).configs.logging;
      await save(
        'logging',
        loggingConfigSchema.parse({
          ...current,
          routes: mergeLogRoutes(current.routes, decoded!.events, channels),
        }),
      );
    },
    onSuccess: () => {
      toast.success(t('Logging übernommen'));
      setCode('');
      setChannels({});
      void done();
    },
    onError: (e) => toast.error(t('Übernehmen fehlgeschlagen'), errorMessage(e)),
  });
  return (
    <Section
      title={t('Logging')}
      description={t('Führe /log export aus und füge die Zahl hier ein. Bestehende Log-Kanäle bleiben.')}
    >
      <Field
        label={t('Code aus /log export')}
        error={
          code.trim() && !decoded ? 'Das ist kein gültiger Code. Erwartet wird nur eine Zahl.' : undefined
        }
      >
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          placeholder="1023"
          className="max-w-xs"
        />
      </Field>
      {decoded && decoded.unsupported.length > 0 && (
        <Alert variant="info">
          {t('In Nexora nicht vorhanden: {v}', { v: decoded.unsupported.join(', ') })}
        </Alert>
      )}
      {groups.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            {t('Der Code enthält keine Kanäle. Wähle sie bitte aus; ohne Kanal wird die Gruppe ausgelassen.')}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <Field
                key={g}
                label={t(LOG_LABELS[g])}
                description={t('{count} Ereignisse', { count: decoded!.events[g].length })}
              >
                <ChannelSelect value={channels[g]} onChange={(v) => setChannels((s) => ({ ...s, [g]: v }))} />
              </Field>
            ))}
          </div>
          <Button
            onClick={() => apply.mutate()}
            loading={apply.isPending}
            disabled={!groups.some((g) => channels[g])}
          >
            <Check /> {t('Logging übernehmen')}
          </Button>
        </>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ Texte */

const TEXTS = [
  { key: 'welcome', label: 'Willkommensnachricht' },
  { key: 'dm', label: 'Direktnachricht beim Beitritt' },
  { key: 'farewell', label: 'Abschiedsnachricht' },
  { key: 'ban', label: 'Bann-Nachricht' },
  { key: 'levelUp', label: 'Level-Up-Nachricht' },
] as const;
type TextKey = (typeof TEXTS)[number]['key'];

function TextsImport() {
  const { load, save, done } = useMergeSave();
  const convert = useConvert();
  const toast = useToast();
  const [texts, setTexts] = useState<Partial<Record<TextKey, string>>>({});
  const [welcomeChannel, setWelcomeChannel] = useState<string | null>(null);
  const [farewellChannel, setFarewellChannel] = useState<string | null>(null);
  const results = Object.fromEntries(
    TEXTS.map(({ key }) => [
      key,
      convert(texts[key] ?? '', key === 'levelUp' ? { lvl: '{level}', level: '{level}' } : undefined),
    ]),
  ) as Record<TextKey, CarlConversion>;
  const filled = (k: TextKey) => results[k].output.length > 0;
  const message = (k: TextKey) => ({ content: results[k].output });
  const enabled = (k: TextKey) => !hasIssues(results[k]);
  const missingChannel =
    (filled('welcome') && !welcomeChannel) || ((filled('farewell') || filled('ban')) && !farewellChannel);
  const apply = useMutation({
    mutationFn: async () => {
      const { welcome, levels } = (await load()).configs;
      if (filled('welcome') || filled('dm') || filled('farewell') || filled('ban'))
        await save(
          'welcome',
          welcomeConfigSchema.parse({
            ...welcome,
            messages: filled('welcome')
              ? [
                  ...welcome.messages,
                  {
                    id: crypto.randomUUID(),
                    enabled: enabled('welcome'),
                    channelId: welcomeChannel,
                    message: message('welcome'),
                  },
                ]
              : welcome.messages,
            ...(filled('dm') ? { dm: { enabled: enabled('dm'), message: message('dm') } } : {}),
            ...(filled('farewell')
              ? {
                  farewell: {
                    enabled: enabled('farewell'),
                    channelId: farewellChannel,
                    message: message('farewell'),
                  },
                }
              : {}),
            ...(filled('ban')
              ? {
                  banAnnouncement: {
                    enabled: enabled('ban'),
                    channelId: farewellChannel,
                    message: message('ban'),
                  },
                }
              : {}),
          }),
        );
      if (filled('levelUp'))
        await save(
          'levels',
          levelsConfigSchema.parse({
            ...levels,
            announce: { ...levels.announce, message: results.levelUp.output },
          }),
        );
    },
    onSuccess: () => {
      toast.success(t('Texte übernommen'));
      setTexts({});
      void done();
    },
    onError: (e) => {
      toast.error(t('Übernehmen fehlgeschlagen'), errorMessage(e));
      void done();
    },
  });
  return (
    <Section
      title={t('Begrüßung und andere Texte')}
      description={t(
        'Kopiere die Texte aus dem Carl-bot-Dashboard. Eine neue Willkommensnachricht kommt dazu, die anderen Texte ersetzen den bisherigen Stand.',
      )}
    >
      {TEXTS.map(({ key, label }) => (
        <div key={key} className="space-y-2">
          <Field label={t(label)}>
            <Textarea
              value={texts[key] ?? ''}
              onChange={(e) => setTexts((s) => ({ ...s, [key]: e.target.value }))}
              rows={2}
              maxLength={2000}
            />
          </Field>
          {filled(key) && results[key].output !== texts[key]?.trim() && (
            <p className="whitespace-pre-wrap break-words rounded-lg bg-muted p-2 text-sm">
              {results[key].output}
            </p>
          )}
          <Issues
            result={results[key]}
            hint={
              key === 'levelUp'
                ? t('Bitte ändere den Text, bevor du ihn übernimmst.')
                : t(
                    'Die Nachricht wird ausgeschaltet gespeichert. Passe sie danach unter „Welcome & Farewell“ an.',
                  )
            }
          />
          {key === 'welcome' && filled('welcome') && (
            <Field label={t('Kanal für die Begrüßung')}>
              <ChannelSelect value={welcomeChannel} onChange={setWelcomeChannel} />
            </Field>
          )}
        </div>
      ))}
      {(filled('farewell') || filled('ban')) && (
        <Field label={t('Kanal für Abschied und Bann')}>
          <ChannelSelect value={farewellChannel} onChange={setFarewellChannel} />
        </Field>
      )}
      <Button
        onClick={() => apply.mutate()}
        loading={apply.isPending}
        disabled={
          !TEXTS.some((x) => filled(x.key)) || missingChannel || (filled('levelUp') && !enabled('levelUp'))
        }
      >
        <Check /> {t('Texte übernehmen')}
      </Button>
    </Section>
  );
}

/* ------------------------------------------------------------------ Rest */

const MANUAL: { slug: string; label: string; where: string }[] = [
  { slug: 'levels', label: 'Levelrollen und ignorierte Kanäle', where: '/level config' },
  { slug: 'autoroles', label: 'Autorollen', where: '/autorole show' },
  { slug: 'starboard', label: 'Starboard', where: '/starboard config' },
  { slug: 'sticky', label: 'Sticky Messages', where: '/sticky list' },
  { slug: 'embeds', label: 'Embed Builder', where: '/embed source' },
  { slug: 'birthdays', label: 'Geburtstage', where: '/birthday list' },
  { slug: 'automod', label: 'Automod', where: '/automod server' },
  { slug: 'triggers', label: 'Trigger', where: 'carl.gg' },
  { slug: 'suggestions', label: 'Suggestions', where: 'carl.gg' },
  { slug: 'feeds', label: 'Feeds', where: 'carl.gg' },
  { slug: 'moderation', label: 'Verwarnungen und Warnstufen', where: '/warns' },
];

function ManualRest() {
  const { guildId } = useGuild();
  return (
    <Section
      title={t('Von Hand übertragen')}
      description={t('Dafür gibt es keinen Import. Links die Nexora-Seite, rechts die Quelle bei Carl-bot.')}
    >
      <ul className="grid gap-2 sm:grid-cols-2">
        {MANUAL.map((m) => (
          <li
            key={m.slug}
            className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
          >
            <Link className="text-primary underline" href={`/servers/${guildId}/${m.slug}`}>
              {t(m.label)}
            </Link>
            <code className="text-muted-foreground">{m.where}</code>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function ImportPage() {
  return (
    <>
      <PageHeader
        title={t('Umzug von Carl-bot')}
        description={t(
          'Übernimm deine Einstellungen Schritt für Schritt. Du siehst jedes Ergebnis, bevor es gespeichert wird.',
        )}
      />
      <div className="space-y-6">
        <Alert variant="info" title={t('So klappt der Wechsel ohne doppelte Nachrichten')}>
          <ol className="list-decimal space-y-1 pl-4">
            <li>{t('Hier alles übernehmen. Der Import schaltet keine Module ein.')}</li>
            <li>{t('Die Funktion bei Carl-bot abschalten.')}</li>
            <li>{t('Das passende Modul in Nexora einschalten und kurz testen.')}</li>
            <li>{t('Carl-bot erst entfernen, wenn alles läuft.')}</li>
          </ol>
          <p className="mt-2">
            {t(
              'Ist ein Modul schon aktiv, gilt Übernommenes sofort. Reaction Roles und Custom Commands (Tags) sind von Anfang an aktiv: Schalte sie bei Bedarf vor dem Import aus. Sonst antworten bei gleichem Präfix beide Bots.',
            )}
          </p>
        </Alert>
        <ReactionRolesImport />
        <TagsImport />
        <LevelsImport />
        <LoggingImport />
        <TextsImport />
        <ManualRest />
        <p className="text-xs text-muted-foreground">
          {t(
            'Carl-bot bietet keinen Gesamtexport an. Nexora fragt dich nie nach Zugangsdaten für Carl-bot und steht in keiner Verbindung zu Carl-bot oder dessen Betreibern.',
          )}
        </p>
      </div>
    </>
  );
}
