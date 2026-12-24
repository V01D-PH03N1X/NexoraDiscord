import { LEGAL_UPDATED, LegalLayout, OperatorAddress, getOperator } from '@/components/legal';
import { getServerT } from '@/lib/i18n-server';
import { publicMetadata } from '@/lib/seo';

export async function generateMetadata() {
  const t = await getServerT();
  return publicMetadata({
    path: '/privacy',
    title: t('Datenschutz'),
    description: t(
      'Welche Daten der Discord-Bot Yukora und sein Dashboard verarbeiten, wie lange sie gespeichert werden und welche Rechte du hast.',
    ),
  });
}
export const dynamic = 'force-dynamic';

export default async function Privacy() {
  const t = await getServerT();
  const operator = getOperator();
  return (
    <LegalLayout title={t('Datenschutzerklärung')}>
      <p className="text-muted-foreground">{t('Stand: {date}', { date: LEGAL_UPDATED })}</p>
      <h2>{t('1. Verantwortlicher')}</h2>
      <OperatorAddress contact />
      <h2>{t('2. Welche Daten wir verarbeiten')}</h2>
      <p>
        {t(
          'Welche Daten in einem Discord-Server anfallen, hängt davon ab, welche Module die Server-Administration eingeschaltet hat.',
        )}
      </p>
      <ul>
        <li>
          {t(
            'Anmeldung am Dashboard: Discord-ID, Benutzername, Anzeigename, Avatar, deine Serverliste und verschlüsselt gespeicherte Zugriffstokens (Scopes „identify“ und „guilds“). Deine E-Mail-Adresse und deine Nachrichten rufen wir dabei nicht ab.',
          )}
        </li>
        <li>
          {t(
            'Sicherheit: IP-Adresse und Zeitpunkt jeder Anmeldung sowie Server-Protokolle mit IP-Adresse, aufgerufener Adresse und Browserkennung.',
          )}
        </li>
        <li>
          {t(
            'Server-Einstellungen: Konfigurationen, Vorlagen, eigene Befehle und ein Audit-Log, das festhält, wer was geändert hat.',
          )}
        </li>
        <li>
          {t('Moderation: Fälle und Notizen mit Discord-ID, Name, Grund, Dauer und verantwortlicher Person.')}
        </li>
        <li>
          {t(
            'Community: Level und XP, Vorschläge und Stimmen, Erinnerungen, gemerkte Rollen, Starboard-Einträge und Einstellungen für eigene Sprachkanäle.',
          )}
        </li>
        <li>
          {t(
            'Tickets: Discord-ID, Ticket-Art, deine Antwort auf die Frage beim Öffnen, Zeitpunkte, Bearbeiter und Grund des Schließens. Das Gespräch selbst speichern wir nicht. Hat der Server ein Protokoll eingerichtet, sendet der Bot es beim Schließen in den gewählten Discord-Kanal und auf Wunsch an dich.',
          )}
        </li>
        <li>
          {t(
            'Gewinnspiele, Quiz und Zählkanal: Discord-ID deiner Teilnahmen und Gewinne, deine Quizpunkte und wer zuletzt gezählt hat. Beendete Gewinnspiele samt Teilnahmen löschen wir nach 90 Tagen.',
          )}
        </li>
        <li>
          {t(
            'Mitspielersuche: Spiel, dein Text dazu und die Discord-IDs der Gruppe. Beendete Suchen löschen wir nach 7 Tagen.',
          )}
        </li>
        <li>
          {t(
            'Rang- und Willkommenskarten: Dein Profilbild und Name werden zum Zeichnen des Bildes kurz geladen, aber nicht gespeichert. Hintergrundbilder, die ein Server hochlädt, bleiben bis zum Entfernen gespeichert.',
          )}
        </li>
        <li>
          {t(
            'Server-Backups: Rollen, Kanäle, Kanalrechte von Rollen und Einstellungen eines Servers sowie die Discord-ID der Person, die das Backup erstellt hat. Nachrichten und Mitglieder sind nicht enthalten. Sie bleiben gespeichert, bis die Server-Administration sie löscht oder die Daten des Servers gelöscht werden.',
          )}
        </li>
        <li>
          {t(
            'Geburtstage: Tag und Monat, freiwillig auch Jahr und Zeitzone, wenn du oder die Server-Administration sie einträgt.',
          )}
        </li>
        <li>
          {t(
            'Nachrichten: Automod, Trigger und eigene Befehle prüfen Inhalte im Moment des Eingangs. Dauerhaft speichern wir sie nicht. Hat ein Server Protokolle oder das Starboard eingeschaltet, veröffentlicht der Bot Inhalte in den dafür gewählten Discord-Kanälen.',
          )}
        </li>
        <li>
          {t(
            'Statistiken: Summen pro Server und Tag, pro Stunde und pro Kanal, etwa Nachrichten, Beitritte und Minuten in Sprachkanälen, ohne Inhalte und ohne Bezug zu einzelnen Personen.',
          )}
        </li>
        <li>
          {t(
            'Zahlungen: Stripe verarbeitet deine Zahlungsdaten. Wir speichern Kundennummer, Abo-Status, Beträge, Links zu Rechnungen und den Zeitpunkt deiner Zustimmung zum sofortigen Beginn, aber keine Karten- oder Kontodaten.',
          )}
        </li>
        <li>
          {t(
            'Kündigung und Widerruf: Name, E-Mail-Adresse, Vertrag, Zeitpunkt und bei einer außerordentlichen Kündigung der Grund.',
          )}
        </li>
      </ul>
      <h2>{t('3. Zwecke und Rechtsgrundlagen')}</h2>
      <ul>
        <li>
          {t(
            'Bereitstellung von Bot, Dashboard und Premium: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO).',
          )}
        </li>
        <li>
          {t(
            'Sicherheit, Missbrauchsschutz, Fehlersuche und Moderation von Servern: berechtigtes Interesse an einem sicheren und funktionierenden Dienst (Art. 6 Abs. 1 lit. f DSGVO).',
          )}
        </li>
        <li>
          {t(
            'Freiwillige Angaben wie dein Geburtstag: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du jederzeit durch Löschen des Eintrags widerrufen kannst.',
          )}
        </li>
        <li>
          {t('Abrechnung und Aufbewahrung von Belegen: gesetzliche Pflichten (Art. 6 Abs. 1 lit. c DSGVO).')}
        </li>
      </ul>
      <h2>{t('4. Empfänger')}</h2>
      <p>{t('Wir verkaufen keine Daten. Für den Betrieb sind diese Dienste beteiligt:')}</p>
      <ul>
        <li>
          {t(
            'Discord: Der Bot arbeitet über Discord, und Avatare sowie Server-Symbole lädt dein Browser direkt von Discord. Dabei erfährt Discord deine IP-Adresse.',
          )}
        </li>
        <li>{t('Stripe: Bezahlvorgang, Rechnungen und Kundenportal, nur wenn du Premium kaufst.')}</li>
        <li>{t('Resend: Versand von Vertrags-, Kündigungs- und Widerrufsbestätigungen per E-Mail.')}</li>
        <li>
          {t(
            'Cloudflare: Schutz vor Angriffen und Auslieferung der Website. Alle Aufrufe des Dashboards laufen darüber.',
          )}
        </li>
        <li>
          {operator.hosting
            ? t('Hosting: {provider}', { provider: operator.hosting })
            : t('Hosting: der Anbieter, auf dessen Servern Yukora betrieben wird.')}
        </li>
      </ul>
      <p>
        {t(
          'Discord, Stripe, Cloudflare und Resend können Daten auch in den USA verarbeiten. Grundlage dafür sind ein Angemessenheitsbeschluss der EU-Kommission oder Standardvertragsklauseln.',
        )}
      </p>
      <p>
        {t(
          'Was der Bot in Discord-Kanälen veröffentlicht, sehen die Mitglieder mit Zugriff auf diese Kanäle. Einstellungen, Fälle und Protokolle eines Servers sehen die Personen, die ihn im Dashboard verwalten dürfen.',
        )}
      </p>
      <h2>{t('5. Speicherdauer')}</h2>
      <ul>
        <li>{t('Sitzungen: 7 Tage nach der letzten Nutzung oder bis zur Abmeldung.')}</li>
        <li>{t('Anmeldeeinträge mit IP-Adresse: 30 Tage.')}</li>
        <li>
          {t(
            'Fehlerprotokolle und erledigte Erinnerungen: 30 Tage. Server-Protokolle werden laufend überschrieben, sobald sie eine feste Größe erreichen.',
          )}
        </li>
        <li>
          {t(
            'Daten eines Servers: solange der Bot dort ist. Die Server-Administration kann für Moderationsdaten, Statistiken und Audit-Log eine kürzere Frist festlegen. Wird der Bot entfernt, löschen wir die Daten nach 30 Tagen.',
          )}
        </li>
        <li>{t('Konto: bis du es löschst.')}</li>
        <li>
          {t(
            'Rechnungen und Zahlungsbelege: solange es das Steuer- und Handelsrecht verlangt, auch nach dem Löschen des Kontos bei Stripe.',
          )}
        </li>
        <li>
          {t(
            'Kündigungen und Widerrufe: drei Jahre ab dem Ende des Jahres, auch nach dem Löschen des Kontos, damit beide Seiten sie nachweisen können (Art. 6 Abs. 1 lit. f DSGVO).',
          )}
        </li>
      </ul>
      <h2>{t('6. Deine Rechte')}</h2>
      <p>
        {t(
          'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit (Art. 15 bis 20 DSGVO). Einwilligungen kannst du jederzeit für die Zukunft widerrufen.',
        )}
      </p>
      <p className="font-medium">
        {t(
          'Widerspruchsrecht: Verarbeiten wir Daten aufgrund eines berechtigten Interesses, kannst du dem aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).',
        )}
      </p>
      <p>
        {t(
          'Vieles geht direkt im Dashboard unter „Konto → Sicherheit & Datenschutz“: Dort kannst du deine Daten exportieren und dein Konto löschen. Beim Löschen bleiben Moderationsfälle anderer Server ohne Namen und Grund erhalten, ebenso einzelne Protokolleinträge mit deiner Discord-ID.',
        )}
      </p>
      <p>
        {t(
          'Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel an deinem Wohnort.',
        )}
      </p>
      <h2>{t('7. Automatische Entscheidungen')}</h2>
      <p>
        {t(
          'Automod kann nach Regeln der Server-Administration Nachrichten löschen, verwarnen, stummschalten oder bannen. Das betrifft nur den jeweiligen Discord-Server. Bist du damit nicht einverstanden, wende dich an dessen Team. Profile für Werbung erstellen wir nicht.',
        )}
      </p>
      <h2>{t('8. Cookies und lokaler Speicher')}</h2>
      <p>{t('Wir verwenden nur, was für den Betrieb nötig ist, und keine Tracking- oder Werbe-Cookies:')}</p>
      <ul>
        <li>{t('Sitzungs-Cookie: hält dich angemeldet, 7 Tage.')}</li>
        <li>{t('Status-Cookie: schützt die Anmeldung bei Discord, 10 Minuten.')}</li>
        <li>
          {t('Sprach-Cookie: merkt sich Deutsch oder Englisch, wenn du die Sprache wechselst, 1 Jahr.')}
        </li>
        <li>{t('Lokaler Speicher: merkt sich das helle oder dunkle Farbschema in deinem Browser.')}</li>
      </ul>
    </LegalLayout>
  );
}
