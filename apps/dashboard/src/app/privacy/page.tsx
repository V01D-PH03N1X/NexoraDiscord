import { LegalLayout, operator } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Datenschutz') };
}
export const dynamic = 'force-dynamic';

export default async function Privacy() {
  const t = await getServerT();
  return (
    <LegalLayout title={t('Datenschutzerklärung')}>
      <p>
        {t('Verantwortlich: {name}', { name: t(operator.name) })}
        {operator.email && <> {t('· Kontakt: {email}', { email: operator.email })}</>}
      </p>
      <h2>{t('Welche Daten verarbeitet werden')}</h2>
      <ul>
        <li>
          {t(
            'Discord-Konto (ID, Benutzername, Anzeigename, Avatar) bei der Anmeldung am Dashboard über Discord OAuth2 (Scopes „identify“ und „guilds“).',
          )}
        </li>
        <li>{t('OAuth-Tokens (verschlüsselt mit AES-256-GCM) zum Abruf deiner Serverliste.')}</li>
        <li>{t('Server-Konfigurationen, die Administratoren im Dashboard festlegen.')}</li>
        <li>
          {t(
            'Moderationsfälle, Notizen, Level/XP, Erinnerungen, Vorschläge und Rollen-Snapshots – soweit die jeweiligen Module auf einem Server aktiv sind.',
          )}
        </li>
        <li>
          {t(
            'Aggregierte Tagesstatistiken pro Server (Anzahl Nachrichten, Beitritte usw. – keine Nachrichteninhalte).',
          )}
        </li>
        <li>
          {t(
            'Nachrichteninhalte werden nur flüchtig zur Automod-Prüfung und für Lösch-/Bearbeitungs-Logs verarbeitet, die Server-Administratoren aktiviert haben.',
          )}
        </li>
        <li>
          {t(
            'Zahlungsdaten werden ausschließlich von Stripe verarbeitet; gespeichert werden nur Abonnementstatus und Rechnungsreferenzen.',
          )}
        </li>
      </ul>
      <h2>{t('Speicherdauer')}</h2>
      <p>
        {t(
          'Server-Administratoren können eine Aufbewahrungsfrist für Moderationsdaten, Statistiken und Audit-Logs festlegen. Verlässt der Bot einen Server, werden dessen Daten nach 30 Tagen gelöscht. Sitzungen laufen spätestens nach 7 Tagen ab.',
        )}
      </p>
      <h2>{t('Deine Rechte')}</h2>
      <p>
        {t(
          'Im Dashboard unter „Konto → Sicherheit & Datenschutz“ kannst du alle Daten exportieren (Art. 15/20 DSGVO) und dein Konto löschen (Art. 17 DSGVO). Für weitere Anliegen wende dich an den Verantwortlichen.',
        )}
      </p>
      <h2>{t('Cookies')}</h2>
      <p>
        {t(
          'Es wird ausschließlich ein technisch notwendiges Sitzungs-Cookie (httpOnly) sowie während der Anmeldung ein kurzlebiges Status-Cookie gesetzt. Keine Tracking- oder Werbe-Cookies.',
        )}
      </p>
    </LegalLayout>
  );
}
