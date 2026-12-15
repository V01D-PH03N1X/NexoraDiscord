'use client';
import type { GuildSummaryDTO } from '@nexora/shared';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@nexora/ui';
import { useQuery } from '@tanstack/react-query';
import { Plus, RefreshCw, Search, Server } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TopBar } from '@/components/layout/top-bar';
import { TIER_LABEL } from '@/components/layout/nav';
import { api, errorMessage } from '@/lib/api';
import { t } from '@nexora/shared';

function GuildIcon({ g }: { g: GuildSummaryDTO }) {
  if (g.iconUrl) {
    return <img src={g.iconUrl} alt="" className="size-14 rounded-2xl" />;
  }
  const initials = g.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3);
  return (
    <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-lg font-semibold">
      {initials}
    </div>
  );
}

export default function ServersPage() {
  const [q, setQ] = useState('');
  const [fresh, setFresh] = useState(false);
  const guilds = useQuery({
    queryKey: ['guilds', fresh],
    queryFn: () => api<GuildSummaryDTO[]>(`/guilds${fresh ? '?fresh=true' : ''}`),
  });
  const list = (guilds.data ?? [])
    .filter((g) => g.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.botPresent) - Number(a.botPresent) || a.name.localeCompare(b.name));

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('Deine Server')}</h1>
            <p className="text-sm text-muted-foreground">
              {t('Server, auf denen du „Server verwalten“ besitzt.')}
            </p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('Server suchen')}
                className="w-60 pl-8"
                aria-label={t('Server suchen')}
              />
            </div>
            <Button
              variant="outline"
              onClick={() => (fresh ? guilds.refetch() : setFresh(true))}
              loading={guilds.isFetching}
              aria-label={t('Aktualisieren')}
            >
              <RefreshCw />
            </Button>
          </div>
        </div>

        {guilds.isPending && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
        )}
        {guilds.isError && (
          <EmptyState
            icon={<Server />}
            title={t('Server konnten nicht geladen werden')}
            description={errorMessage(guilds.error)}
            action={<Button onClick={() => guilds.refetch()}>{t('Erneut versuchen')}</Button>}
          />
        )}
        {guilds.data && list.length === 0 && (
          <EmptyState
            icon={<Server />}
            title={t('Keine Server gefunden')}
            description={t('Du benötigst die Berechtigung „Server verwalten“ auf einem Server.')}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((g) => (
            <Card
              key={g.id}
              className="flex items-center gap-4 p-4 transition-colors hover:border-primary/50"
            >
              <GuildIcon g={g} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{g.name}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {g.tier !== 'FREE' && <Badge variant="premium">{TIER_LABEL[g.tier]}</Badge>}
                  {g.botPresent ? (
                    <Badge variant="success">
                      {t('{count} Module aktiv', { count: g.enabledModules.length })}
                    </Badge>
                  ) : (
                    <Badge variant="secondary">{t('Bot nicht eingeladen')}</Badge>
                  )}
                </div>
              </div>
              {g.botPresent ? (
                <Link
                  href={`/servers/${g.id}`}
                  className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  {t('Verwalten')}
                </Link>
              ) : (
                <a
                  href={`/api/auth/invite?guildId=${g.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
                >
                  <Plus className="size-4" /> {t('Einladen')}
                </a>
              )}
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
