import { LegalLayout, operator } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Nutzungsbedingungen') };
}
export const dynamic = 'force-dynamic';

export default async function Terms() {
  const t = await getServerT();
  return (
    <LegalLayout title={t('Nutzungsbedingungen')}>
      <p>{t('Anbieter: {name}', { name: t(operator.name) })}</p>
      <h2>{t('Leistung')}</h2>
      <p>
        {t(
          'Nexora ist ein Discord-Bot mit Web-Dashboard. Die Nutzung der Grundfunktionen ist kostenlos. Premium-Pakete erweitern Limits und Funktionen für zugewiesene Server.',
        )}
      </p>
      <h2>{t('Pflichten')}</h2>
      <ul>
        <li>
          {t(
            'Die Nutzung muss im Einklang mit den Nutzungsbedingungen und Community-Richtlinien von Discord stehen.',
          )}
        </li>
        <li>
          {t(
            'Missbrauch (z. B. Spam über geplante Nachrichten, Umgehung von Limits) kann zur Sperrung führen.',
          )}
        </li>
      </ul>
      <h2>{t('Abonnements')}</h2>
      <p>
        {t(
          'Abonnements verlängern sich automatisch und können jederzeit zum Ende des Abrechnungszeitraums über das Zahlungsportal gekündigt werden.',
        )}
      </p>
      <h2>{t('Haftung')}</h2>
      <p>
        {t(
          'Der Dienst wird ohne Gewähr für ununterbrochene Verfügbarkeit bereitgestellt. Es gelten die gesetzlichen Bestimmungen.',
        )}
      </p>
    </LegalLayout>
  );
}
