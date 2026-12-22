import Link from 'next/link';
import { t } from '@nexora/shared';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight">
      <img src="/icon.svg" alt="" className="size-7" />
      <span className="text-lg">{t('Yukora')}</span>
    </Link>
  );
}
