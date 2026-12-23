import { LegalLayout, OperatorAddress, getOperator } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Impressum') };
}
export const dynamic = 'force-dynamic';

export default async function Imprint() {
  const t = await getServerT();
  const operator = getOperator();
  return (
    <LegalLayout title={t('Impressum')}>
      <h2>{t('Angaben gemäß § 5 DDG')}</h2>
      <OperatorAddress />
      <h2>{t('Kontakt')}</h2>
      <p>
        {operator.email ? (
          <>
            {t('E-Mail:')}{' '}
            <a href={`mailto:${operator.email}`} className="text-primary hover:underline">
              {operator.email}
            </a>
          </>
        ) : (
          t('Kontaktadresse fehlt noch.')
        )}
        {operator.phone && (
          <>
            <br />
            {t('Telefon: {phone}', { phone: operator.phone })}
          </>
        )}
      </p>
      {operator.vatId && (
        <>
          <h2>{t('Umsatzsteuer-ID')}</h2>
          <p>{operator.vatId}</p>
        </>
      )}
      <h2>{t('Verbraucherstreitbeilegung')}</h2>
      <p>
        {t(
          'Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
        )}
      </p>
      <h2>{t('Hinweis zu Discord')}</h2>
      <p>
        {t(
          'Yukora ist ein unabhängiges Angebot und steht in keiner Verbindung zu Discord Inc. „Discord“ ist eine Marke von Discord Inc.',
        )}
      </p>
    </LegalLayout>
  );
}
