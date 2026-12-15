import { Suspense } from 'react';
import { AccountPage } from '@/components/account/account-page';

export const metadata = { title: 'Konto' };

export default function Page() {
  return (
    <Suspense>
      <AccountPage />
    </Suspense>
  );
}
