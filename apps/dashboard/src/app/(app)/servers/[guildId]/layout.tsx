'use client';
import { Alert, Button, Skeleton } from '@nexora/ui';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { Sidebar } from '@/components/layout/sidebar';
import { TopBar } from '@/components/layout/top-bar';
import { GuildContext, useGuildMeta, type GuildSettingsDTO } from '@/hooks/use-guild';
import { useLiveEvents } from '@/hooks/use-live';
import { api, errorMessage } from '@/lib/api';
import { liveStore } from '@/lib/live-store';
import { useQuery } from '@tanstack/react-query';
import { t } from '@nexora/shared';

export default function GuildLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ guildId: string }>;
}) {
  const { guildId } = use(params);
  const meta = useGuildMeta(guildId);
  const settings = useQuery({
    queryKey: ['guild', guildId, 'modules'],
    queryFn: () => api<GuildSettingsDTO>(`/guilds/${guildId}/modules`),
    enabled: meta.isSuccess,
  });
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  useLiveEvents(meta.isSuccess ? guildId : null, (ev) => {
    liveStore.push(ev);
    if (ev.type === 'case.created') {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'overview'] });
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'cases'] });
    } else if (ev.type === 'config.updated') {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] });
    } else if (ev.type === 'suggestion.updated') {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'suggestions'] });
    } else if (ev.type === 'giveaway.updated') {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'giveaways'] });
    } else if (ev.type === 'lfg.updated') {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'lfg'] });
    } else if (ev.type === 'backup.updated') {
      // Eine Wiederherstellung ändert auch Einstellungen, die auf neue Kanäle zeigen
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'backups'] });
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] });
    } else {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'overview'] });
    }
  });
  useEffect(() => setOpen(false), [guildId]);

  if (meta.isPending) {
    return (
      <div className="min-h-dvh">
        <TopBar />
        <div className="mx-auto max-w-5xl space-y-4 p-8">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }
  if (meta.isError) {
    return (
      <div className="min-h-dvh">
        <TopBar />
        <div className="mx-auto max-w-xl p-8">
          <Alert variant="error" title={t('Kein Zugriff auf diesen Server')}>
            {errorMessage(meta.error)}
          </Alert>
          <Button className="mt-4" onClick={() => history.back()}>
            {t('Zurück')}
          </Button>
          <Link href="/servers" className="ml-3 text-sm text-primary hover:underline">
            {t('Zur Serverauswahl')}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <GuildContext.Provider value={{ guildId, meta: meta.data }}>
      <div className="min-h-dvh">
        <TopBar onMenu={() => setOpen(true)} />
        <div className="flex">
          <Sidebar meta={meta.data} settings={settings.data} open={open} onClose={() => setOpen(false)} />
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-5xl">{children}</div>
          </main>
        </div>
      </div>
    </GuildContext.Provider>
  );
}
