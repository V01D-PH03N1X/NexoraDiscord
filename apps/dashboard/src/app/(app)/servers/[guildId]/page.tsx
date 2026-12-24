'use client';
import { t, MODULES, type OverviewDTO, intlLocale } from '@nexora/shared';
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, Skeleton, Tabs } from '@nexora/ui';
import { useQuery } from '@tanstack/react-query';
import { Activity, Gavel, ShieldAlert, Smile, Tags, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TIER_LABEL } from '@/components/layout/nav';
import { PageHeader } from '@/components/modules/page';
import { CaseTypeBadge } from '@/components/modules/case-badge';
import { SetupBanner } from '@/components/setup/wizard';
import { useGuild } from '@/hooks/use-guild';
import { api, errorMessage } from '@/lib/api';

function Stat({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof Users;
  label: string;
  value: React.ReactNode;
  href?: string;
}) {
  const body = (
    <Card className="p-4 transition-colors hover:border-primary/40">
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="size-4" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold tabular-nums">{value}</p>
        </div>
      </div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const tooltipStyle = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
};

export default function OverviewPage() {
  const { guildId, meta } = useGuild();
  const [chart, setChart] = useState<'activity' | 'members' | 'moderation'>('activity');
  const q = useQuery({
    queryKey: ['guild', guildId, 'overview'],
    queryFn: () => api<OverviewDTO>(`/guilds/${guildId}/overview`),
    refetchInterval: 60_000,
  });
  const base = `/servers/${guildId}`;

  if (q.isPending) return <Skeleton className="h-96 w-full" />;
  if (q.isError)
    return (
      <Alert variant="error" title={t('Übersicht konnte nicht geladen werden')}>
        {errorMessage(q.error)}
      </Alert>
    );
  const d = q.data;
  const fmt = new Intl.NumberFormat(intlLocale());
  const sum = (k: keyof OverviewDTO['daily'][number]) => d.daily.reduce((n, x) => n + Number(x[k]), 0);
  const data = d.daily.map((x) => ({
    ...x,
    label: new Date(x.day).toLocaleDateString(intlLocale(), { day: '2-digit', month: '2-digit' }),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Übersicht')}
        description={t(
          'Statistiken der letzten {v} Tage mit Aktivität. Daten werden vom Bot laufend erfasst.',
          { v: d.daily.length || 0 },
        )}
        actions={
          <div className="flex gap-2">
            <Badge variant={d.botOnline ? 'success' : 'destructive'}>
              {d.botOnline ? t('Bot online') : t('Bot offline')}
            </Badge>
            <Badge variant={d.tier === 'FREE' ? 'secondary' : 'premium'}>{TIER_LABEL[d.tier]}</Badge>
          </div>
        }
      />
      <SetupBanner />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat icon={Users} label={t('Mitglieder')} value={fmt.format(d.memberCount)} />
        <Stat icon={Activity} label={t('Nachrichten (Zeitraum)')} value={fmt.format(sum('messages'))} />
        <Stat
          icon={Gavel}
          label={t('Moderationsfälle gesamt')}
          value={fmt.format(d.totals.cases)}
          href={`${base}/cases`}
        />
        <Stat
          icon={ShieldAlert}
          label={t('Aktive Automod-Regeln')}
          value={d.totals.automodRules}
          href={`${base}/automod`}
        />
        <Stat
          icon={Tags}
          label={t('Custom Commands')}
          value={d.totals.customCommands}
          href={`${base}/custom-commands`}
        />
        <Stat
          icon={Smile}
          label={t('Reaction-Role-Nachrichten')}
          value={d.totals.reactionRoles}
          href={`${base}/reaction-roles`}
        />
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t('Verlauf')}</CardTitle>
          <Tabs
            value={chart}
            onChange={setChart}
            items={[
              { value: 'activity', label: t('Aktivität') },
              { value: 'members', label: t('Mitglieder') },
              { value: 'moderation', label: t('Moderation') },
            ]}
          />
        </CardHeader>
        <CardContent className="h-72">
          {data.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              {t('Noch keine Daten erfasst. Statistiken erscheinen, sobald der Bot Aktivität registriert.')}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chart === 'activity' ? (
                <AreaChart data={data}>
                  <defs>
                    <linearGradient id="gMsg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="messages"
                    name="Nachrichten"
                    stroke="var(--primary)"
                    fill="url(#gMsg)"
                  />
                  <Area type="monotone" dataKey="commands" name="Befehle" stroke="#22c55e" fillOpacity={0} />
                </AreaChart>
              ) : chart === 'members' ? (
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="joins" name="Beitritte" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="leaves" name="Austritte" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar
                    dataKey="modActions"
                    name="Moderationsaktionen"
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="automodHits" name="Automod-Treffer" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t('Letzte Moderationsfälle')}</CardTitle>
            <Link href={`${base}/cases`} className="text-sm text-primary hover:underline">
              {t('Alle')}
            </Link>
          </CardHeader>
          <CardContent>
            {d.recentCases.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('Noch keine Fälle.')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {d.recentCases.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-12 font-mono text-xs text-muted-foreground">#{c.caseNumber}</span>
                    <CaseTypeBadge type={c.type} />
                    <span className="flex-1 truncate">{c.userTag ?? c.userId}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(c.createdAt).toLocaleDateString(intlLocale())}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('Module')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {MODULES.map((m) => {
              const on = d.enabledModules.includes(m.key);
              return (
                <Badge key={m.key} variant={on ? 'success' : 'secondary'}>
                  {t(m.name)}
                </Badge>
              );
            })}
            <p className="w-full pt-2 text-xs text-muted-foreground">
              {t('Rollen: {count} · Kanäle: {count2}', {
                count: meta.roles.length,
                count2: meta.channels.length,
              })}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
