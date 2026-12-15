'use client';
import { Skeleton } from '@nexora/ui';
import { useMe } from '@/hooks/use-me';
import { t } from '@nexora/shared';

/** Alle Seiten unterhalb erfordern eine Sitzung; 401 leitet global zur Anmeldung um. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const me = useMe();
  if (me.isPending || me.isError) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        {me.isError ? (
          <p className="text-sm text-muted-foreground">{t('Sitzung wird geprüft…')}</p>
        ) : (
          <Skeleton className="h-10 w-48" />
        )}
      </div>
    );
  }
  return <>{children}</>;
}
