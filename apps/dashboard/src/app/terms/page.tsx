import { LEGAL_UPDATED, LegalLayout, OperatorAddress, getOperator } from '@/components/legal';
import { withdrawalNotice } from '@nexora/shared';
import Link from 'next/link';
import { getServerT } from '@/lib/i18n-server';
import { publicMetadata } from '@/lib/seo';

export async function generateMetadata() {
  const t = await getServerT();
  return publicMetadata({
    path: '/terms',
    title: t('Allgemeine Geschäftsbedingungen'),
    description: t(
      'Die Bedingungen für den Discord-Bot Yukora: Leistungen, Preise, Laufzeit, Kündigung und Widerruf.',
    ),
  });
}
export const dynamic = 'force-dynamic';

export default async function Terms() {
  const t = await getServerT();
  const operator = getOperator();
  const contact = [
    operator.name || t('Betreiber dieser Yukora-Instanz'),
    ...operator.address,
    operator.phone,
    operator.email,
  ]
    .filter(Boolean)
    .join(', ');
  const site = (process.env.PUBLIC_DASHBOARD_URL ?? '').replace(/\/$/, '');
  return (
    <LegalLayout title={t('Allgemeine Geschäftsbedingungen')}>
      <p className="text-muted-foreground">{t('Stand: {date}', { date: LEGAL_UPDATED })}</p>
      <h2>{t('1. Anbieter und Geltung')}</h2>
      <OperatorAddress contact />
      <p>
        {t(
          'Diese Bedingungen gelten für den Discord-Bot Yukora und das zugehörige Web-Dashboard. Verbraucher ist, wer Yukora überwiegend privat nutzt (§ 13 BGB).',
        )}
      </p>
      <h2>{t('2. Leistung')}</h2>
      <p>
        {t(
          'Yukora bietet Funktionen für Moderation, Rollen, Community, Sprachkanäle und Automatisierung in Discord-Servern. Die Grundfunktionen sind kostenlos. Welche Funktionen und Grenzen für die einzelnen Pakete gelten, steht auf der Startseite und im Dashboard.',
        )}
      </p>
      <p>
        {t(
          'Yukora ist auf Discord angewiesen. Ändert Discord seine Schnittstellen oder Regeln, können einzelne Funktionen eingeschränkt sein oder entfallen.',
        )}
      </p>
      <h2>{t('3. Voraussetzungen')}</h2>
      <ul>
        <li>
          {t(
            'Du brauchst ein Discord-Konto und musst das Mindestalter erfüllen, das Discord für dein Land vorgibt.',
          )}
        </li>
        <li>
          {t(
            'Premium kannst du nur kaufen, wenn du volljährig bist oder deine Erziehungsberechtigten zustimmen.',
          )}
        </li>
        <li>{t('Du darfst Yukora nur auf Servern einrichten, für die du die nötigen Rechte hast.')}</li>
      </ul>
      <h2>{t('4. Deine Pflichten')}</h2>
      <ul>
        <li>
          {t(
            'Halte dich an geltendes Recht sowie an die Nutzungsbedingungen und Community-Richtlinien von Discord.',
          )}
        </li>
        <li>
          {t(
            'Nutze Yukora nicht für Spam, Belästigung oder rechtswidrige Inhalte und umgehe keine Grenzen oder Schutzmaßnahmen.',
          )}
        </li>
        <li>
          {t(
            'Für Einstellungen, Texte und Regeln, die du auf deinem Server einrichtest, bist du selbst verantwortlich.',
          )}
        </li>
      </ul>
      <p>
        {t(
          'Bei erheblichen oder wiederholten Verstößen dürfen wir Konten oder Server sperren. Soweit zumutbar, weisen wir vorher darauf hin.',
        )}
      </p>
      <h2>{t('5. Premium: Bestellung und Preise')}</h2>
      <p>
        {t(
          'Du wählst im Dashboard ein Paket und den Zeitraum und wirst zu Stripe weitergeleitet. Dort kannst du deine Angaben prüfen und ändern. Der Vertrag kommt zustande, wenn du die Bestellung bei Stripe abschließt.',
        )}
      </p>
      <p>
        {t(
          'Es gelten die bei der Bestellung angezeigten Endpreise in Euro. Der Betrag wird je nach Auswahl monatlich oder jährlich im Voraus fällig und über Stripe abgebucht.',
        )}
      </p>
      <p>
        {t(
          'Premium gilt für einen Server, Premium Plus für bis zu drei Server. Du weist sie im Dashboard selbst zu. Wechselst du in ein kleineres Paket, behalten die zuerst zugewiesenen Server Premium.',
        )}
      </p>
      <h2>{t('6. Laufzeit und Kündigung')}</h2>
      <ul>
        <li>
          {t(
            'Monatsabo: Es läuft einen Monat und verlängert sich jeweils um einen Monat. Du kannst jederzeit zum Ende des laufenden Monats kündigen.',
          )}
        </li>
        <li>
          {t(
            'Jahresabo: Es läuft zunächst ein Jahr und kann zum Ende dieses Jahres gekündigt werden. Danach läuft es auf unbestimmte Zeit weiter. Als Verbraucher kannst du es dann jederzeit mit einer Frist von einem Monat kündigen und erhältst im Voraus gezahlte Beträge nach dem Vertragsende automatisch anteilig zurück.',
          )}
        </li>
        <li>
          {t(
            'So kündigst du: über „Verträge hier kündigen“ unten auf jeder Seite, auch ohne Anmeldung, oder per E-Mail an die oben genannte Adresse. Du erhältst sofort eine Bestätigung.',
          )}
        </li>
        <li>{t('Das Recht beider Seiten, aus wichtigem Grund fristlos zu kündigen, bleibt unberührt.')}</li>
      </ul>
      <p>{t('Wird der Bot von einem Server entfernt, endet das Abo dadurch nicht.')}</p>
      <h2 id="widerruf">{t('7. Widerrufsbelehrung für Verbraucher')}</h2>
      {withdrawalNotice(t, contact, `${site}/withdraw`).map((b) =>
        b.type === 'heading' ? (
          <h3 key={b.text}>{b.text}</h3>
        ) : b.type === 'item' ? (
          <p key={b.text}>– {b.text}</p>
        ) : (
          <p key={b.text}>{b.text}</p>
        ),
      )}
      <p className="font-medium">
        {t(
          'Beispiel: Widerrufst du ein Monatsabo nach 10 von 30 Tagen, bezahlst du ein Drittel und bekommst zwei Drittel zurück. Die Erstattung läuft automatisch.',
        )}{' '}
        <Link href="/withdraw" className="text-primary underline">
          {t('Vertrag widerrufen')}
        </Link>
      </p>
      <h2>{t('8. Verfügbarkeit und Änderungen')}</h2>
      <p>
        {t(
          'Wir bemühen uns um einen durchgehenden Betrieb, können aber keine ununterbrochene Verfügbarkeit zusagen. Wartung, Störungen bei Discord oder anderen Diensten und höhere Gewalt können zu Ausfällen führen. Deine gesetzlichen Rechte bei Mängeln bleiben bestehen.',
        )}
      </p>
      <p>
        {t(
          'Kostenlose Funktionen können wir ändern oder einstellen. Bezahlte Leistungen ändern wir während der Laufzeit nur, soweit das Gesetz es erlaubt.',
        )}
      </p>
      <h2>{t('9. Haftung')}</h2>
      <p>
        {t(
          'Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz und soweit wir eine Garantie übernommen haben.',
        )}
      </p>
      <p>
        {t(
          'Bei leichter Fahrlässigkeit haften wir nur, wenn wir eine wesentliche Vertragspflicht verletzen, also eine Pflicht, auf deren Erfüllung du regelmäßig vertrauen darfst. Die Haftung ist dann auf den vertragstypischen, vorhersehbaren Schaden begrenzt. Im Übrigen ist die Haftung bei leichter Fahrlässigkeit ausgeschlossen.',
        )}
      </p>
      <h2>{t('10. Änderungen dieser Bedingungen')}</h2>
      <p>
        {t(
          'Die jeweils aktuelle Fassung steht auf dieser Seite. Für ein laufendes Premium-Abo gelten geänderte Bedingungen nur, wenn du ihnen zustimmst.',
        )}
      </p>
      <h2>{t('11. Schlussbestimmungen')}</h2>
      <p>
        {t(
          'Es gilt deutsches Recht. Bist du Verbraucher, bleiben zwingende Schutzvorschriften des Landes bestehen, in dem du deinen gewöhnlichen Aufenthalt hast.',
        )}
      </p>
      <p>
        {t(
          'Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
        )}
      </p>
      <p>
        {t(
          'Yukora ist ein unabhängiges Angebot und steht in keiner Verbindung zu Discord Inc. „Discord“ ist eine Marke von Discord Inc.',
        )}
      </p>
      <p>{t('Maßgeblich ist die deutsche Fassung. Übersetzungen dienen nur dem besseren Verständnis.')}</p>
    </LegalLayout>
  );
}
