'use client';
import type { GuildMetaDTO } from '@nexora/shared';
import { cn } from '@nexora/ui';
import { ChevronLeft, Crown, Lock } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { GuildSettingsDTO } from '@/hooks/use-guild';
import { NAV, TIER_LABEL, TIER_RANK } from './nav';
import { t } from '@nexora/shared';

export function Sidebar({
  meta,
  settings,
  open,
  onClose,
}: {
  meta: GuildMetaDTO;
  settings?: GuildSettingsDTO;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const base = `/servers/${meta.guild.id}`;
  const tier = meta.entitlements.tier;
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} aria-hidden />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-sidebar transition-transform lg:sticky lg:top-14 lg:z-0 lg:h-[calc(100dvh-3.5rem)] lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label={t('Servernavigation')}
      >
        <div className="flex items-center gap-3 border-b border-border p-4">
          {meta.guild.iconUrl ? (
            <img src={meta.guild.iconUrl} alt="" className="size-9 rounded-xl" />
          ) : (
            <div className="flex size-9 items-center justify-center rounded-xl bg-muted text-sm font-semibold">
              {meta.guild.name.slice(0, 2)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{meta.guild.name}</p>
            <p
              className={cn(
                'text-xs',
                tier === 'FREE' ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-500',
              )}
            >
              {TIER_LABEL[tier]}
            </p>
          </div>
          <Link
            href="/servers"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted"
            aria-label={t('Zur Serverauswahl')}
          >
            <ChevronLeft className="size-4" />
          </Link>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-3">
          {NAV.map((group) => (
            <div key={group.section}>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t(group.section)}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const href = item.slug ? `${base}/${item.slug}` : base;
                  const active = item.slug ? pathname.startsWith(href) : pathname === base;
                  const locked = item.requiredTier && TIER_RANK[tier] < TIER_RANK[item.requiredTier];
                  const enabled = item.module ? settings?.enabled[item.module] : undefined;
                  const Icon = item.icon;
                  return (
                    <li key={item.slug}>
                      <Link
                        href={href}
                        onClick={onClose}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors',
                          active
                            ? 'bg-primary/15 font-medium text-secondary-foreground dark:text-primary'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 truncate">{t(item.label)}</span>
                        {locked && (
                          <Lock className="size-3.5 text-amber-500" aria-label={t('Premium erforderlich')} />
                        )}
                        {enabled !== undefined && (
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30',
                            )}
                            aria-label={enabled ? 'aktiv' : 'inaktiv'}
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {tier === 'FREE' && (
          <Link
            href={`${base}/premium`}
            className="m-3 flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500/15 to-orange-500/15 p-3 text-sm hover:from-amber-500/25"
          >
            <Crown className="size-4 text-amber-500" />
            <span>
              <span className="font-medium">{t('Premium')}</span>
              <span className="block text-xs text-muted-foreground">
                {t('Höhere Limits & mehr Funktionen')}
              </span>
            </span>
          </Link>
        )}
      </aside>
    </>
  );
}
