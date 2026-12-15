import { getServerT } from '@/lib/i18n-server';
import { AdminPage } from '@/components/admin/admin-page';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Administration') };
}

export default function Page() {
  return <AdminPage />;
}
