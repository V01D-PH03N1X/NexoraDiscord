import type { Catalog } from '../index.js';

/** Englische Übersetzungen (Schlüssel = deutscher Ausgangstext). */
export const EN_API: Catalog = {
  'In dieser Nachricht steht keine Rangliste': 'This message contains no leaderboard',
  'Das ist kein gültiger Discord-Nachrichtenlink': 'This is not a valid Discord message link',
  'Der Link gehört zu einem anderen Server': 'The link belongs to a different server',
  'Diese Nachricht hat keine Reaktionen': 'This message has no reactions',
  'Der Bot kann diesen Kanal nicht lesen. Gib ihm dort „Kanal ansehen“ und „Nachrichtenverlauf anzeigen“.':
    'The bot cannot read this channel. Give it “View Channel” and “Read Message History” there.',
  'Ein Mitglied kommt mehrfach vor': 'A member appears more than once',
  'XP oder Level angeben': 'Enter either XP or level',
  'Diese Nachricht ist bereits mit Yukora verknüpft': 'This message is already linked to Yukora',
  'Der Kanal „{name}“ wird für diese Funktion nicht unterstützt':
    'The channel “{name}” is not supported for this feature',
  '[gelöscht auf Anfrage]': '[deleted on request]',
  '{what} nicht gefunden': '{what} not found',
  Abonnement: 'Subscription',
  'Aktion „Rolle hinzufügen“ benötigt eine Rolle': 'Action “Add role” requires a role',
  'Aktion im Discord fehlgeschlagen': 'Action in Discord failed',
  'Aktives Abonnement': 'Active subscription',
  'Alle Server-Slots dieses Abonnements sind belegt': 'All server slots of this subscription are in use',
  'Anmeldung abgelaufen. Bitte erneut anmelden.': 'Login expired. Please log in again.',
  'Aufgehoben über Dashboard (Fall #{n})': 'Revoked via dashboard (case #{n})',
  'Bitte erneut anmelden': 'Please log in again',
  'Bitte kündige zuerst dein aktives Abonnement.': 'Please cancel your active subscription first.',
  'CSRF-Token fehlt oder ist ungültig': 'CSRF token missing or invalid',
  'Der Bot hat nicht rechtzeitig geantwortet': 'The bot did not respond in time',
  'Der Bot ist derzeit nicht erreichbar': 'The bot is currently unreachable',
  'Der Bot ist nicht auf diesem Server': 'The bot is not on this server',
  'Der Bot ist nicht auf diesem Server. Bitte lade ihn zuerst ein.':
    'The bot is not on this server. Please invite it first.',
  'Der Zeitpunkt liegt in der Vergangenheit': 'The point in time is in the past',
  'Die Rolle „{name}“ liegt über der Bot-Rolle oder wird verwaltet':
    "The role “{name}” is above the bot's role or is managed",
  'Dieser Server hat bereits Premium': 'This server already has Premium',
  'Dieses Mitglied ist nicht auf dem Server': 'This member is not on the server',
  'Dieses Modul ist vom Betreiber vorübergehend deaktiviert.':
    'This module has been temporarily disabled by the operator.',
  'Discord erlaubt maximal 20 Reaktionen pro Nachricht': 'Discord allows at most 20 reactions per message',
  'Discord-Anmeldung fehlgeschlagen': 'Discord login failed',
  'Discord-API-Fehler ({status})': 'Discord API error ({status})',
  'Discord-Rate-Limit, bitte in {v}s erneut versuchen': 'Discord rate limit, please try again in {v}s',
  'Discord-Sitzung abgelaufen, bitte neu anmelden': 'Discord session expired, please log in again',
  'Du hast keine Berechtigung, diesen Server zu verwalten':
    'You do not have permission to manage this server',
  'Ein Eintrag mit diesem Namen existiert bereits': 'An entry with this name already exists',
  'Eintrag nicht gefunden': 'Entry not found',
  'Embed-Vorlage': 'Embed template',
  Erinnerung: 'Reminder',
  'Für diesen Tarif ist kein Preis konfiguriert': 'No price is configured for this plan',
  'Interner Serverfehler': 'Internal server error',
  'Jeder Lobby-Kanal darf nur einem Generator zugeordnet sein':
    'Each lobby channel may only be assigned to one generator',
  'Kanal {id} gehört nicht zu diesem Server': 'Channel {id} does not belong to this server',
  'Kanal und gültige Nachricht erforderlich': 'Channel and valid message required',
  'Kein Zahlungskonto vorhanden': 'No billing account available',
  'Keine Berechtigung': 'No permission',
  'Minimale XP dürfen nicht größer als maximale XP sein': 'Minimum XP must not be greater than maximum XP',
  'Name oder Alias kollidiert mit „{name}“': 'Name or alias conflicts with “{name}”',
  'Nicht angemeldet': 'Not logged in',
  'Nur für Plattform-Administratoren': 'Platform administrators only',
  'Reaction-Role-Nachricht': 'Reaction role message',
  'Regex ist potenziell zu aufwendig': 'Regex is potentially too expensive',
  'Regex ist ungültig oder potenziell zu aufwendig (verschachtelte Quantoren)':
    'Regex is invalid or potentially too expensive (nested quantifiers)',
  Ressource: 'Resource',
  'Rolle {id} existiert nicht': 'Role {id} does not exist',
  'Stripe-Abos bitte über Stripe kündigen': 'Please cancel Stripe subscriptions via Stripe',
  'Timeout und temporärer Bann benötigen eine Dauer': 'Timeout and temporary ban require a duration',
  'Timeout/Tempban benötigt eine Dauer': 'Timeout/tempban requires a duration',
  'Twitch ist auf dieser Instanz nicht konfiguriert (TWITCH_CLIENT_ID fehlt)':
    'Twitch is not configured on this instance (TWITCH_CLIENT_ID missing)',
  'Unbekannter Befehl': 'Unknown command',
  'Unbekanntes oder nicht konfigurierbares Modul': 'Unknown or non-configurable module',
  'Ungültige Eingabe': 'Invalid input',
  'Ungültige Herkunft der Anfrage': 'Invalid request origin',
  'Ungültige Server-ID': 'Invalid server ID',
  'Ungültiger OAuth-Status. Bitte erneut anmelden.': 'Invalid OAuth state. Please log in again.',
  'Ungültiges Bildformat': 'Invalid image format',
  'Ungültiges Token-Format': 'Invalid token format',
  Vorschlag: 'Suggestion',
  'Zahlungen sind auf dieser Instanz nicht aktiviert': 'Payments are not enabled on this instance',
  'Zahlungen sind nicht aktiviert': 'Payments are not enabled',
  'Zu viele Anfragen. Bitte in {v}s erneut versuchen.': 'Too many requests. Please try again in {v}s.',
  Zuweisung: 'Assignment',
  Jahresabo: 'yearly subscription',
  Monatsabo: 'monthly subscription',
  'Widerruf: Hiermit widerrufe ich den unten genannten Vertrag.':
    'Withdrawal: I hereby withdraw from the contract named below.',
  'Außerordentliche Kündigung: Hiermit kündige ich den unten genannten Vertrag aus wichtigem Grund.':
    'Extraordinary cancellation: I hereby terminate the contract named below for good cause.',
  'Ordentliche Kündigung: Hiermit kündige ich den unten genannten Vertrag.':
    'Ordinary cancellation: I hereby cancel the contract named below.',
  'Vertrag: {contract}': 'Contract: {contract}',
  'Discord-Konto: {discord}': 'Discord account: {discord}',
  'E-Mail für die Bestätigung: {email}': 'Email for the confirmation: {email}',
  'Gewünschtes Ende: {end}': 'Requested end: {end}',
  'zum frühestmöglichen Zeitpunkt': 'at the earliest possible date',
  'Grund: {reason}': 'Reason: {reason}',
  'Abgegeben über die Schaltfläche „Widerruf bestätigen“ und eingegangen am {date}.':
    'Submitted via the “Confirm withdrawal” button and received on {date}.',
  'Abgegeben über die Schaltfläche „jetzt kündigen“ und eingegangen am {date}.':
    'Submitted via the “cancel now” button and received on {date}.',
  'Vorgangsnummer: {id}': 'Reference number: {id}',
  'Dein Widerruf ist fristwahrend eingegangen. Damit wir den Vertrag sofort beenden und dein Geld automatisch erstatten können, bestätige bitte über diesen Link, dass er von dir kommt:\n{url}\n\nWarst du das nicht, ignoriere diese E-Mail.':
    'We have received your withdrawal, and the time of receipt counts for the deadline. So that we can end the contract immediately and refund your money automatically, please confirm via this link that it came from you:\n{url}\n\nIf this was not you, ignore this email.',
  'Wir bearbeiten deinen Widerruf und melden uns bei dir.':
    'We are processing your withdrawal and will get back to you.',
  'Die Kündigung wirkt zum frühestmöglichen oder zu deinem späteren Wunschtermin. Das genaue Enddatum teilen wir dir gesondert mit.':
    'The cancellation takes effect at the earliest possible date or at the later date you requested. We will send you the exact end date separately.',
  'Dein Vertrag endet am {date}.': 'Your contract ends on {date}.',
  'Wir haben {amount} anteilig erstattet.': 'We have refunded {amount} pro rata.',
  'Hast du über dieses Datum hinaus bezahlt, erstatten wir dir den Rest beim Vertragsende automatisch auf dein ursprüngliches Zahlungsmittel.':
    'If you have paid beyond this date, we will automatically refund the remainder to your original payment method when the contract ends.',
  'Das ist das Datum der ordentlichen Kündigung. Ob der Vertrag aus dem genannten Grund früher endet, prüfen wir und melden uns bei dir.':
    'This is the date of the ordinary cancellation. We will check whether the contract ends earlier for the reason given and get back to you.',
  'Eingangsbestätigung deines Widerrufs': 'We have received your withdrawal',
  'Bestätigung deiner Kündigung': 'Confirmation of your cancellation',
  'Hallo,': 'Hello,',
  'wir haben folgende Erklärung von dir erhalten:': 'we have received the following declaration from you:',
  'Vertragsbestätigung: {contract}': 'Contract confirmation: {contract}',
  'danke für deinen Kauf! Hiermit bestätigen wir deinen Vertrag.':
    'thank you for your purchase! We hereby confirm your contract.',
  'Vertragsschluss: {date}': 'Contract concluded: {date}',
  'Heute bezahlt: {amount}': 'Paid today: {amount}',
  'Preis: {amount} pro Jahr, im Voraus': 'Price: {amount} per year, in advance',
  'Preis: {amount} pro Monat, im Voraus': 'Price: {amount} per month, in advance',
  'Anbieter: {operator}': 'Provider: {operator}',
  'Der Vertrag läuft zunächst ein Jahr und kann zum Ende dieses Jahres gekündigt werden. Danach läuft er auf unbestimmte Zeit weiter und ist jederzeit mit einer Frist von einem Monat kündbar. Im Voraus gezahlte Beträge erstatten wir dann anteilig.':
    'The contract initially runs for one year and can be cancelled effective at the end of that year. After that it continues indefinitely and can be cancelled at any time with one month’s notice. We then refund amounts paid in advance pro rata.',
  'Der Vertrag läuft einen Monat und verlängert sich jeweils um einen Monat. Du kannst jederzeit zum Ende des laufenden Monats kündigen.':
    'The contract runs for one month and renews for one month at a time. You can cancel at any time effective at the end of the current month.',
  'Verträge hier kündigen: {url}': 'Cancel contracts here: {url}',
  'AGB: {url}': 'Terms: {url}',
  'Offene Erklärung': 'Open declaration',
  'Bitte gib die Abo-ID aus Stripe an (sub_…)': 'Please enter the subscription ID from Stripe (sub_…)',
  'Bitte nenne den Grund für die außerordentliche Kündigung':
    'Please state the reason for the extraordinary cancellation',
  'Bitte gib dein Discord-Konto und das Paket an': 'Please enter your Discord account and the plan',
  'Für diese E-Mail-Adresse gab es heute schon mehrere Erklärungen. Bitte schreib uns direkt.':
    'There have already been several declarations for this email address today. Please contact us directly.',
  'für deinen Vertrag ist über das Kundenportal eine Kündigung eingegangen.':
    'we have received a cancellation for your contract via the customer portal.',
  'Eingegangen am: {date}': 'Received on: {date}',
  'Du kannst auch früher aussteigen: Kündigst du heute über {url}, endet der Vertrag schon am {date} und wir erstatten dir den Rest automatisch.':
    'You can also leave earlier: if you cancel today via {url}, the contract already ends on {date} and we automatically refund the remainder.',
  'Dieser Link ist ungültig': 'This link is invalid',
  'Bitte gib hier keine Links ein': 'Please do not enter links here',
  'Dein Abo ist beendet. Wir haben {amount} auf dein ursprüngliches Zahlungsmittel erstattet. Hast du beim Kauf den sofortigen Beginn verlangt, ist die genutzte Zeit bereits abgezogen. Bis zur Gutschrift dauert es je nach Bank einige Tage.':
    'Your subscription has ended. We have refunded {amount} to your original payment method. If you requested an immediate start when buying, the time used has already been deducted. Depending on your bank, it takes a few days to arrive.',
  'Deine Erklärung vom {date}: „{text}“': 'Your declaration of {date}: “{text}”',
  'Bitte bestätige zuerst den sofortigen Beginn von Premium':
    'Please confirm the immediate start of Premium first',
  Mitglied: 'Member',
  'Wähle einen Kanal für die Geburtstagsliste': 'Choose a channel for the birthday list',
  'Lege mindestens eine Ticket-Art an': 'Create at least one ticket type',
  Gewinnspiel: 'Giveaway',
};
