import { ConfirmWithdraw } from '@/components/contracts/confirm-withdraw';
import { LegalLayout } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Widerruf bestätigen') };
}
export const dynamic = 'force-dynamic';

export default async function ConfirmWithdrawal() {
  const t = await getServerT();
  return (
    <LegalLayout title={t('Widerruf bestätigen')}>
      <ConfirmWithdraw />
    </LegalLayout>
  );
}
