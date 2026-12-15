'use client';
import { Menu } from 'lucide-react';
import { Logo } from '@/components/logo';
import { useMe } from '@/hooks/use-me';
import { LanguageToggle, ThemeToggle, UserMenu } from './user-menu';
import { t } from '@nexora/shared';

export function TopBar({ onMenu, children }: { onMenu?: () => void; children?: React.ReactNode }) {
  const { data: me } = useMe();
  return (
    <>
      {me?.announcement && (
        <div role="status" className="bg-primary px-4 py-1.5 text-center text-sm text-primary-foreground">
          {me.announcement}
        </div>
      )}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur">
        {onMenu && (
          <button
            type="button"
            onClick={onMenu}
            className="rounded-lg p-2 hover:bg-muted lg:hidden"
            aria-label={t('Navigation öffnen')}
          >
            <Menu className="size-5" />
          </button>
        )}
        <Logo href="/servers" />
        <div className="flex-1">{children}</div>
        <LanguageToggle />
        <ThemeToggle />
        <UserMenu />
      </header>
    </>
  );
}
