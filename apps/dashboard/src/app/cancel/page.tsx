import { ContractForm } from '@/components/contracts/contract-form';
import { LegalLayout } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Verträge hier kündigen') };
}
export const dynamic = 'force-dynamic';

export default async function Cancel() {
  const t = await getServerT();
  return (
    <LegalLayout title={t('Verträge hier kündigen')}>
      <ContractForm kind="cancel" />
    </LegalLayout>
  );
}
