import { LegalLayout, operator } from '@/components/legal';

export const metadata = { title: 'Datenschutz' };
export const dynamic = 'force-dynamic';

export default function Privacy() {
  return (
    <LegalLayout title="Datenschutzerklärung">
      <p>
        Verantwortlich: {operator.name}
        {operator.email && <> · Kontakt: {operator.email}</>}
      </p>
      <h2>Welche Daten verarbeitet werden</h2>
      <ul>
        <li>Discord-Konto (ID, Benutzername, Anzeigename, Avatar) bei der Anmeldung am Dashboard über Discord OAuth2 (Scopes „identify“ und „guilds“).</li>
        <li>OAuth-Tokens (verschlüsselt mit AES-256-GCM) zum Abruf deiner Serverliste.</li>
        <li>Server-Konfigurationen, die Administratoren im Dashboard festlegen.</li>
        <li>Moderationsfälle, Notizen, Level/XP, Erinnerungen, Vorschläge und Rollen-Snapshots – soweit die jeweiligen Module auf einem Server aktiv sind.</li>
        <li>Aggregierte Tagesstatistiken pro Server (Anzahl Nachrichten, Beitritte usw. – keine Nachrichteninhalte).</li>
        <li>Nachrichteninhalte werden nur flüchtig zur Automod-Prüfung und für Lösch-/Bearbeitungs-Logs verarbeitet, die Server-Administratoren aktiviert haben.</li>
        <li>Zahlungsdaten werden ausschließlich von Stripe verarbeitet; gespeichert werden nur Abonnementstatus und Rechnungsreferenzen.</li>
      </ul>
      <h2>Speicherdauer</h2>
      <p>Server-Administratoren können eine Aufbewahrungsfrist für Moderationsdaten, Statistiken und Audit-Logs festlegen. Verlässt der Bot einen Server, werden dessen Daten nach 30 Tagen gelöscht. Sitzungen laufen spätestens nach 7 Tagen ab.</p>
      <h2>Deine Rechte</h2>
      <p>Im Dashboard unter „Konto → Sicherheit & Datenschutz“ kannst du alle Daten exportieren (Art. 15/20 DSGVO) und dein Konto löschen (Art. 17 DSGVO). Für weitere Anliegen wende dich an den Verantwortlichen.</p>
      <h2>Cookies</h2>
      <p>Es wird ausschließlich ein technisch notwendiges Sitzungs-Cookie (httpOnly) sowie während der Anmeldung ein kurzlebiges Status-Cookie gesetzt. Keine Tracking- oder Werbe-Cookies.</p>
    </LegalLayout>
  );
}
