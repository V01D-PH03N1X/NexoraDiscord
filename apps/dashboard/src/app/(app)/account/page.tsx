import { getServerT } from '@/lib/i18n-server';
import { Suspense } from 'react';
import { AccountPage } from '@/components/account/account-page';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Konto') };
}

export default function Page() {
  return (
    <Suspense>
      <AccountPage />
    </Suspense>
  );
}
