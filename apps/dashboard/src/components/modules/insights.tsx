'use client';
import { INSIGHT_DAYS, intlLocale, t, type InsightsDTO } from '@nexora/shared';
import { Alert, Button, Card, EmptyState, Skeleton, TBody, THead, Table, Td, Th, Tr, cn } from '@nexora/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChartLine } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactElement } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';
import { PageHeader, Section } from './page';

type Day = InsightsDTO['daily'][number];

const formatDay = (day: string, long = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(intlLocale(), {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    ...(long && { year: 'numeric', weekday: 'short' }),
  });
const num = (n: number) => n.toLocaleString(intlLocale(), { maximumFractionDigits: 1 });
const compact = (n: number) =>
  Math.abs(n) < 10_000 ? num(n) : n.toLocaleString(intlLocale(), { notation: 'compact' });

const tooltip = {
  contentStyle: {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    fontSize: 12,
  },
  itemStyle: { color: 'var(--foreground)' },
  labelFormatter: (day: unknown) => formatDay(String(day), true),
  formatter: (v: unknown) => num(Number(v)),
};
const axis = { fontSize: 11, stroke: 'var(--muted-foreground)', tickLine: false, axisLine: false } as const;

function Chart({ label, children }: { label: string; children: ReactElement }) {
  return (
    <div className="h-64" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const xAxis = <XAxis dataKey="day" tickFormatter={(d: string) => formatDay(d)} minTickGap={24} {...axis} />;
const grid = <CartesianGrid stroke="var(--border)" vertical={false} />;

function DayBars({ data, field, name }: { data: Day[]; field: 'messages' | 'hours'; name: string }) {
  return (
    <Chart label={t('{name} pro Tag', { name })}>
      <BarChart data={data} accessibilityLayer={false}>
        {grid}
        {xAxis}
        <YAxis width={44} tickFormatter={compact} allowDecimals={field === 'hours'} {...axis} />
        <Tooltip {...tooltip} cursor={{ fill: 'var(--muted)' }} />
        <Bar
          isAnimationActive={false}
          dataKey={field}
          name={name}
          fill="var(--viz-1)"
          maxBarSize={24}
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </Chart>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

function TopChannels({ data, field }: { data: InsightsDTO['channels']; field: 'messages' | 'voiceMinutes' }) {
  const { meta } = useGuild();
  const names = new Map(meta.channels.map((c) => [c.id, c.name]));
  const rows = data
    .filter((c) => c[field] > 0)
    .sort((a, b) => b[field] - a[field])
    .slice(0, 10);
  const max = rows[0]?.[field] ?? 1;
  if (!rows.length) return <p className="text-sm text-muted-foreground">{t('Noch keine Daten.')}</p>;
  return (
    <ol className="space-y-3 text-sm">
      {rows.map((c) => (
        <li key={c.channelId}>
          <div className="flex justify-between gap-3">
            <span className="truncate">{names.get(c.channelId) ?? t('Gelöschte Kanäle')}</span>
            <span className="shrink-0 tabular-nums">
              {field === 'messages'
                ? num(c.messages)
                : t('{n} Std.', { n: num(Math.round(c.voiceMinutes / 6) / 10) })}
            </span>
          </div>
          <div
            className="mt-1 h-2 rounded-r bg-[var(--viz-1)]"
            style={{ width: `${Math.max(1, (c[field] / max) * 100)}%` }}
          />
        </li>
      ))}
    </ol>
  );
}

/** 1. Januar 2024 war ein Montag. */
const weekday = (i: number, style: 'short' | 'long') =>
  new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(intlLocale(), { timeZone: 'UTC', weekday: style });

function HourMap({ hours }: { hours: number[][] }) {
  const [active, setActive] = useState<[number, number] | null>(null);
  const max = Math.max(1, ...hours.flat());
  const text = (d: number, h: number) =>
    t('{day}, {h}:00 Uhr: {n} Nachrichten', { day: weekday(d, 'long'), h, n: num(hours[d]![h]!) });
  return (
    <div>
      <p className="mb-2 h-5 text-sm text-muted-foreground" aria-hidden>
        {active ? text(...active) : t('Je kräftiger die Farbe, desto mehr Nachrichten.')}
      </p>
      <div
        // „relative“ hält die unsichtbaren Zahlen im Scrollbereich, sonst wird die Seite auf dem Handy zu breit
        className="relative overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={t('Nachrichten nach Wochentag und Uhrzeit')}
      >
        <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th className="w-10">
                <span className="sr-only">{t('Wochentag')}</span>
              </th>
              {Array.from({ length: 24 }, (_, h) => (
                <th key={h} scope="col" className="font-normal text-muted-foreground">
                  <span className={h % 3 ? 'sr-only' : undefined}>{h}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody onMouseLeave={() => setActive(null)}>
            {hours.map((row, d) => (
              <tr key={d}>
                <th scope="row" className="pr-2 text-left font-normal text-muted-foreground">
                  {weekday(d, 'short')}
                </th>
                {row.map((n, h) => (
                  <td
                    key={h}
                    className="h-7 rounded-sm"
                    onMouseEnter={() => setActive([d, h])}
                    style={{
                      background: n
                        ? `color-mix(in oklab, var(--viz-1) ${Math.round(15 + (n / max) * 85)}%, var(--card))`
                        : 'var(--muted)',
                    }}
                  >
                    <span className="sr-only">{n}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DayTable({ daily }: { daily: Day[] }) {
  return (
    <details className="rounded-lg border border-border">
      <summary className="cursor-pointer p-4 text-sm font-medium">{t('Alle Zahlen als Tabelle')}</summary>
      <div
        className="max-h-96 overflow-auto border-t border-border"
        tabIndex={0}
        role="region"
        aria-label={t('Alle Zahlen als Tabelle')}
      >
        <Table>
          <THead>
            <Tr>
              <Th>{t('Tag')}</Th>
              <Th>{t('Mitglieder')}</Th>
              <Th>{t('Beitritte')}</Th>
              <Th>{t('Austritte')}</Th>
              <Th>{t('Nachrichten')}</Th>
              <Th>{t('Sprachzeit (Min.)')}</Th>
            </Tr>
          </THead>
          <TBody>
            {[...daily].reverse().map((d) => (
              <Tr key={d.day} className="tabular-nums">
                <Td>{formatDay(d.day, true)}</Td>
                <Td>{d.memberCount === null ? '–' : num(d.memberCount)}</Td>
                <Td>{num(d.joins)}</Td>
                <Td>{num(d.leaves)}</Td>
                <Td>{num(d.messages)}</Td>
                <Td>{num(d.voiceMinutes)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
    </details>
  );
}

export function InsightsPage() {
  const { guildId } = useGuild();
  const [days, setDays] = useState<number>(7);
  const q = useQuery({
    queryKey: ['guild', guildId, 'insights', days],
    queryFn: () => api<InsightsDTO>(`/guilds/${guildId}/insights?days=${days}`),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  });
  const d = q.data;
  return (
    // Violett und Orange sind auch bei Farbfehlsichtigkeit gut zu unterscheiden
    <div className="[--viz-1:#6a4ce2] [--viz-2:#f47230] dark:[--viz-1:#9887ef] dark:[--viz-2:#e76624]">
      <PageHeader
        title={t('Server-Statistiken')}
        description={t(
          'Wachstum, Aktivität und beliebte Kanäle. Gespeichert werden nur Summen, keine Nachrichteninhalte und keine Personen.',
        )}
        actions={
          <div role="group" aria-label={t('Zeitraum')} className="flex flex-wrap gap-1">
            {INSIGHT_DAYS.map((n) => (
              <Button
                key={n}
                size="sm"
                variant={days === n ? 'secondary' : 'ghost'}
                aria-pressed={days === n}
                disabled={d ? n > d.maxDays : n > 7}
                onClick={() => setDays(n)}
              >
                {t('{n} Tage', { n })}
              </Button>
            ))}
          </div>
        }
      />
      {q.isPending && <Skeleton className="h-96 w-full" />}
      {q.isError && (
        <Alert variant="error" title={t('Statistiken konnten nicht geladen werden')}>
          {errorMessage(q.error)}
        </Alert>
      )}
      {d && (
        <div className={cn('space-y-6', q.isPlaceholderData && 'opacity-60')}>
          {d.maxDays < 365 && (
            <p className="text-sm text-muted-foreground">
              {t('Dein Tarif zeigt die letzten {n} Tage.', { n: d.maxDays })}{' '}
              <Link href={`/servers/${guildId}/premium`} className="text-primary underline">
                {t('Längere Zeiträume mit Premium')}
              </Link>
            </p>
          )}
          {d.daily.length === 0 ? (
            <EmptyState
              icon={<ChartLine />}
              title={t('Noch keine Statistiken')}
              description={t('Yukora zählt ab jetzt mit. Schau morgen wieder vorbei.')}
            />
          ) : (
            <Charts data={d} />
          )}
        </div>
      )}
    </div>
  );
}

function Charts({ data: d }: { data: InsightsDTO }) {
  const sum = (k: 'messages' | 'voiceMinutes' | 'joins' | 'leaves') => d.daily.reduce((n, x) => n + x[k], 0);
  const counts = d.daily.flatMap((x) => (x.memberCount === null ? [] : [x.memberCount]));
  const growth = sum('joins') - sum('leaves');
  const daily = d.daily.map((x) => ({ ...x, hours: Math.round(x.voiceMinutes / 6) / 10 }));
  const [joins, leaves] = [t('Beitritte'), t('Austritte')];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={t('Mitglieder')} value={counts.length ? num(counts.at(-1)!) : '–'} />
        <Tile
          label={t('Wachstum')}
          value={growth > 0 ? `+${num(growth)}` : num(growth)}
          hint={t('{joins} Beitritte, {leaves} Austritte', {
            joins: num(sum('joins')),
            leaves: num(sum('leaves')),
          })}
        />
        <Tile
          label={t('Nachrichten')}
          value={compact(sum('messages'))}
          hint={t('Im Schnitt {n} pro Tag', { n: num(Math.round(sum('messages') / d.daily.length)) })}
        />
        <Tile
          label={t('Sprachzeit')}
          value={t('{n} Std.', { n: compact(Math.round(sum('voiceMinutes') / 6) / 10) })}
          hint={t('Alle Mitglieder zusammen')}
        />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>*]:min-w-0">
        <Section title={t('Mitglieder')}>
          {counts.length ? (
            <Chart label={t('Mitgliederzahl pro Tag')}>
              <LineChart data={daily} accessibilityLayer={false}>
                {grid}
                {xAxis}
                <YAxis
                  width={44}
                  domain={['auto', 'auto']}
                  tickFormatter={compact}
                  allowDecimals={false}
                  {...axis}
                />
                <Tooltip {...tooltip} />
                <Line
                  isAnimationActive={false}
                  dataKey="memberCount"
                  name={t('Mitglieder')}
                  stroke="var(--viz-1)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  dot={counts.length === 1 ? { r: 4 } : false}
                  activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
                  connectNulls
                />
              </LineChart>
            </Chart>
          ) : (
            <p className="text-sm text-muted-foreground">{t('Noch keine Daten.')}</p>
          )}
        </Section>
        <Section title={t('Beitritte und Austritte')}>
          <Chart label={t('Beitritte und Austritte pro Tag')}>
            <BarChart data={daily} barGap={2} accessibilityLayer={false}>
              {grid}
              {xAxis}
              <YAxis width={44} tickFormatter={compact} allowDecimals={false} {...axis} />
              <Tooltip {...tooltip} cursor={{ fill: 'var(--muted)' }} />
              <Legend
                itemSorter={null}
                iconType="circle"
                iconSize={8}
                formatter={(v: string) => <span className="text-xs text-foreground">{v}</span>}
              />
              <Bar
                isAnimationActive={false}
                dataKey="joins"
                name={joins}
                fill="var(--viz-1)"
                maxBarSize={24}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                isAnimationActive={false}
                dataKey="leaves"
                name={leaves}
                fill="var(--viz-2)"
                maxBarSize={24}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </Chart>
        </Section>
        <Section title={t('Nachrichten')}>
          <DayBars data={daily} field="messages" name={t('Nachrichten')} />
        </Section>
        <Section title={t('Sprachzeit')} description={t('Stunden aller Mitglieder zusammen')}>
          <DayBars data={daily} field="hours" name={t('Stunden in Sprachkanälen')} />
        </Section>
        <Section title={t('Beliebte Textkanäle')} description={t('Nach Nachrichten')}>
          <TopChannels data={d.channels} field="messages" />
        </Section>
        <Section title={t('Beliebte Sprachkanäle')} description={t('Nach gemeinsamer Zeit')}>
          <TopChannels data={d.channels} field="voiceMinutes" />
        </Section>
      </div>
      <Section title={t('Wann ist am meisten los?')} description={t('Zeitzone: {v}', { v: d.timezone })}>
        <HourMap hours={d.hours} />
      </Section>
      <DayTable daily={d.daily} />
    </>
  );
}
