import { LegalLayout, operator } from '@/components/legal';

export const metadata = { title: 'Nutzungsbedingungen' };
export const dynamic = 'force-dynamic';

export default function Terms() {
  return (
    <LegalLayout title="Nutzungsbedingungen">
      <p>Anbieter: {operator.name}</p>
      <h2>Leistung</h2>
      <p>Nexora ist ein Discord-Bot mit Web-Dashboard. Die Nutzung der Grundfunktionen ist kostenlos. Premium-Pakete erweitern Limits und Funktionen für zugewiesene Server.</p>
      <h2>Pflichten</h2>
      <ul>
        <li>Die Nutzung muss im Einklang mit den Nutzungsbedingungen und Community-Richtlinien von Discord stehen.</li>
        <li>Missbrauch (z. B. Spam über geplante Nachrichten, Umgehung von Limits) kann zur Sperrung führen.</li>
      </ul>
      <h2>Abonnements</h2>
      <p>Abonnements verlängern sich automatisch und können jederzeit zum Ende des Abrechnungszeitraums über das Zahlungsportal gekündigt werden.</p>
      <h2>Haftung</h2>
      <p>Der Dienst wird ohne Gewähr für ununterbrochene Verfügbarkeit bereitgestellt. Es gelten die gesetzlichen Bestimmungen.</p>
    </LegalLayout>
  );
}
