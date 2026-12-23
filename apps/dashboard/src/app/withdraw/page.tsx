import { ContractForm } from '@/components/contracts/contract-form';
import { LegalLayout } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Vertrag widerrufen') };
}
export const dynamic = 'force-dynamic';

export default async function Withdraw() {
  const t = await getServerT();
  return (
    <LegalLayout title={t('Vertrag widerrufen')}>
      <ContractForm kind="withdraw" />
    </LegalLayout>
  );
}
