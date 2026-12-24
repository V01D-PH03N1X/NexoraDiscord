import type { Catalog } from '../index.js';

/** Englische Übersetzungen (Schlüssel = deutscher Ausgangstext). */
export const EN_DASHBOARD: Catalog = {
  'Findet Bot-Nachrichten mit Reaktionen unter den letzten 100 Nachrichten.':
    'Finds bot messages with reactions among the last 100 messages.',
  Nachrichtenlink: 'Message link',
  'Oder Kanal durchsuchen': 'Or search a channel',
  'Nicht gefunden': 'Not found',
  'Am schnellsten: /reactionrole show ausführen und den Link zur Antwort einfügen. Yukora findet dann alle Nachrichten samt Rollen. Der Link zu einer einzelnen Nachricht geht auch.':
    'Fastest way: run /reactionrole show and paste the link to the reply. Yukora then finds all messages and their roles. A link to a single message works too.',
  'Diese Nachrichten sind gelöscht oder in einem Kanal, den Yukora nicht lesen kann: {v}':
    'These messages were deleted or are in a channel Yukora cannot read: {v}',
  '{count} neue Zeilen eingelesen': '{count} new lines loaded',
  'Einlesen fehlgeschlagen': 'Loading failed',
  'Link zur Rangliste': 'Leaderboard link',
  'Seite einlesen': 'Load page',
  'Führe /level leaderboard aus und füge den Link zur Antwort ein. Bei mehreren Seiten: in Discord auf „Next“ klicken und hier erneut einlesen.':
    'Run /level leaderboard and paste the link to the reply. For several pages: click “Next” in Discord and load again here.',
  'Eingelesene Zeilen erscheinen hier. Du kannst sie ändern oder eigene ergänzen, höchstens 1000 auf einmal.':
    'Loaded lines appear here. You can edit them or add your own, at most 1000 at once.',
  'Umzug von Carl-bot': 'Move from Carl-bot',
  'Bitte von Hand prüfen': 'Please check manually',
  'Nicht übertragbar:': 'Cannot be transferred:',
  'Rolle oder Kanal nicht gefunden: {v}': 'Role or channel not found: {v}',
  'Reagiere, um Rollen zu erhalten.': 'React to get roles.',
  'Reaction Role übernommen': 'Reaction role imported',
  'Übernehmen fehlgeschlagen': 'Import failed',
  'In Discord ansehen': 'View in Discord',
  übernommen: 'imported',
  'Text wird nicht angezeigt, weil die Nachricht von einem Mitglied stammt.':
    'The text is hidden because a member wrote this message.',
  'Typ bei Carl-bot': 'Type in Carl-bot',
  'Steht in /reactionrole show.': 'Shown in /reactionrole show.',
  'Rolle für {emoji}': 'Role for {emoji}',
  'Aus dem Text erkannt, bitte prüfen.': 'Detected from the text, please check.',
  'Nachricht übernehmen': 'Import message',
  'Yukora betreibt deine vorhandenen Nachrichten weiter. Text und Reaktionen bleiben, wie sie sind.':
    'Yukora keeps your existing messages running. Text and reactions stay as they are.',
  'Kanal durchsuchen': 'Search channel',
  'Nachricht laden': 'Load message',
  'Keine passenden Nachrichten gefunden. Nutze bei älteren Nachrichten den Link.':
    'No matching messages found. For older messages, use the link.',
  'Nicht übertragbar: Rollenlimits (limit, maxroles) und verknüpfte Nachrichten (link). Pro Nachricht sind höchstens 20 Reaktionen möglich.':
    'Cannot be transferred: role limits (limit, maxroles) and linked messages (link). Each message can have at most 20 reactions.',
  'Tag gespeichert, aber noch ausgeschaltet': 'Tag saved, but still switched off',
  'Tag übernommen': 'Tag imported',
  'Hol dir den Quelltext mit /tag raw oder aus dem Carl-bot-Dashboard. Yukora übersetzt die Variablen.':
    'Get the source with /tag raw or from the Carl-bot dashboard. Yukora translates the variables.',
  'Name des Tags': 'Tag name',
  'Kleinbuchstaben, Zahlen, - und _, höchstens 32 Zeichen.':
    'Lowercase letters, numbers, - and _, at most 32 characters.',
  Quelltext: 'Source',
  'Aus /tag raw kopiert': 'Copied from /tag raw',
  'Entfernt die Backslashes vor Sonderzeichen. Bei Text aus dem Dashboard ausschalten.':
    'Removes the backslashes before special characters. Switch off for text from the dashboard.',
  Ergebnis: 'Result',
  'Der Tag wird ausgeschaltet gespeichert, damit nichts Falsches passiert. Passe ihn unter „Custom Commands“ an und schalte ihn dann ein.':
    'The tag is saved switched off so nothing goes wrong. Adjust it under “Custom Commands” and then switch it on.',
  'Tag übernehmen': 'Import tag',
  'Zeile {line}: Wert nicht erkannt': 'Line {line}: value not recognized',
  'Zeile {line}: „{name}“ nicht eindeutig gefunden': 'Line {line}: no unique match for “{name}”',
  'Zeile {line}: Mitglied kommt doppelt vor': 'Line {line}: member appears twice',
  'Suche fehlgeschlagen': 'Search failed',
  '{imported} Mitglieder übernommen': '{imported} members imported',
  '{kept} hatten in Yukora schon gleich viel oder mehr XP.':
    '{kept} already had as much or more XP in Yukora.',
  'Eine Zeile pro Mitglied: ID oder Benutzername, Semikolon, dann XP oder Level.':
    'One line per member: ID or username, semicolon, then XP or level.',
  'Levelkurve von Carl-bot übernehmen': 'Use Carl-bot’s level curve',
  'Stellt Basis 100 und Zuwachs 5 ein. Damit ergeben gleich viele XP genau dasselbe Level. Level bestehender Mitglieder werden neu berechnet.':
    'Sets base 100 and growth 5, so the same XP gives exactly the same level. Levels of existing members are recalculated.',
  'Vorhandene Werte ersetzen': 'Replace existing values',
  'Aus = der höhere XP-Wert bleibt erhalten.': 'Off = the higher XP value is kept.',
  '{count} Namen auf dem Server suchen': 'Look up {count} names on the server',
  '{ready} von {count} Zeilen bereit': '{ready} of {count} lines ready',
  'Diese Zeilen werden übersprungen': 'These lines will be skipped',
  '… und {count} weitere': '… and {count} more',
  'Level übernehmen': 'Import levels',
  Mitglieder: 'Members',
  'Beitritt & Austritt': 'Joins & leaves',
  Sprachkanäle: 'Voice channels',
  'Logging übernommen': 'Logging imported',
  'Führe /log export aus und füge die Zahl hier ein. Bestehende Log-Kanäle bleiben.':
    'Run /log export and paste the number here. Existing log channels are kept.',
  'Code aus /log export': 'Code from /log export',
  'Das ist kein gültiger Code. Erwartet wird nur eine Zahl.':
    'This is not a valid code. Only a number is expected.',
  'In Yukora nicht vorhanden: {v}': 'Not available in Yukora: {v}',
  'Der Code enthält keine Kanäle. Wähle sie bitte aus; ohne Kanal wird die Gruppe ausgelassen.':
    'The code contains no channels. Please choose them; groups without a channel are skipped.',
  '{count} Ereignisse': '{count} events',
  'Logging übernehmen': 'Import logging',
  Willkommensnachricht: 'Welcome message',
  'Bann-Nachricht': 'Ban message',
  'Texte übernommen': 'Texts imported',
  'Begrüßung und andere Texte': 'Welcome and other texts',
  'Kopiere die Texte aus dem Carl-bot-Dashboard. Eine neue Willkommensnachricht kommt dazu, die anderen Texte ersetzen den bisherigen Stand.':
    'Copy the texts from the Carl-bot dashboard. The welcome message is added; the other texts replace what is there now.',
  'Bitte ändere den Text, bevor du ihn übernimmst.': 'Please change the text before importing it.',
  'Die Nachricht wird ausgeschaltet gespeichert. Passe sie danach unter „Welcome & Farewell“ an.':
    'The message is saved switched off. Adjust it afterwards under “Welcome & Farewell”.',
  'Kanal für die Begrüßung': 'Welcome channel',
  'Kanal für Abschied und Bann': 'Farewell and ban channel',
  'Texte übernehmen': 'Import texts',
  'Von Hand übertragen': 'Transfer manually',
  'Dafür gibt es keinen Import. Links die Yukora-Seite, rechts die Quelle bei Carl-bot.':
    'There is no import for these. Yukora page on the left, source in Carl-bot on the right.',
  'Übernimm deine Einstellungen Schritt für Schritt. Du siehst jedes Ergebnis, bevor es gespeichert wird.':
    'Bring over your settings step by step. You see every result before it is saved.',
  'So klappt der Wechsel ohne doppelte Nachrichten': 'How to switch without duplicate messages',
  'Hier alles übernehmen. Der Import schaltet keine Module ein.':
    'Import everything here. The import does not switch on any modules.',
  'Die Funktion bei Carl-bot abschalten.': 'Switch the feature off in Carl-bot.',
  'Das passende Modul in Yukora einschalten und kurz testen.':
    'Switch on the matching module in Yukora and test it briefly.',
  'Carl-bot erst entfernen, wenn alles läuft.': 'Only remove Carl-bot once everything works.',
  'Ist ein Modul schon aktiv, gilt Übernommenes sofort. Reaction Roles und Custom Commands (Tags) sind von Anfang an aktiv: Schalte sie bei Bedarf vor dem Import aus. Sonst antworten bei gleichem Präfix beide Bots.':
    'If a module is already active, imported settings apply immediately. Reaction Roles and Custom Commands (tags) are active from the start: switch them off before importing if needed. Otherwise both bots reply when they share a prefix.',
  'Levelrollen und ignorierte Kanäle': 'Level roles and ignored channels',
  'Verwarnungen und Warnstufen': 'Warnings and warning thresholds',
  'Carl-bot bietet keinen Gesamtexport an. Yukora fragt dich nie nach Zugangsdaten für Carl-bot und steht in keiner Verbindung zu Carl-bot oder dessen Betreibern.':
    'Carl-bot offers no full export. Yukora never asks for your Carl-bot credentials and is not affiliated with Carl-bot or its operators.',
  'Rollen synchronisiert': 'Roles synchronized',
  'Die Nachricht stammt von einem anderen Autor, ihr Text lässt sich nur dort ändern.':
    'The message was written by someone else, so its text can only be changed there.',
  'AutoPurge für 10 Kanäle': 'AutoPurge for 10 channels',
  'AutoPurge für 50 Kanäle': 'AutoPurge for 50 channels',
  'Alle Nachrichten': 'All messages',
  'Nur Nachrichten von Mitgliedern': 'Only messages from members',
  'Nur Nachrichten von Bots und Webhooks': 'Only messages from bots and webhooks',
  'Hält Kanäle sauber: Nachrichten, die älter als die eingestellte Zeit sind, werden laufend automatisch gelöscht.':
    'Keeps channels clean: messages older than the configured time are continuously deleted.',
  'Gelöschte Nachrichten lassen sich nicht wiederherstellen': 'Deleted messages cannot be restored',
  'Nach dem Speichern werden auch vorhandene Nachrichten gelöscht, die älter als die eingestellte Zeit sind. Nachrichten über 14 Tage bleiben stehen, weil Discord sie nicht gesammelt löschen lässt. Reaction Roles, Sticky Messages, Temp-Voice-Bedienfelder und offene Vorschläge bleiben immer erhalten.':
    'After saving, existing messages older than the configured time are deleted as well. Messages older than 14 days stay, because Discord does not allow bulk-deleting them. Reaction roles, sticky messages, temp voice panels and open suggestions are always kept.',
  'Der Bot prüft jede Minute und braucht dort die Rechte „Kanal ansehen“, „Nachrichtenverlauf anzeigen“ und „Nachrichten verwalten“, in Sprachkanälen auch „Verbinden“. Löschungen durch AutoPurge erscheinen nicht im Logging.':
    'The bot checks every minute and needs the permissions View Channel, Read Message History and Manage Messages there, plus Connect in voice channels. Deletions by AutoPurge do not appear in the logging.',
  'Kanal hinzufügen': 'Add channel',
  'Noch kein Kanal eingerichtet.': 'No channel set up yet.',
  'Löschen, wenn älter als': 'Delete when older than',
  '1 Minute bis 13 Tage': '1 minute to 13 days',
  'Welche Nachrichten': 'Which messages',
  'Angepinnte behalten': 'Keep pinned messages',
  'Dem Bot fehlen hier Rechte: Kanal ansehen, Nachrichtenverlauf anzeigen und Nachrichten verwalten.':
    'The bot is missing permissions here: View Channel, Read Message History and Manage Messages.',
  'Letzter Durchlauf fehlgeschlagen. Der Bot versucht es in 15 Minuten erneut.':
    'Last run failed. The bot will try again in 15 minutes.',
  'Letzter Durchlauf: {time} · {count} gelöscht': 'Last run: {time} · {count} deleted',
  'Sprachkanäle, in denen die Kamera an sein muss. Beitreten kann jeder; wer die Kamera zu lange aus hat, wird getrennt.':
    'Voice channels in which the camera must be on. Anyone can join; members whose camera is off for too long are disconnected.',
  'Kanäle und Frist': 'Channels and time limit',
  'Die Frist beginnt beim Beitreten ohne Kamera oder beim Ausschalten und endet, sobald die Kamera an ist. Eine Bildschirmübertragung zählt nicht als Kamera.':
    'The time limit starts when joining without a camera or turning it off, and ends as soon as the camera is on. Screen sharing does not count as a camera.',
  'CamOnly-Sprachkanäle': 'Cam-only voice channels',
  'Mitglieder brauchen dort in Discord das Recht „Video“.':
    'Members need the “Video” permission there in Discord.',
  'Trennen nach': 'Disconnect after',
  '30 Sekunden bis 1 Stunde': '30 seconds to 1 hour',
  'Diese Rollen werden nie getrennt. Bots sind immer ausgenommen.':
    'These roles are never disconnected. Bots are always exempt.',
  'Hinweise an Mitglieder': 'Notices to members',
  'Vorher erinnern': 'Remind beforehand',
  'Erwähnt das Mitglied eine Minute vor Ablauf im Chat des Sprachkanals (bei kurzen Fristen nach der Hälfte)':
    "Mentions the member in the voice channel's chat one minute before the limit (for short limits, at half time)",
  'Direktnachricht nach dem Trennen': 'Direct message after disconnecting',
  'Erklärt, warum die Verbindung getrennt wurde': 'Explains why the connection was closed',
  'Bot-Sprache': 'Bot language',
  'Tag (1–31)': 'Day (1–31)',
  'Sprache der Bot-Antworten, Logs und Standardtexte auf diesem Server.':
    'Language of bot replies, logs and default texts on this server.',
  ' · Antwort per DM': ' · reply via DM',
  ' · Auslöser wird gelöscht': ' · trigger is deleted',
  ' · Reaktionen: {v}': ' · reactions: {v}',
  ' · wiederholt alle {v} h': ' · repeats every {v} h',
  '· Benutzer {userId} ·': '· User {userId} ·',
  '· zuletzt geprüft:': '· last checked:',
  '({timezone}) · nächste Ausführung:': '({timezone}) · next run:',
  '(Ausgabe durch {require}/{blacklist} blockiert)': '(output blocked by {require}/{blacklist})',
  '{activeWarnings} aktive Warnungen': '{activeWarnings} active warnings',
  '{actorId}: {actions} Aktionen': '{actorId}: {actions} actions',
  '{actorId}: {logins} Logins': '{actorId}: {logins} logins',
  '{count} / {limit} Begrüßungen (z. B. in mehreren Kanälen)':
    '{count} / {limit} welcome messages (e.g. in several channels)',
  '{count} / {limit} Kanäle': '{count} / {limit} channels',
  '{count} aktive zeitlich begrenzte Strafe(n)': '{count} active temporary punishment(s)',
  '{count} eingetragen, sortiert nach dem nächsten Geburtstag':
    '{count} registered, sorted by the next birthday',
  '{count} Module aktiv': '{count} modules active',
  '{count} Rollen': '{count} roles',
  '{count} Server': '{count} servers',
  '{count} vertraut · {count2} blockiert · seit {v} Min.':
    '{count} trusted · {count2} blocked · for {v} min.',
  '{deleted} Einträge zurückgesetzt': '{deleted} entries reset',
  '{feature} ist ab {v} verfügbar': '{feature} is available from {v}',
  '{guildSlots} Server-Slot{v}': '{guildSlots} server slot{v}',
  '{stars} Sterne': '{stars} stars',
  '{steps} Schritte': '{steps} steps',
  '{total} Einträge': '{total} entries',
  '{v} Fälle': '{v} cases',
  '{v}:00 Uhr': '{v}:00',
  '@Benutzer': '@User',
  '@everyone / @here ohne Berechtigung': '@everyone / @here without permission',
  '**{user(name)}** hat den Server verlassen.': '**{user(name)}** has left the server.',
  '**Autor:** @Alex\n**Kanal:** #allgemein\n\nHallo zusammen!':
    '**Author:** @Alex\n**Channel:** #general\n\nHello everyone!',
  '/Monat': '/month',
  '#{caseNumber} {type} {v} bis': '#{caseNumber} {type} {v} until',
  '© {v} Yukora. Nicht mit Discord Inc. verbunden.': '© {v} Yukora. Not affiliated with Discord Inc.',
  '⏳ Warteraum': '⏳ Waiting room',
  '🎉 heute': '🎉 today',
  '🔨 **{user(name)}** wurde gebannt.': '🔨 **{user(name)}** was banned.',
  '€/Monat (inkl. MwSt., jährliche Zahlung günstiger).': '€/month (incl. VAT, cheaper with annual billing).',
  '€/Monat, Premium Plus': '€/month, Premium Plus',
  '0 = dauerhaft. Rolle wird nach Ablauf automatisch entfernt.':
    '0 = permanent. The role is removed automatically when it expires.',
  '0 = keine Mindestanzahl': '0 = no minimum',
  '0 = sofort (max. 7 Tage)': '0 = immediately (max. 7 days)',
  '0 = unbegrenzt. Statistiken unterliegen zusätzlich dem Limit deiner Stufe.':
    "0 = unlimited. Statistics are also subject to your tier's limit.",
  '0 = Warnungen zählen dauerhaft.': '0 = warnings count permanently.',
  '1 Server': '1 server',
  '10 Automod-Regeln': '10 automod rules',
  '100 Automod-Regeln': '100 automod rules',
  '1000 Custom Commands': '1000 custom commands',
  '250 Custom Commands': '250 custom commands',
  '3 Feeds': '3 feeds',
  '3 Server': '3 servers',
  '365 Tage Statistiken': '365 days of statistics',
  '50 Custom Commands': '50 custom commands',
  '90 Tage Statistiken': '90 days of statistics',
  'Ab Länge': 'From length',
  'Ab Premium verfügbar.': 'Available from Premium.',
  'Ab Warnungen': 'From warnings',
  Abbrechen: 'Cancel',
  Abgleich: 'Matching',
  Ablaufdatum: 'Expiry date',
  Abmelden: 'Log out',
  'Abonnement vergeben': 'Grant subscription',
  'Abonnement verwalten': 'Manage subscription',
  'Abonnement widerrufen': 'Revoke subscription',
  Abonnements: 'Subscriptions',
  Abonnieren: 'Subscribe',
  Abos: 'Subscriptions',
  Abschied: 'Farewell',
  Abschiedsnachricht: 'Farewell message',
  'Account-Alter': 'Account age',
  Akteur: 'Actor',
  Aktion: 'Action',
  'Aktion entfernen': 'Remove action',
  'Aktion für neue Mitglieder': 'Action for new members',
  'Aktionen ({count}/{cap})': 'Actions ({count}/{cap})',
  'Aktionen (in Reihenfolge)': 'Actions (in order)',
  'Aktionen der letzten 30 Tage': 'Actions in the last 30 days',
  Aktionstyp: 'Action type',
  aktiv: 'active',
  Aktiv: 'Active',
  'Aktive Automod-Regeln': 'Active automod rules',
  'Aktive Flags gelten global (leere Serverliste) oder nur für die eingetragenen Server.':
    'Active flags apply globally (empty server list) or only to the listed servers.',
  'Aktive Kanäle': 'Active channels',
  Aktivieren: 'Enable',
  Aktivität: 'Activity',
  'Aktivste Moderatoren': 'Most active moderators',
  Aktualisieren: 'Refresh',
  'Aktuelle Stufe dieses Servers': 'Current tier of this server',
  'Alarm an Kanal': 'Alert to channel',
  Alarmkanal: 'Alert channel',
  Aliase: 'Aliases',
  Alle: 'All',
  'Alle Änderungen über das Dashboard und die API für diesen Server – wer hat wann was geändert.':
    'All changes made via the dashboard and the API for this server – who changed what and when.',
  'Alle Fälle mit Fall-ID, inklusive Automod. Gründe nachträglich bearbeiten, Strafen aufheben, Profile ansehen.':
    'All cases with case IDs, including automod. Edit reasons afterwards, revoke punishments, view profiles.',
  'Alle Kernfunktionen sind kostenlos. Premium erweitert Limits und schaltet Extras frei.':
    'All core features are free. Premium raises limits and unlocks extras.',
  'Alle Kernmodule': 'All core modules',
  'Alle Links blockieren': 'Block all links',
  'Alle Moderationsaktionen werden hier als Fall protokolliert.':
    'All moderation actions are logged here as cases.',
  'Alle Quellen': 'All sources',
  'Alle Typen': 'All types',
  'Alle XP zurücksetzen': 'Reset all XP',
  'Alle XP zurücksetzen?': 'Reset all XP?',
  'Alles, was dein Server braucht': 'Everything your server needs',
  'Als Vorlage speichern': 'Save as template',
  'Änderung fehlgeschlagen': 'Change failed',
  'Anfrage fehlgeschlagen ({status})': 'Request failed ({status})',
  'Anhang-Spam': 'Attachment spam',
  Ankündigung: 'Announcement',
  Anlegen: 'Create',
  Anmelden: 'Log in',
  'Anonyme Vorschläge erlauben': 'Allow anonymous suggestions',
  Ansehen: 'View',
  'Antwort {v}': 'Answer {v}',
  'Antwort entfernen': 'Remove answer',
  'Antwort nur für Aufrufer (Tags per Slash)': 'Reply only visible to the caller (tags via slash)',
  Antworten: 'Answers',
  Anwenden: 'Apply',
  'API antwortet für Nicht-Admins mit 503, der Bot beantwortet Befehle mit einem Hinweis.':
    'The API responds with 503 for non-admins; the bot answers commands with a notice.',
  Art: 'Type',
  'Audit & Missbrauch': 'Audit & abuse',
  'Audit filtern': 'Filter audit',
  'Audit-Log': 'Audit log',
  'Auf dieser Instanz werden Premium-Pakete manuell durch die Administration vergeben.':
    'On this instance, Premium plans are granted manually by the administration.',
  'Aufbewahrung (Tage)': 'Retention (days)',
  'Auffälligkeiten (24 h)': 'Anomalies (24 h)',
  'Aufheben fehlgeschlagen': 'Revoking failed',
  Aus: 'Off',
  'Aus = nur die höchste erreichte Belohnungsrolle behalten.':
    'Off = keep only the highest reward role reached.',
  'Ausgenommene Benutzer-IDs': 'Excluded user IDs',
  'Ausgenommene Kanäle': 'Excluded channels',
  'Ausgenommene Rollen': 'Excluded roles',
  'Ausgeschlossene Rollen': 'Excluded roles',
  'Auslösende Nachricht löschen': 'Delete the triggering message',
  Austritt: 'Leave',
  'Auswahl entfernen': 'Clear selection',
  Auswählen: 'Select',
  'Auswählen…': 'Select…',
  Auswahlmenü: 'Select menu',
  'Automatische Aktionen bei Nachrichten, Beitritten oder Austritten – z. B. Auto-Antworten, Reaktionen oder Rollen.':
    'Automatic actions on messages, joins or leaves – e.g. auto-replies, reactions or roles.',
  'Automatische Antworten, Reaktionen und Cron-basierte Ankündigungen.':
    'Automatic replies, reactions and cron-based announcements.',
  'Automatische Strafe bei Erreichen einer Anzahl aktiver Warnungen.':
    'Automatic punishment when a number of active warnings is reached.',
  'Autor bei Entscheidung per DM benachrichtigen': 'Notify the author via DM on decision',
  'Autor-Icon-URL': 'Author icon URL',
  'Ban, Kick, Timeout, Warnungen mit Fall-IDs, Notizen, Eskalationsstufen und Modlog.':
    'Ban, kick, timeout, warnings with case IDs, notes, escalation levels and modlog.',
  Bann: 'Ban',
  'Bann-Ankündigung': 'Ban announcement',
  Bannen: 'Ban',
  'Banns öffentlich ankündigen': 'Announce bans publicly',
  Bearbeiten: 'Edit',
  'Bedingung: {label}': 'Condition: {label}',
  'Befehl löschen?': 'Delete command?',
  Befehle: 'Commands',
  'Befehle & Rechte': 'Commands & permissions',
  'Befehle suchen': 'Search commands',
  'Befehlsrechte gespeichert': 'Command permissions saved',
  'Beginnt mit': 'Starts with',
  'Begründung (optional)': 'Reason (optional)',
  'Begründung: {decisionReason}': 'Reason: {decisionReason}',
  Begrüßung: 'Welcome',
  'Begrüßungen, DMs, Abschiede und Bann-Ankündigungen mit Embed-Builder.':
    'Welcome messages, DMs, farewells and ban announcements with an embed builder.',
  'Begrüßungs-, Abschieds- und DM-Nachrichten sowie Bann-Ankündigungen.':
    'Welcome, farewell and DM messages as well as ban announcements.',
  'Bei mehreren Antworten wählt der Bot zufällig eine aus.':
    'With multiple answers the bot picks one at random.',
  'Beispiel-Argumente, z. B. hallo welt': 'Example arguments, e.g. hello world',
  'Beispiel-Log': 'Example log',
  'Beispiel: !regeln mit einem Embed der Serverregeln.': 'Example: !rules with an embed of the server rules.',
  Beitritt: 'Join',
  Beitritte: 'Joins',
  'Beleidigungen/Slurs': 'Insults/slurs',
  Belohnung: 'Reward',
  'Belohnungen stapeln': 'Stack rewards',
  'Benachrichtigung, wenn der Kanal live geht (Twitch Helix API).':
    'Notification when the channel goes live (Twitch Helix API).',
  'Benachrichtigungen für Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele. Abfrage alle paar Minuten durch den Worker.':
    'Notifications for Twitch streams, YouTube videos, RSS feeds and free games. Polled every few minutes by the worker.',
  'Benutzer suchen': 'Search users',
  'Benutzer-ID': 'User ID',
  'Benutzer-ID, Server-ID oder Aktionspräfix (z. B. admin.)':
    'User ID, server ID or action prefix (e.g. admin.)',
  'Benutzer-ID: 123456789012345678': 'User ID: 123456789012345678',
  Benutzerlimit: 'User limit',
  Beschreibung: 'Description',
  Beschriftung: 'Label',
  'Besitzer {ownerId}': 'Owner {ownerId}',
  'Besitzer erhält Discord-Rechte': 'Owner receives Discord permissions',
  'Besitzer können einen Warteraum aktivieren: Wer ihn betritt, bittet im Kanal-Chat um Einlass und wird per Button hereingelassen':
    'Owners can enable a waiting room: whoever joins it asks for entry in the channel chat and is let in with a button',
  Bestätigen: 'Confirm',
  Bestätigung: 'Confirmation',
  'Bestimmte Domains blockieren (Blacklist)': 'Block specific domains (blacklist)',
  'Betreiber dieser Yukora-Instanz': 'Operator of this Yukora instance',
  'Betroffene per DM benachrichtigen': 'Notify affected members via DM',
  'Bild ungültig': 'Invalid image',
  'Bild-URL': 'Image URL',
  'Binding – Auswahl ist endgültig': 'Binding – choice is final',
  'Bitte Eingaben prüfen': 'Please check your input',
  Blau: 'Blue',
  'Blockierte Domains': 'Blocked domains',
  'Bot einladen': 'Invite bot',
  'Bot nicht eingeladen': 'Bot not invited',
  'Bot-Branding': 'Bot branding',
  'Bots ignorieren': 'Ignore bots',
  'Bots überspringen': 'Skip bots',
  'Branding angewendet': 'Branding applied',
  'Buttons zum Verwalten direkt im Chat des Sprachkanals':
    "Management buttons right in the voice channel's chat",
  'Checkout abgebrochen': 'Checkout cancelled',
  'Checkout nicht möglich': 'Checkout not possible',
  'Commands: Präfix-Aufruf. Tags: /tag zeigen': 'Commands: prefix invocation. Tags: /tag show',
  'Cooldown (Sekunden)': 'Cooldown (seconds)',
  'Cooldown pro Benutzer': 'Cooldown per user',
  'Cooldown pro Mitglied': 'Cooldown per member',
  'Cron-Ausdruck': 'Cron expression',
  'Custom Command': 'Custom command',
  'Dafür {upvotes} · Dagegen {downvotes}': 'For {upvotes} · Against {downvotes}',
  'Das Embed enthält ungültige Werte (z. B. URL oder Farbe).':
    'The embed contains invalid values (e.g. URL or color).',
  'Dashboard-Zugriff': 'Dashboard access',
  'Datei konnte nicht gelesen werden': 'The file could not be read',
  'Daten exportieren': 'Export data',
  Datenaufbewahrung: 'Data retention',
  'Datenexport (DSGVO Art. 15/20)': 'Data export (GDPR Art. 15/20)',
  Datenschutz: 'Privacy',
  Datenschutzerklärung: 'Privacy policy',
  'Dauer (Timeout/Tempbann)': 'Duration (timeout/tempban)',
  Deaktivieren: 'Disable',
  'Dein Abonnement wird in wenigen Sekunden aktiviert.':
    'Your subscription will be activated in a few seconds.',
  'Dein Discord-Server,': 'Your Discord server,',
  'Deine Abonnements': 'Your subscriptions',
  'Deine Rechte': 'Your rights',
  'Deine Server': 'Your servers',
  'Der Geburtstag von {username} wird entfernt.': 'The birthday of {username} will be removed.',
  'Der Sprachkanal wird gelöscht und alle Mitglieder werden getrennt.':
    'The voice channel will be deleted and all members disconnected.',
  'Die Änderungen sind sofort für den Bot aktiv.': 'The changes take effect for the bot immediately.',
  'Das Modul ist noch ausgeschaltet. Die Änderungen wirken, sobald du es einschaltest.':
    'The module is still switched off. The changes take effect once you switch it on.',
  'Dieses Modul ist ausgeschaltet': 'This module is switched off',
  'Diese Befehle antworten erst, wenn du es einschaltest: {v}':
    'These commands only respond once you switch it on: {v}',
  'Deine Einstellungen wirken erst, wenn du es einschaltest.':
    'Your settings only take effect once you switch it on.',
  'Jetzt einschalten': 'Switch on now',
  'Modul „{name}“ ist aus': 'Module “{name}” is off',
  'Die Anmeldung wurde abgebrochen.': 'The login was cancelled.',
  'Die Liste wird plattformweit von Administratoren gepflegt.':
    'The list is maintained platform-wide by administrators.',
  'Die Nachricht wird auch in Discord gelöscht.': 'The message will also be deleted in Discord.',
  'Die Nutzung muss im Einklang mit den Nutzungsbedingungen und Community-Richtlinien von Discord stehen.':
    "Use must comply with Discord's Terms of Service and Community Guidelines.",
  'Dies kann nicht rückgängig gemacht werden.': 'This cannot be undone.',
  'Diese Seite existiert nicht.': 'This page does not exist.',
  'Dieser Bereich ist ausschließlich für Plattform-Administratoren.':
    'This area is reserved for platform administrators.',
  'Dieser Server': 'This server',
  'Dieser Vorgang kann nicht rückgängig gemacht werden. Gib LÖSCHEN ein, um fortzufahren.':
    'This action cannot be undone. Type DELETE to continue.',
  'Dieses Konto wurde gesperrt. Bitte kontaktiere den Support.':
    'This account has been suspended. Please contact support.',
  'Dieses Modul wurde vom Betreiber vorübergehend abgeschaltet (z. B. wegen einer Störung). Deine Einstellungen bleiben erhalten und gelten wieder, sobald es freigegeben ist.':
    'This module has been temporarily switched off by the operator (e.g. because of an incident). Your settings are kept and apply again as soon as it is re-enabled.',
  'Direktnachricht an Mitglied (optional)': 'Direct message to the member (optional)',
  'Direktnachricht beim Beitritt': 'Direct message on join',
  'Discord-Einladungen zu anderen Servern': 'Discord invites to other servers',
  'Diskussions-Thread erstellen': 'Create a discussion thread',
  'DM senden': 'Send DM',
  'DM-Nachricht': 'DM message',
  'Drop – nur entfernen': 'Drop – remove only',
  'Du benötigst die Berechtigung „Server verwalten“ auf einem Server.':
    'You need the “Manage Server” permission on a server.',
  Duplikate: 'Duplicates',
  'Dürfen jeden temporären Kanal steuern (zusätzlich zu „Kanäle verwalten“)':
    'May control every temporary channel (in addition to “Manage Channels”)',
  'Dürfen mit /suggestion entscheiden': 'May decide with /suggestion',
  'Echtzeit-Ereignisse dieses Servers über WebSocket, seit diese Seite geöffnet ist (z. B. neue Fälle oder Änderungen anderer Admins).':
    'Real-time events of this server via WebSocket since this page was opened (e.g. new cases or changes by other admins).',
  'Eigene Befehle mit dem Präfix aus den Einstellungen sowie Tags über /tag. Antworten unterstützen TagScript (Variablen, Bedingungen, Zufall, Mathe, Rollenaktionen) – sicher ausgeführt mit Schrittlimit.':
    'Custom commands with the prefix from the settings and tags via /tag. Responses support TagScript (variables, conditions, randomness, math, role actions) – executed safely with a step limit.',
  'Eigene Befehle und Tags mit TagScript: Variablen, Bedingungen, Zufall und Rollenaktionen.':
    'Custom commands and tags with TagScript: variables, conditions, randomness and role actions.',
  'Eigene Liste unerwünschter Wörter': 'Custom list of unwanted words',
  'Eigene Nachrichten zählen (Self-Star)': 'Count own messages (self-star)',
  'Eigene reguläre Ausdrücke': 'Custom regular expressions',
  'Eigenes Bot-Branding': 'Custom bot branding',
  'Eigenes Embed verwenden': 'Use a custom embed',
  'Ein Begriff pro Zeile. Wird von allen Automod-Regeln des Typs „Beleidigungen/Slurs“ verwendet.':
    'One term per line. Used by all automod rules of type “Insults/slurs”.',
  'Eine Nachricht bleibt immer am Ende des Kanals; der Bot postet sie nach neuen Nachrichten erneut.':
    'A message always stays at the bottom of the channel; the bot reposts it after new messages.',
  'Eine Server-ID pro Zeile. Leer = gilt für alle Server.':
    'One server ID per line. Empty = applies to all servers.',
  Eingabe: 'Input',
  'Eingeben und Enter drücken': 'Type and press Enter',
  eingeschränkt: 'restricted',
  'Eingetragene Geburtstage': 'Registered birthdays',
  Einheit: 'Unit',
  Einladen: 'Invite',
  'Einladungen zu diesem Server erlauben': 'Allow invites to this server',
  Einladungslinks: 'Invite links',
  Einmalig: 'One-time',
  'Einmalige oder wiederkehrende Ankündigungen (Cron, mindestens alle 10 Minuten) in der gewählten Zeitzone.':
    'One-time or recurring announcements (cron, at most every 10 minutes) in the selected time zone.',
  Einschränkungen: 'Restrictions',
  Einstellungen: 'Settings',
  'Einstellungen merken': 'Remember settings',
  Eintragen: 'Add',
  'Embed gesamt: {totalEmbed}/6000 Zeichen': 'Embed total: {totalEmbed}/6000 characters',
  'Embed verwenden': 'Use embed',
  'Emoji-Spam': 'Emoji spam',
  'endet zum Periodenende': 'ends at period end',
  Entbannt: 'Unbanned',
  Entbannung: 'Unban',
  Entfernen: 'Remove',
  Enthält: 'Contains',
  'Enthält Wort': 'Contains word',
  'Entscheidung gespeichert': 'Decision saved',
  'Entscheidungs-Log': 'Decision log',
  Ereignis: 'Event',
  'Erforderliche Rollen': 'Required roles',
  'Erfordert Premium': 'Requires Premium',
  'Erinnerung gelöscht': 'Reminder deleted',
  'Erkennt viele Beitritte in kurzer Zeit.': 'Detects many joins in a short time.',
  'Erlaubte Domains': 'Allowed domains',
  'Erlaubte Einladungscodes': 'Allowed invite codes',
  'Erlaubte Kanäle': 'Allowed channels',
  'Erlaubte Rollen': 'Allowed roles',
  'Erneut posten nach … Nachrichten': 'Repost after … messages',
  'Erneut versuchen': 'Try again',
  'Erstellen fehlgeschlagen': 'Creating failed',
  Erweitert: 'Advanced',
  'Eskalation bei Wiederholung': 'Escalation on repetition',
  Exakt: 'Exact',
  'Faire Preise': 'Fair prices',
  Faktor: 'Factor',
  'Fall #{caseId}': 'Case #{caseId}',
  Fälle: 'Cases',
  Farbe: 'Color',
  'Farbe wählen': 'Choose color',
  'Farbschema wechseln': 'Toggle color scheme',
  'Feature-Flags & Notschalter': 'Feature flags & kill switches',
  'Feed löschen?': 'Delete feed?',
  'Feed-URL': 'Feed URL',
  Fehler: 'Error',
  'Fehler (24 h)': 'Errors (24 h)',
  'Fehler: {lastError}': 'Error: {lastError}',
  'Fehler: {message}': 'Error: {message}',
  'Fehlerhafte Felder: {v}': 'Invalid fields: {v}',
  Feld: 'Field',
  'Feld löschen': 'Delete field',
  'Felder ({count}/25)': 'Fields ({count}/25)',
  'Footer-Icon-URL': 'Footer icon URL',
  'Füge mindestens eine Rolle hinzu.': 'Add at least one role.',
  Funktion: 'Feature',
  Funktionen: 'Features',
  'für {username}': 'for {username}',
  'Für die Altersanzeige; andere Mitglieder sehen das Jahr nicht':
    'For showing the age; other members do not see the year',
  'Für ein Mitglied dieses Servers. Die Benutzer-ID findest du in Discord per Rechtsklick → „Benutzer-ID kopieren“ (Entwicklermodus).':
    'For a member of this server. You can find the user ID in Discord via right-click → “Copy User ID” (developer mode).',
  'Für jeden Server': 'For every server',
  'Ganzes Wort': 'Whole word',
  'Geburtsjahr erlauben': 'Allow birth year',
  'Geburtstag eintragen': 'Add birthday',
  'Geburtstag gelöscht': 'Birthday deleted',
  'Geburtstag gespeichert': 'Birthday saved',
  'Geburtstag löschen': 'Delete birthday',
  'Geburtstag löschen?': 'Delete birthday?',
  Geburtstagsrolle: 'Birthday role',
  Gelöscht: 'Deleted',
  'Generator entfernen': 'Remove generator',
  Generatoren: 'Generators',
  'Geschützte Rollen': 'Protected roles',
  gesperrt: 'locked',
  'Gesperrt – sichtbar, nur Vertraute können beitreten': 'Locked – visible, only trusted members can join',
  'Gesperrt durch Administration': 'Suspended by the administration',
  'Gesperrte Kanäle': 'Blocked channels',
  'Gesperrte Rollen': 'Blocked roles',
  'Gesperrte Wörter in Kanalnamen': 'Forbidden words in channel names',
  'Gilt für alle Regeln. Administratoren und der Server-Eigentümer sind immer ausgenommen.':
    'Applies to all rules. Administrators and the server owner are always exempt.',
  'Gleiche Nachricht wiederholt': 'Same message repeated',
  'Globale Ankündigung': 'Global announcement',
  'Globale Ausnahmen': 'Global exemptions',
  'Gratis-Spiele': 'Free games',
  Gratulation: 'Congratulation',
  Grau: 'Gray',
  'Greift, wenn @everyone oder @here ohne die Berechtigung „Alle erwähnen“ verwendet wird.':
    'Triggers when @everyone or @here is used without the “Mention Everyone” permission.',
  'Groß-/Kleinschreibung beachten': 'Case-sensitive',
  Großbuchstaben: 'Capital letters',
  Grün: 'Green',
  'Grund aktualisiert': 'Reason updated',
  'Grund bearbeiten': 'Edit reason',
  'Grund erforderlich': 'Reason required',
  'Grund für Fall #{caseNumber}': 'Reason for case #{caseNumber}',
  'Grundlegende Einstellungen für diesen Server.': 'Basic settings for this server.',
  'Gültig bis (leer = unbefristet)': 'Valid until (empty = unlimited)',
  Haftung: 'Liability',
  'Hallo {user(mention)}!': 'Hello {user(mention)}!',
  Herunterladen: 'Download',
  'Heute um 12:00': 'Today at 12:00',
  'Hinweis im Kanal': 'Notice in the channel',
  Hinzufügen: 'Add',
  'Höher = früher geprüft': 'Higher = checked earlier',
  'Höhere Limits & mehr Funktionen': 'Higher limits & more features',
  'Ignorierte Kanäle': 'Ignored channels',
  'Ignorierte Rollen': 'Ignored roles',
  'Im aktuellen Kanal': 'In the current channel',
  'Im Modlog protokollieren': 'Log in the modlog',
  Importieren: 'Import',
  'In deiner lokalen Browser-Zeit': 'In your local browser time',
  'In der Zeitzone des Mitglieds bzw. des Servers (Allgemein → Zeitzone)':
    'In the time zone of the member or the server (General → Time zone)',
  'In festem Kanal': 'In a fixed channel',
  Inaktiv: 'Inactive',
  'Innerhalb (Minuten)': 'Within (minutes)',
  'Interface gesendet': 'Interface sent',
  'Interface senden': 'Send interface',
  'Interface-Kanal': 'Interface channel',
  'Interne Notizen': 'Internal notes',
  'ist ein Notschalter: Das Modul gilt in Bot, Worker und API sofort als deaktiviert und lässt sich im Dashboard nicht einschalten – ohne Deployment, Einstellungen bleiben erhalten.':
    'is a kill switch: the module is immediately treated as disabled in the bot, worker and API and cannot be switched on in the dashboard – no deployment needed, settings are kept.',
  ja: 'yes',
  Jahr: 'Year',
  'Jahr (optional)': 'Year (optional)',
  jährlich: 'yearly',
  Jährlich: 'Yearly',
  'Je Generator ein Lobby-Kanal. {count} / {v}': 'One lobby channel per generator. {count} / {v}',
  'Jede Nachricht': 'Every message',
  'Jetzt senden': 'Send now',
  'Kanal entfernen': 'Remove channel',
  'Kanal geändert': 'Channel changed',
  'Kanal geschlossen': 'Channel closed',
  'Kanal schließen': 'Close channel',
  'Kanal schließen?': 'Close channel?',
  'Kanal verwalten, verschieben, stummschalten – zusätzlich zum Interface':
    'Manage, move and mute in the channel – in addition to the interface',
  'Kanal wählen': 'Choose channel',
  'Kanal- und Rollenmultiplikatoren (höchster Rollenwert zählt).':
    'Channel and role multipliers (the highest role value counts).',
  'Kanal-ID': 'Channel ID',
  'Kanäle wählen': 'Choose channels',
  Kanalname: 'Channel name',
  Kategorie: 'Category',
  'Kein gültiges JSON': 'Not valid JSON',
  'Kein Stacktrace': 'No stack trace',
  'Kein Zugriff': 'No access',
  'Kein Zugriff auf diesen Server': 'No access to this server',
  keine: 'none',
  Keine: 'None',
  'Keine Abonnements.': 'No subscriptions.',
  'Keine aktiven Kanäle': 'No active channels',
  'Keine Auffälligkeiten.': 'No anomalies.',
  'Keine Einträge': 'No entries',
  'Keine Eskalationsstufen festgelegt.': 'No escalation levels defined.',
  'Keine Eskalationsstufen.': 'No escalation levels.',
  'Keine Fälle gefunden': 'No cases found',
  'Keine Fälle.': 'No cases.',
  'Keine Feeds': 'No feeds',
  'Keine Fehler protokolliert': 'No errors logged',
  'Keine Flags angelegt.': 'No flags created.',
  'Keine geplanten Nachrichten': 'No scheduled messages',
  'Keine offenen Erinnerungen': 'No open reminders',
  'Keine passenden Kanäle': 'No matching channels',
  'Keine Rechnungen.': 'No invoices.',
  'Keine Rollen': 'No roles',
  'keine Rückmeldung': 'no response',
  'Keine Server gefunden': 'No servers found',
  'Keine Shard-Daten – läuft der Bot?': 'No shard data – is the bot running?',
  'Keine Sticky Messages': 'No sticky messages',
  'Keine Vorschläge': 'No suggestions',
  Kicken: 'Kick',
  'Kleinbuchstaben, Zahlen, - und _': 'Lowercase letters, numbers, - and _',
  'Klicke auf die Buttons, um Rollen zu erhalten oder zu entfernen.':
    'Click the buttons to get or remove roles.',
  Konfiguration: 'Configuration',
  'Konfiguration geändert': 'Configuration changed',
  'Konfiguration konnte nicht geladen werden': 'Configuration could not be loaded',
  Konto: 'Account',
  'Konto & Abrechnung': 'Account & billing',
  'Konto endgültig löschen?': 'Delete account permanently?',
  'Konto löschen': 'Delete account',
  Kopieren: 'Copy',
  'Kostenlose Spiele-Aktionen über die GamerPower-API (mit Quellenangabe).':
    'Free game promotions via the GamerPower API (with attribution).',
  'Kurve: Basis': 'Curve: base',
  'Kurve: Zuwachs': 'Curve: increment',
  'Lade alle über dich gespeicherten Daten als JSON herunter – Profil, Abonnements, Moderationsfälle, Level, Erinnerungen und mehr.':
    'Download all data stored about you as JSON – profile, subscriptions, moderation cases, levels, reminders and more.',
  'Leer = alle': 'Empty = all',
  'Leer = alle zuweisbaren Rollen.': 'Empty = all assignable roles.',
  'Leer = Kategorie der Lobby': 'Empty = category of the lobby',
  'Leer = keine Nachricht (nur Rolle)': 'Empty = no message (role only)',
  'Leer = Server-Standard; wird auf das Server-Maximum begrenzt':
    'Empty = server default; capped at the server maximum',
  'Leer = überall': 'Empty = everywhere',
  'leer, wenn kein Jahr angegeben ist': 'empty if no year was given',
  'Leere Nachricht': 'Empty message',
  Leeren: 'Clear',
  'Leetspeak, Sonderzeichen, Akzente normalisieren': 'Normalize leetspeak, special characters and accents',
  'Lege z. B. einen Spam- oder Link-Filter an.': 'For example, create a spam or link filter.',
  Leistung: 'Performance',
  'Letzte Moderationsfälle': 'Recent moderation cases',
  'Letzter Login': 'Last login',
  'Letztes Signal': 'Last signal',
  'Level-Up-Nachricht': 'Level-up message',
  'Levels & Community': 'Levels & community',
  'Limit erreicht – mit Premium sind mehr Autorollen möglich.':
    'Limit reached – Premium allows more autoroles.',
  'Limit-Overrides': 'Limit overrides',
  'Links blockieren, Whitelist oder Blacklist': 'Block links, whitelist or blacklist',
  'Live-Ereignisse': 'Live events',
  'Lobby-Sprachkanal': 'Lobby voice channel',
  LÖSCHEN: 'DELETE',
  'Löschen fehlgeschlagen': 'Deleting failed',
  'Löscht dein Konto und personenbezogene Daten (DSGVO Art. 17): Level, Erinnerungen, Stimmen, Notizen und Rollen-Snapshots werden gelöscht, Vorschläge anonymisiert und Moderationsfälle pseudonymisiert. Laufende Stripe-Abonnements müssen vorher gekündigt werden.':
    'Deletes your account and personal data (GDPR Art. 17): levels, reminders, votes, notes and role snapshots are deleted, suggestions anonymized and moderation cases pseudonymized. Running Stripe subscriptions must be cancelled first.',
  'Manager-Rollen': 'Manager roles',
  'manuell vergeben': 'granted manually',
  'Manuelles Abonnement vergeben': 'Grant manual subscription',
  'Massen-Erwähnung': 'Mass mention',
  Massenlöschung: 'Bulk delete',
  'Max. 20 Muster, je 300 Zeichen. Potenziell langsame Muster werden abgelehnt.':
    'Max. 20 patterns, 300 characters each. Potentially slow patterns are rejected.',
  'Max. Anteil kombinierender Zeichen (0–1)': 'Max. share of combining characters (0–1)',
  'Max. Auswahl': 'Max. selection',
  'Max. Emojis': 'Max. emojis',
  'Max. Erwähnungen pro Nachricht': 'Max. mentions per message',
  'Max. Großbuchstaben (%)': 'Max. capital letters (%)',
  'Max. Zeilen': 'Max. lines',
  'Maximal erlaubt': 'Maximum allowed',
  'Mein Server': 'My server',
  'Melde dich mit deinem Discord-Konto an, um deine Server zu verwalten.':
    'Log in with your Discord account to manage your servers.',
  'Meldet dich auf allen Geräten ab.': 'Logs you out on all devices.',
  'Mention-Spam': 'Mention spam',
  'Mindestabstand zwischen zwei Auslösungen': 'Minimum interval between two triggers',
  'Mindestalter (Tage)': 'Minimum age (days)',
  'Mindestalter prüfen': 'Check minimum age',
  'Mindestens ein Wort.': 'At least one word.',
  'Mindeststimmen für Entscheidung': 'Minimum votes for a decision',
  'Minute Stunde Tag Monat Wochentag': 'minute hour day month weekday',
  Minuten: 'Minutes',
  'Mit Discord anmelden': 'Log in with Discord',
  'Mit Enter hinzufügen; Groß-/Kleinschreibung egal': 'Add with Enter; case-insensitive',
  'Mit Premium sind mehr Log-Kanäle möglich.': 'Premium allows more log channels.',
  'Mit Premium sind mehrere Begrüßungen möglich.': 'Premium allows multiple welcome messages.',
  'Mitglied erhält Grund und Dauer der Strafe.':
    'The member receives the reason and duration of the punishment.',
  'Mitglied erwähnen': 'Mention member',
  'Mitglied tritt bei': 'Member joins',
  'Mitglied verlässt': 'Member leaves',
  'Mitglieder betreten einen Lobby-Sprachkanal und erhalten einen eigenen Kanal, den sie über Buttons oder /voice selbst verwalten: umbenennen, Limit, sperren, verstecken, vertrauen, blockieren, übertragen und mehr.':
    'Members join a lobby voice channel and get their own channel, which they manage themselves via buttons or /voice: rename, limit, lock, hide, trust, block, transfer and more.',
  'Mitglieder erstellen Erinnerungen mit /remind. Hier siehst du alle offenen Erinnerungen dieses Servers und kannst sie entfernen.':
    'Members create reminders with /remind. Here you can see all open reminders of this server and remove them.',
  'Mitglieder können bei /birthday set ihre Zeitzone angeben':
    'Members can specify their time zone with /birthday set',
  'Mitglieder mit „Server verwalten“ haben immer Zugriff. Zusätzlich können hier Manager-Rollen festgelegt werden.':
    'Members with “Manage Server” always have access. Additional manager roles can be set here.',
  'Mitglieder mit diesen Rollen können vom Bot nicht bestraft werden.':
    'Members with these roles cannot be punished by the bot.',
  'Mitglieder mit einer dieser Rollen können dieses Dashboard bedienen (Prüfung bei jeder Anfrage, 60 s Cache).':
    'Members with one of these roles can use this dashboard (checked on every request, 60 s cache).',
  'Mitglieder reichen Vorschläge mit /suggest ein und stimmen per Button ab. Entscheidungen hier oder mit /suggestion.':
    'Members submit suggestions with /suggest and vote with buttons. Decide here or with /suggestion.',
  'Mitglieder sammeln XP für Nachrichten (mit Cooldown) und erhalten Level-Belohnungen.':
    'Members earn XP for messages (with cooldown) and receive level rewards.',
  'Mitglieder tragen ihren Geburtstag mit /birthday set ein.':
    'Members set their birthday with /birthday set.',
  'Mitglieder tragen ihren Geburtstag mit /birthday set ein. Am Geburtstag gratuliert der Bot im gewählten Kanal und vergibt optional für 24 Stunden eine Geburtstagsrolle.':
    'Members set their birthday with /birthday set. On their birthday the bot congratulates them in the selected channel and optionally assigns a birthday role for 24 hours.',
  'Kostenloser Discord-Bot auf Deutsch und Englisch: Moderation, Automod, Reaction Roles, Levels, Logging und Sprachkanäle, einfach per Dashboard einstellbar.':
    'Free Discord bot in English and German: moderation, automod, reaction roles, levels, logging and voice channels, all easy to set up in a web dashboard.',
  'Welche Daten der Discord-Bot Yukora und sein Dashboard verarbeiten, wie lange sie gespeichert werden und welche Rechte du hast.':
    'Which data the Discord bot Yukora and its dashboard process, how long it is stored and which rights you have.',
  'Die Bedingungen für den Discord-Bot Yukora: Leistungen, Preise, Laufzeit, Kündigung und Widerruf.':
    'The terms for the Discord bot Yukora: services, prices, duration, cancellation and withdrawal.',
  Moderationsaktion: 'Moderation action',
  'Moderationsbefehle ohne Grund werden abgelehnt.': 'Moderation commands without a reason are rejected.',
  Moderationsfälle: 'Moderation cases',
  'Moderationsfälle gesamt': 'Total moderation cases',
  'Moderationsfälle, Statistiken und Audit-Logs, die älter sind, werden täglich automatisch gelöscht.':
    'Moderation cases, statistics and audit logs older than this are deleted automatically every day.',
  Moderationsprofil: 'Moderation profile',
  'Modlog-Kanal': 'Modlog channel',
  'Modlog, Benachrichtigungen, geschützte Rollen und automatische Eskalation von Warnungen.':
    'Modlog, notifications, protected roles and automatic escalation of warnings.',
  'Modul {module} von {by}': 'Module {module} by {by}',
  'Modul aktiv': 'Module active',
  'Modul aktivieren': 'Enable module',
  'Modul aktiviert': 'Module enabled',
  'Modul deaktiviert': 'Module disabled',
  'Modul für Notschalter': 'Module for kill switch',
  Module: 'Modules',
  Modus: 'Mode',
  monatlich: 'monthly',
  Monatlich: 'Monthly',
  'Monatlich am 1.': 'Monthly on the 1st',
  'Montags 10:00': 'Mondays 10:00',
  'Multiplikatoren sind ein Premium-Feature. Gespeicherte Werte werden ohne Premium vom Bot ignoriert.':
    'Multipliers are a Premium feature. Without Premium the bot ignores saved values.',
  Muster: 'Pattern',
  'Nach Benutzer-ID filtern': 'Filter by user ID',
  'Nach oben': 'Move up',
  'Nach unten': 'Move down',
  'Nachricht (optional)': 'Message (optional)',
  'Nachricht gesendet': 'Message sent',
  'Nachricht in Discord veröffentlicht': 'Message published in Discord',
  'Nachricht in Kanal': 'Message in channel',
  'Nachricht löschen': 'Delete message',
  'Nachrichten (Zeitraum)': 'Messages (period)',
  'Nachrichten mit Embeds gestalten, als Vorlage speichern (auch für /embed im Discord) und direkt in einen Kanal senden. JSON-Import und -Export im Tab „JSON“.':
    'Design messages with embeds, save them as templates (also for /embed in Discord) and send them directly to a channel. JSON import and export in the “JSON” tab.',
  'Nachrichten mit genügend Reaktionen werden in einem eigenen Kanal hervorgehoben.':
    'Messages with enough reactions are highlighted in a separate channel.',
  'Nachrichten-Ereignisse von Bots nicht protokollieren.': 'Do not log message events from bots.',
  'Name (intern)': 'Name (internal)',
  'Name oder ID': 'Name or ID',
  'Name, Limit, Privatsphäre, Region, Vertraute und Blockierte werden pro Mitglied gespeichert und beim nächsten Kanal übernommen':
    'Name, limit, privacy, region, trusted and blocked members are saved per member and applied to the next channel',
  'Navigation öffnen': 'Open navigation',
  nein: 'no',
  Neu: 'New',
  'Neue Discord-Accounts beim Beitritt filtern.': 'Filter new Discord accounts on join.',
  'Neue Einträge eines beliebigen RSS- oder Atom-Feeds.': 'New entries from any RSS or Atom feed.',
  'Neue Ereignisse erscheinen hier automatisch.': 'New events appear here automatically.',
  'Neue Videos über den offiziellen RSS-Feed des Kanals.': "New videos via the channel's official RSS feed.",
  'Neue Vorlage': 'New template',
  'Neuer Befehl': 'New command',
  'Neuer Moderationsfall': 'New moderation case',
  'Neuer Trigger': 'New trigger',
  'Neues Flag': 'New flag',
  'Yukora – Discord-Bot für Moderation & Community': 'Yukora – Discord bot for moderation & community',
  'nicht veröffentlicht': 'not published',
  'Nickname, Profilbild, Banner und Bio des Bots nur für diesen Server anpassen (Discord-Funktion für Server-Profile).':
    "Customize the bot's nickname, avatar, banner and bio for this server only (Discord feature for server profiles).",
  'Noch kein Generator eingerichtet. Lege einen Sprachkanal als Lobby an (z. B. „➕ Kanal erstellen“) und wähle ihn hier aus.':
    'No generator set up yet. Create a voice channel as a lobby (e.g. “➕ Create channel”) and select it here.',
  'Noch kein Log-Kanal eingerichtet.': 'No log channel set up yet.',
  'Noch keine Daten erfasst. Statistiken erscheinen, sobald der Bot Aktivität registriert.':
    'No data recorded yet. Statistics appear as soon as the bot registers activity.',
  'Noch keine eigenen Befehle': 'No custom commands yet',
  'Noch keine Einträge': 'No entries yet',
  'Noch keine Ereignisse': 'No events yet',
  'Noch keine Fälle.': 'No cases yet.',
  'Noch keine Geburtstage': 'No birthdays yet',
  'Noch keine Reaction Roles': 'No reaction roles yet',
  'Noch keine Regeln': 'No rules yet',
  'Noch keine Trigger': 'No triggers yet',
  'Noch keine Vorlagen.': 'No templates yet.',
  'Noch keine XP vergeben': 'No XP awarded yet',
  'noch nie': 'never',
  'Normal – Rolle hinzufügen/entfernen': 'Normal – add/remove role',
  'Notiz (z. B. Partnerprogramm)': 'Note (e.g. partner program)',
  'Notiz fehlgeschlagen': 'Note failed',
  'Notiz hinzufügen (nur für Moderatoren sichtbar)': 'Add a note (only visible to moderators)',
  'Notiz löschen': 'Delete note',
  Notschalter: 'Kill switch',
  'Notschalter anlegen': 'Create kill switch',
  'Notschalter: {name}': 'Kill switch: {name}',
  'NSFW-Kanäle zulassen': 'Allow NSFW channels',
  'Nur Alarm': 'Alert only',
  'Nur Automod': 'Automod only',
  'Nur diese Rollen': 'Only these roles',
  'Nur diese Rollen dürfen einen Geburtstag eintragen (leer = alle)':
    'Only these roles may set a birthday (empty = all)',
  'Nur Discord-IDs (17–20 Ziffern), eine pro Zeile.': 'Discord IDs only (17–20 digits), one per line.',
  'Nur erlaubte Domains (Whitelist)': 'Only allowed domains (whitelist)',
  'Nur für Mitglieder im Sprachkanal sichtbar': 'Only visible to members in the voice channel',
  'Nur für Rollen': 'Only for roles',
  'Nur in diesen Kanälen': 'Only in these channels',
  'Nur in Kanälen': 'Only in channels',
  'Nur manuell': 'Manual only',
  'Nur PNG, JPEG, GIF oder WebP': 'PNG, JPEG, GIF or WebP only',
  Nutzungsbedingungen: 'Terms of service',
  'Offen – alle können sehen und beitreten': 'Open – everyone can see and join',
  'Offene Erinnerungen': 'Open reminders',
  Öffnen: 'Open',
  'Ohne eigenes Embed nutzt der Bot ein Standard-Embed.':
    'Without a custom embed the bot uses a default embed.',
  'Ohne Kategorie': 'No category',
  'Online-Zahlung nicht aktiviert': 'Online payment not enabled',
  'Option entfernen': 'Remove option',
  'Optional: ein fester Kanal mit den Steuerungs-Buttons. Die Buttons wirken immer auf den Kanal, in dem sich das Mitglied gerade befindet.':
    'Optional: a fixed channel with the control buttons. The buttons always act on the channel the member is currently in.',
  'Optionen ({count}/{v})': 'Options ({count}/{v})',
  'Override entfernt': 'Override removed',
  'Override gespeichert': 'Override saved',
  Pakete: 'Plans',
  'per DM': 'via DM',
  'Per DM': 'Via DM',
  'perfekt organisiert': 'perfectly organized',
  'Persönliche Zeitzone': 'Personal time zone',
  Pflichten: 'Obligations',
  'Pingt das Geburtstagskind in der Nachricht': 'Pings the birthday person in the message',
  Plattform: 'Platform',
  'Portal nicht verfügbar': 'Portal not available',
  'Präfix für Tags & Custom Commands': 'Prefix for tags & custom commands',
  Preise: 'Pricing',
  'Preise: Premium': 'Pricing: Premium',
  'Premium & Abrechnung': 'Premium & billing',
  'Premium ansehen': 'View Premium',
  'Premium einem Server zuweisen': 'Assign Premium to a server',
  'Premium erforderlich': 'Premium required',
  'Premium gesetzt': 'Premium set',
  'Premium manuell setzen': 'Set Premium manually',
  'Premium wird pro Server über ein Abonnement in deinem Konto zugewiesen. Alle Limits werden serverseitig durchgesetzt.':
    'Premium is assigned per server via a subscription in your account. All limits are enforced server-side.',
  'Premium zugewiesen': 'Premium assigned',
  Priorität: 'Priority',
  Profil: 'Profile',
  Profilbild: 'Avatar',
  Prüferrollen: 'Reviewer roles',
  Quelle: 'Source',
  'Raid-Schutz aktiv': 'Raid protection active',
  Rangliste: 'Leaderboard',
  'Reaction Roles löschen?': 'Delete reaction roles?',
  Reagieren: 'React',
  Reaktionen: 'Reactions',
  Rechnungen: 'Invoices',
  Regel: 'Rule',
  'Regel aktiv': 'Rule active',
  'Regel löschen?': 'Delete rule?',
  'Regel-Limit erreicht. Mit Premium sind mehr Regeln möglich.':
    'Rule limit reached. Premium allows more rules.',
  Regeln: 'Rules',
  'Regeln werden in der angezeigten Reihenfolge geprüft; die erste zutreffende Regel löst ihre Aktionen aus.':
    'Rules are checked in the order shown; the first matching rule triggers its actions.',
  'Regeltyp wählen': 'Choose rule type',
  'Region & Darstellung': 'Region & appearance',
  'Reverse – Reaktion entfernt die Rolle': 'Reverse – reaction removes the role',
  Rolle: 'Role',
  'Rolle entfernen': 'Remove role',
  'Rolle erwähnen': 'Mention role',
  'Rolle geändert': 'Role changed',
  'Rolle hinzufügen': 'Add role',
  'Rolle wählen': 'Choose role',
  'Rollen auswählen…': 'Choose roles…',
  'Rollen automatisch beim Beitritt vergeben – sofort oder verzögert – und Rollen beim erneuten Beitritt wiederherstellen.':
    'Assign roles automatically on join – immediately or delayed – and restore roles when members rejoin.',
  'Rollen beim Beitritt': 'Roles on join',
  'Rollen für Bots': 'Roles for bots',
  'Rollen per Reaktion, Button oder Auswahlmenü – mit Modi wie Unique, Verify und Binding.':
    'Roles via reaction, button or select menu – with modes such as Unique, Verify and Binding.',
  'Rollen per Reaktion, Button oder Auswahlmenü vergeben. Änderungen werden nach dem Speichern automatisch mit Discord synchronisiert.':
    'Assign roles via reaction, button or select menu. Changes are synchronized with Discord automatically after saving.',
  'Rollen wählen': 'Choose roles',
  'Rollen: {count} · Kanäle: {count2}': 'Roles: {count} · Channels: {count2}',
  Rollenänderung: 'Role change',
  Rollenauswahl: 'Role selection',
  Rollenbelohnungen: 'Role rewards',
  Rot: 'Red',
  'Schließen fehlgeschlagen': 'Closing failed',
  'Schont Rate Limits in aktiven Kanälen.': 'Spares rate limits in active channels.',
  Schwelle: 'Threshold',
  'Seite nicht gefunden': 'Page not found',
  Sekunden: 'Seconds',
  'Senden fehlgeschlagen': 'Sending failed',
  'Server (gesamt)': 'Servers (total)',
  'Server für {v}': 'Servers for {v}',
  'Server geändert': 'Server changed',
  'Server konnten nicht geladen werden': 'Servers could not be loaded',
  'Server mit Bot': 'Servers with the bot',
  'Server suchen': 'Search servers',
  'Server wählen…': 'Choose server…',
  'Server zuweisen': 'Assign server',
  'Server-Ereignisse in einen oder mehrere Kanäle protokollieren. Jeder Kanal kann eigene Ereignisse erhalten.':
    'Log server events to one or more channels. Each channel can receive its own events.',
  'Server-IDs': 'Server IDs',
  'Server-Profil des Bots': "Bot's server profile",
  'Server-Slots: {usedSlots} / {guildSlots}': 'Server slots: {usedSlots} / {guildSlots}',
  'Server, auf denen du „Server verwalten“ besitzt.': 'Servers on which you have “Manage Server”.',
  Servernavigation: 'Server navigation',
  Setzen: 'Set',
  'Sicherheit & Datenschutz': 'Security & privacy',
  'Sitzung wird geprüft…': 'Checking session…',
  Sitzungen: 'Sessions',
  'Slash Commands funktionieren unabhängig davon.': 'Slash commands work independently of this.',
  'Slash Commands pro Server aktivieren/deaktivieren und auf Rollen oder Kanäle beschränken. Discord-eigene Standardrechte (z. B. „Mitglieder bannen“ für /ban) gelten zusätzlich; Administratoren sind von diesen Einschränkungen ausgenommen.':
    "Enable/disable slash commands per server and restrict them to roles or channels. Discord's own default permissions (e.g. “Ban Members” for /ban) apply in addition; administrators are exempt from these restrictions.",
  'Slur-Liste (Automod)': 'Slur list (automod)',
  'So sieht ein Eintrag im Log-Kanal aus.': 'This is what an entry in the log channel looks like.',
  'Sortieren fehlgeschlagen': 'Sorting failed',
  'Spam, Links, Einladungen, Wortfilter, Caps, Zalgo, Raid-Schutz und eigene Regex-Regeln.':
    'Spam, links, invites, word filter, caps, zalgo, raid protection and custom regex rules.',
  Speicherdauer: 'Retention period',
  'Speichere zuerst, dann kannst du das Interface senden.': 'Save first, then you can send the interface.',
  Speichern: 'Save',
  'Speichern & Senden': 'Save & send',
  'Speichern fehlgeschlagen': 'Saving failed',
  'Speichert Rollen beim Verlassen und stellt sie beim erneuten Beitritt wieder her.':
    'Saves roles on leave and restores them on rejoin.',
  'Sprache wechseln: {language}': 'Change language: {language}',
  'Standard für neue geplante Nachrichten.': 'Default for new scheduled messages.',
  'Standard-Embedfarbe': 'Default embed color',
  'Standard-Privatsphäre': 'Default privacy',
  'Starboard-Kanal': 'Starboard channel',
  'Statistik aktualisiert': 'Statistics updated',
  'Statistiken der letzten {v} Tage mit Aktivität. Daten werden vom Bot laufend erfasst.':
    'Statistics for the last {v} days with activity. Data is collected continuously by the bot.',
  'Status filtern': 'Filter status',
  'Steuerungs-Interface im Kanal-Chat': 'Control interface in the channel chat',
  'Sticky Message löschen?': 'Delete sticky message?',
  'Sticky Roles aktiv': 'Sticky roles active',
  Stil: 'Style',
  'Strafe aufgehoben': 'Punishment revoked',
  'Strafe aufheben': 'Revoke punishment',
  Stufe: 'Level',
  'Stufe entfernen': 'Remove level',
  Stunden: 'Hours',
  Stündlich: 'Hourly',
  'Subdomains sind eingeschlossen.': 'Subdomains are included.',
  Suchen: 'Search',
  'Suchen…': 'Search…',
  Synchronisieren: 'Synchronize',
  Tage: 'Days',
  Tagen: 'days',
  'Täglich 9:00': 'Daily 9:00',
  'TagScript-Vorlage': 'TagScript template',
  'TagScript, z. B. {user(name)}. Mitglieder können ihn später ändern.':
    'TagScript, e.g. {user(name)}. Members can change it later.',
  Tempbann: 'Tempban',
  'Temporär bannen': 'Temporarily ban',
  'Temporäre Rolle': 'Temporary role',
  Testen: 'Test',
  'Thumbnail-URL': 'Thumbnail URL',
  Titel: 'Title',
  'Titel-Link': 'Title link',
  'Top-Einträge': 'Top entries',
  'Trigger & Zeitpläne': 'Triggers & schedules',
  'Trigger löschen?': 'Delete trigger?',
  'Twitch-Login': 'Twitch login',
  'Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele-Aktionen.':
    'Twitch streams, YouTube videos, RSS feeds and free game promotions.',
  Typ: 'Type',
  'Über 30 Server-Ereignisse, verteilt auf mehrere Log-Kanäle mit eigener Auswahl.':
    'Over 30 server events, spread across several log channels, each with its own selection.',
  'über Bot-Rolle': 'above bot role',
  'Überall abmelden': 'Log out everywhere',
  'Übermäßig kombinierte Zeichen': 'Excessive combining characters',
  'Übermäßige Großschreibung': 'Excessive capitalization',
  Übersicht: 'Overview',
  'Übersicht konnte nicht geladen werden': 'Overview could not be loaded',
  Uhrzeit: 'Time',
  'Umgehungen erkennen': 'Detect evasion',
  'Unbekannt ({v})': 'Unknown ({v})',
  'Unbekannt ({value})': 'Unknown ({value})',
  'Ungespeicherte Änderungen': 'Unsaved changes',
  'Ungültige ID': 'Invalid ID',
  'Ungültige Vorlage': 'Invalid template',
  'Unique – nur eine Rolle dieser Nachricht': 'Unique – only one role of this message',
  'Unter Schwelle wieder entfernen': 'Remove again below the threshold',
  'Unterhaltungsbefehle. Einzelne Befehle können deaktiviert werden; das gesamte Modul über den Schalter oben.':
    'Fun commands. Individual commands can be disabled; the whole module via the switch above.',
  'Upgrade diesen Server, um die Funktion freizuschalten.': 'Upgrade this server to unlock the feature.',
  'Variablen:': 'Variables:',
  'Variablen: {title}, {url}, {author}': 'Variables: {title}, {url}, {author}',
  'Variablen: {user(mention)}, {user(name)}, {server(name)}, {membercount}. Vollständige TagScript-Syntax unter Custom Commands.':
    'Variables: {user(mention)}, {user(name)}, {server(name)}, {membercount}. Full TagScript syntax under Custom Commands.',
  Vergeben: 'Grant',
  Verhalten: 'Behavior',
  'Verify – nur hinzufügen, nie entfernen': 'Verify – only add, never remove',
  'Verlässt der Besitzer den Kanal, wird das nächste Mitglied Besitzer. Sonst kann ein Mitglied ihn mit „Übernehmen“ beanspruchen.':
    'If the owner leaves the channel, the next member becomes owner. Otherwise a member can take it over with “Claim”.',
  Verlauf: 'History',
  Veröffentlichen: 'Publish',
  'Veröffentlichen fehlgeschlagen': 'Publishing failed',
  veröffentlicht: 'published',
  'Versteckt – nur Besitzer und Vertraute sehen den Kanal':
    'Hidden – only the owner and trusted members see the channel',
  Verstöße: 'Infractions',
  Verwalten: 'Manage',
  'Verwalter-Rollen': 'Manager roles',
  Verwarnen: 'Warn',
  Verwerfen: 'Discard',
  Verzögerung: 'Delay',
  'Voice beigetreten': 'Joined voice',
  'Voice gewechselt': 'Switched voice',
  'Voice verlassen': 'Left voice',
  'Voice-Status (Mute/Deaf)': 'Voice state (mute/deaf)',
  'Von Rangliste ausschließen': 'Exclude from leaderboard',
  'Vorlage aktualisieren': 'Update template',
  'Vorlage löschen': 'Delete template',
  'Vorlage löschen?': 'Delete template?',
  Vorlagen: 'Templates',
  Vorlagenname: 'Template name',
  Vorschau: 'Preview',
  'Vorschau mit Komponenten': 'Preview with components',
  'Vorschlag #{number}: {v}': 'Suggestion #{number}: {v}',
  'Vorschlag aktualisiert': 'Suggestion updated',
  Vorschläge: 'Suggestions',
  Vorschlagskanal: 'Suggestion channel',
  'Vorübergehend deaktiviert': 'Temporarily disabled',
  'Wähle deine Rollen': 'Choose your roles',
  Warnung: 'Warning',
  'Warnung entfernt': 'Warning removed',
  'Warnungen verfallen nach (Tagen)': 'Warnings expire after (days)',
  'Warnungs-Eskalation': 'Warning escalation',
  'Warteräume erlauben': 'Allow waiting rooms',
  Wartungshinweis: 'Maintenance notice',
  Wartungsmodus: 'Maintenance mode',
  'Wartungsmodus aktiv': 'Maintenance mode active',
  Weiter: 'Next',
  'Weitere Trigger danach überspringen': 'Skip further triggers afterwards',
  'Wer ihn betritt, bekommt einen eigenen Kanal': 'Whoever joins it gets their own channel',
  'Werden Bots beim Beitritt zugewiesen.': 'Assigned to bots on join.',
  widerrufen: 'revoked',
  'Wiederkehrend (Cron)': 'Recurring (cron)',
  'Willkommen {user(mention)} auf {server(name)}!': 'Welcome {user(mention)} to {server(name)}!',
  'Willkommen {user(mention)} auf **{server(name)}**! Du bist Mitglied Nr. {membercount}.':
    'Welcome {user(mention)} to **{server(name)}**! You are member no. {membercount}.',
  'Willkommen auf {server(name)}!': 'Welcome to {server(name)}!',
  'Willkommen zurück': 'Welcome back',
  'Wir fragen nur die Berechtigungen „identify“ und „guilds“ an. Keine Nachrichten, keine E-Mail-Adresse.':
    'We only request the “identify” and “guilds” permissions. No messages, no email address.',
  'Wird alle 30 Sekunden aktualisiert': 'Refreshed every 30 seconds',
  'Wird allen angemeldeten Benutzern oben im Dashboard angezeigt. Leer = keine.':
    'Shown to all logged-in users at the top of the dashboard. Empty = none.',
  'Wird bei „Verwarnen“ bzw. „Nachricht löschen“ kurz angezeigt. {user(mention)}, {rule}':
    'Shown briefly for “Warn” or “Delete message”. {user(mention)}, {rule}',
  'Wird für 24 Stunden vergeben': 'Assigned for 24 hours',
  Wochen: 'Weeks',
  Wörter: 'Words',
  Wortfilter: 'Word filter',
  'XP bearbeiten': 'Edit XP',
  'XP für Level 1': 'XP for level 1',
  'XP-Vergabe': 'XP gain',
  'z. B. 64': 'e.g. 64',
  'z. B. abc123': 'e.g. abc123',
  'Zahlung erfolgreich': 'Payment successful',
  'Zahlungen verwalten': 'Manage payments',
  'Zalgo-Text': 'Zalgo text',
  'Zeilen-Flood': 'Line flood',
  Zeit: 'Time',
  'Zeitfenster (Sekunden)': 'Time window (seconds)',
  'Zeitplan löschen?': 'Delete schedule?',
  Zeitpläne: 'Schedules',
  Zeitpunkt: 'Point in time',
  'Zeitstempel anzeigen': 'Show timestamp',
  Zeitzone: 'Time zone',
  'Zentral gepflegte Liste diskriminierender Begriffe': 'Centrally maintained list of discriminatory terms',
  'Zentrales Interface': 'Central interface',
  Ziel: 'Target',
  'Zu viele Anhänge in kurzer Zeit': 'Too many attachments in a short time',
  'Zu viele Emojis': 'Too many emojis',
  'Zu viele Erwähnungen in einer Nachricht': 'Too many mentions in one message',
  'Zu viele Nachrichten in kurzer Zeit': 'Too many messages in a short time',
  'Zu viele Zeilenumbrüche': 'Too many line breaks',
  Zugriff: 'Access',
  'Zuletzt angewendet: {v}': 'Last applied: {v}',
  'Zur Serverauswahl': 'To server selection',
  'Zur Startseite': 'To the home page',
  'Zur Übersicht': 'To the overview',
  Zurück: 'Back',
  Zurücksetzen: 'Reset',
  'Zusätzlich ein Embed senden': 'Also send an embed',
  'Zusätzliche Strafe bei wiederholten Automod-Verstößen.':
    'Additional punishment for repeated automod infractions.',
  'zusätzliche XP je Level': 'additional XP per level',
  'Zusätzlichen Textkanal erstellen': 'Create an additional text channel',
  Zuweisen: 'Assign',
  'Zuweisung entfernt': 'Assignment removed',
  'Zuweisung fehlgeschlagen': 'Assignment failed',
  'Yukora vereint Moderation, Rollen, Levels, Sprachkanäle, Spiele und Automatisierung in einem Bot – auf Deutsch und Englisch, vollständig konfigurierbar über ein modernes Dashboard.':
    'Yukora combines moderation, roles, levels, voice channels, games and automation in one bot – in English and German, fully configurable from a modern dashboard.',
  '30 Automod-Regeln, davon 15 mit Regex': '30 automod rules, 15 of them with regex',
  '25 Feeds': '25 feeds',
  '100 Feeds': '100 feeds',
  Neuigkeiten: 'What’s new',
  'Yukora wächst weiter. Das ist zuletzt dazugekommen:':
    'Yukora keeps growing. Here is what was added recently:',
  'Sicherheit & Ordnung': 'Safety & order',
  'Community & Spaß': 'Community & fun',
  'Automatisierung & Einrichtung': 'Automation & setup',
  'Löscht alte Nachrichten pro Kanal von selbst – nach 1 Minute bis 13 Tagen. Angepinntes bleibt auf Wunsch stehen.':
    'Deletes old messages per channel on its own – after 1 minute to 13 days. Pinned messages can be kept.',
  'Sprachkanäle nur mit Kamera: Wer sie zu lange auslässt, wird erinnert und dann getrennt.':
    'Camera-only voice channels: anyone who leaves it off too long gets a reminder and is then disconnected.',
  'XP, Rollenbelohnungen, Suggestions, Starboard und Sticky Messages.':
    'XP, role rewards, suggestions, starboard and sticky messages.',
  'Eigene Sprachkanäle auf Knopfdruck: umbenennen, sperren, einladen und ein Warteraum mit Beitrittsanfragen.':
    'Personal voice channels at the press of a button: rename, lock, invite, plus a waiting room with join requests.',
  'Gratulation zur Wunschzeit in der eigenen Zeitzone, dazu eine Geburtstagsrolle für 24 Stunden.':
    'Birthday wishes at your chosen time in each member’s time zone, plus a birthday role for 24 hours.',
  'Spiele & Spaß': 'Games & fun',
  'Tic-Tac-Toe, Slots, Schere-Stein-Papier, Umarmungen, Witze und viele weitere Befehle.':
    'Tic-tac-toe, slots, rock-paper-scissors, hugs, jokes and many more commands.',
  Umzugsassistent: 'Migration assistant',
  'Hilft beim Wechsel von einem anderen Bot: Reaction Roles, Tags, Level und Logging übernehmen.':
    'Helps you switch from another bot: bring over reaction roles, tags, levels and logging.',
  'Aus Nexora wird Yukora': 'Nexora is now Yukora',
  'Neuer Name, neues Logo, derselbe Bot. Alle Einstellungen und Daten bleiben erhalten.':
    'New name, new logo, same bot. All settings and data are kept.',
  'Wechsle von deinem bisherigen Bot, ohne ganz von vorn anzufangen.':
    'Switch from your current bot without starting from scratch.',
  'Vorhandene Reaction-Role-Nachrichten weiterverwenden': 'Keep using existing reaction role messages',
  'Tags und Begrüßungstexte übersetzen lassen': 'Have tags and welcome texts converted',
  'Level samt passender Levelkurve übernehmen': 'Bring over levels with a matching level curve',
  'AutoPurge, CamOnly und mehr Spaß': 'AutoPurge, cam-only and more fun',
  'Drei Neuerungen für aufgeräumte Kanäle und lebendige Runden.':
    'Three additions for tidy channels and lively hangouts.',
  'AutoPurge löscht alte Nachrichten automatisch (Premium)':
    'AutoPurge deletes old messages automatically (Premium)',
  'CamOnly-Kanäle für Runden mit eingeschalteter Kamera': 'Cam-only channels for hangouts with cameras on',
  '17 neue Befehle, von /tictactoe bis /hug': '17 new commands, from /tictactoe to /hug',
  'Deutsch und Englisch': 'English and German',
  'Dashboard, Bot und Slash-Befehle sprechen beide Sprachen. Die Bot-Sprache wählst du pro Server.':
    'The dashboard, bot and slash commands speak both languages. You choose the bot language per server.',
  'Temp Voice und Geburtstage': 'Temp Voice and birthdays',
  'Sprachkanäle, die Mitglieder selbst steuern, und automatische Glückwünsche zum Geburtstag.':
    'Voice channels that members control themselves, and automatic birthday wishes.',
  'Stand: {date}': 'Last updated: {date}',
  'Angaben gemäß § 5 DDG': 'Information pursuant to Section 5 DDG (German Digital Services Act)',
  Kontakt: 'Contact',
  'E-Mail:': 'Email:',
  'Kontaktadresse fehlt noch.': 'Contact address not provided yet.',
  'Telefon: {phone}': 'Phone: {phone}',
  'Umsatzsteuer-ID': 'VAT ID',
  Verbraucherstreitbeilegung: 'Consumer dispute resolution',
  'Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.':
    'We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.',
  'Hinweis zu Discord': 'Note on Discord',
  'Yukora ist ein unabhängiges Angebot und steht in keiner Verbindung zu Discord Inc. „Discord“ ist eine Marke von Discord Inc.':
    'Yukora is an independent service and is not affiliated with Discord Inc. “Discord” is a trademark of Discord Inc.',
  Impressum: 'Legal notice',
  '1. Verantwortlicher': '1. Controller',
  '2. Welche Daten wir verarbeiten': '2. Which data we process',
  'Welche Daten in einem Discord-Server anfallen, hängt davon ab, welche Module die Server-Administration eingeschaltet hat.':
    'Which data is collected in a Discord server depends on which modules its administrators have enabled.',
  'Anmeldung am Dashboard: Discord-ID, Benutzername, Anzeigename, Avatar, deine Serverliste und verschlüsselt gespeicherte Zugriffstokens (Scopes „identify“ und „guilds“). Deine E-Mail-Adresse und deine Nachrichten rufen wir dabei nicht ab.':
    'Dashboard login: Discord ID, username, display name, avatar, your server list and access tokens stored in encrypted form (scopes “identify” and “guilds”). We do not retrieve your email address or messages in the process.',
  'Sicherheit: IP-Adresse und Zeitpunkt jeder Anmeldung sowie Server-Protokolle mit IP-Adresse, aufgerufener Adresse und Browserkennung.':
    'Security: IP address and time of each login, plus server logs with IP address, requested address and browser identifier.',
  'Server-Einstellungen: Konfigurationen, Vorlagen, eigene Befehle und ein Audit-Log, das festhält, wer was geändert hat.':
    'Server settings: configurations, templates, custom commands and an audit log recording who changed what.',
  'Moderation: Fälle und Notizen mit Discord-ID, Name, Grund, Dauer und verantwortlicher Person.':
    'Moderation: cases and notes with Discord ID, name, reason, duration and responsible person.',
  'Community: Level und XP, Vorschläge und Stimmen, Erinnerungen, gemerkte Rollen, Starboard-Einträge und Einstellungen für eigene Sprachkanäle.':
    'Community: levels and XP, suggestions and votes, reminders, remembered roles, starboard entries and settings for personal voice channels.',
  'Geburtstage: Tag und Monat, freiwillig auch Jahr und Zeitzone, wenn du oder die Server-Administration sie einträgt.':
    'Birthdays: day and month, optionally year and time zone, if you or the server administrators enter them.',
  'Nachrichten: Automod, Trigger und eigene Befehle prüfen Inhalte im Moment des Eingangs. Dauerhaft speichern wir sie nicht. Hat ein Server Protokolle oder das Starboard eingeschaltet, veröffentlicht der Bot Inhalte in den dafür gewählten Discord-Kanälen.':
    'Messages: automod, triggers and custom commands check content at the moment it arrives. We do not store it permanently. If a server has enabled logging or the starboard, the bot posts content in the Discord channels chosen for it.',
  'Statistiken: Summen pro Server und Tag, pro Stunde und pro Kanal, etwa Nachrichten, Beitritte und Minuten in Sprachkanälen, ohne Inhalte und ohne Bezug zu einzelnen Personen.':
    'Statistics: totals per server and day, per hour and per channel, such as messages, joins and minutes in voice channels, without content and without reference to individuals.',
  '3. Zwecke und Rechtsgrundlagen': '3. Purposes and legal bases',
  'Bereitstellung von Bot, Dashboard und Premium: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO).':
    'Providing the bot, dashboard and Premium: performance of a contract (Art. 6(1)(b) GDPR).',
  'Sicherheit, Missbrauchsschutz, Fehlersuche und Moderation von Servern: berechtigtes Interesse an einem sicheren und funktionierenden Dienst (Art. 6 Abs. 1 lit. f DSGVO).':
    'Security, abuse prevention, troubleshooting and server moderation: legitimate interest in a secure and working service (Art. 6(1)(f) GDPR).',
  'Freiwillige Angaben wie dein Geburtstag: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du jederzeit durch Löschen des Eintrags widerrufen kannst.':
    'Voluntary information such as your birthday: your consent (Art. 6(1)(a) GDPR), which you can withdraw at any time by deleting the entry.',
  'Abrechnung und Aufbewahrung von Belegen: gesetzliche Pflichten (Art. 6 Abs. 1 lit. c DSGVO).':
    'Billing and retention of records: legal obligations (Art. 6(1)(c) GDPR).',
  '4. Empfänger': '4. Recipients',
  'Wir verkaufen keine Daten. Für den Betrieb sind diese Dienste beteiligt:':
    'We do not sell data. These services are involved in operation:',
  'Discord: Der Bot arbeitet über Discord, und Avatare sowie Server-Symbole lädt dein Browser direkt von Discord. Dabei erfährt Discord deine IP-Adresse.':
    'Discord: the bot works through Discord, and your browser loads avatars and server icons directly from Discord. Discord learns your IP address in the process.',
  'Stripe: Bezahlvorgang, Rechnungen und Kundenportal, nur wenn du Premium kaufst.':
    'Stripe: checkout, invoices and customer portal, only if you buy Premium.',
  'Cloudflare: Schutz vor Angriffen und Auslieferung der Website. Alle Aufrufe des Dashboards laufen darüber.':
    'Cloudflare: protection against attacks and delivery of the website. All requests to the dashboard pass through it.',
  'Hosting: der Anbieter, auf dessen Servern Yukora betrieben wird.':
    'Hosting: the provider on whose servers Yukora is operated.',
  'Was der Bot in Discord-Kanälen veröffentlicht, sehen die Mitglieder mit Zugriff auf diese Kanäle. Einstellungen, Fälle und Protokolle eines Servers sehen die Personen, die ihn im Dashboard verwalten dürfen.':
    'What the bot posts in Discord channels is visible to members with access to those channels. Settings, cases and logs of a server are visible to the people allowed to manage it in the dashboard.',
  '5. Speicherdauer': '5. Retention',
  'Sitzungen: 7 Tage nach der letzten Nutzung oder bis zur Abmeldung.':
    'Sessions: 7 days after last use or until you log out.',
  'Anmeldeeinträge mit IP-Adresse: 30 Tage.': 'Login entries with IP address: 30 days.',
  'Fehlerprotokolle und erledigte Erinnerungen: 30 Tage. Server-Protokolle werden laufend überschrieben, sobald sie eine feste Größe erreichen.':
    'Error logs and completed reminders: 30 days. Server logs are continuously overwritten once they reach a fixed size.',
  'Daten eines Servers: solange der Bot dort ist. Die Server-Administration kann für Moderationsdaten, Statistiken und Audit-Log eine kürzere Frist festlegen. Wird der Bot entfernt, löschen wir die Daten nach 30 Tagen.':
    'Data of a server: as long as the bot is there. Server administrators can set a shorter period for moderation data, statistics and the audit log. If the bot is removed, we delete the data after 30 days.',
  'Konto: bis du es löschst.': 'Account: until you delete it.',
  'Rechnungen und Zahlungsbelege: solange es das Steuer- und Handelsrecht verlangt, auch nach dem Löschen des Kontos bei Stripe.':
    'Invoices and payment records: as long as tax and commercial law requires, at Stripe also after the account has been deleted.',
  '6. Deine Rechte': '6. Your rights',
  'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit (Art. 15 bis 20 DSGVO). Einwilligungen kannst du jederzeit für die Zukunft widerrufen.':
    'You have the right to access, rectification, erasure, restriction of processing and data portability (Art. 15 to 20 GDPR). You can withdraw consent at any time for the future.',
  'Widerspruchsrecht: Verarbeiten wir Daten aufgrund eines berechtigten Interesses, kannst du dem aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).':
    'Right to object: where we process data on the basis of a legitimate interest, you can object at any time on grounds relating to your particular situation (Art. 21 GDPR).',
  'Vieles geht direkt im Dashboard unter „Konto → Sicherheit & Datenschutz“: Dort kannst du deine Daten exportieren und dein Konto löschen. Beim Löschen bleiben Moderationsfälle anderer Server ohne Namen und Grund erhalten, ebenso einzelne Protokolleinträge mit deiner Discord-ID.':
    'Much of this can be done directly in the dashboard under “Account → Security & privacy”: there you can export your data and delete your account. On deletion, moderation cases of other servers are kept without name and reason, as are individual log entries with your Discord ID.',
  'Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel an deinem Wohnort.':
    'You can also lodge a complaint with a data protection supervisory authority, for example at your place of residence.',
  '7. Automatische Entscheidungen': '7. Automated decisions',
  'Automod kann nach Regeln der Server-Administration Nachrichten löschen, verwarnen, stummschalten oder bannen. Das betrifft nur den jeweiligen Discord-Server. Bist du damit nicht einverstanden, wende dich an dessen Team. Profile für Werbung erstellen wir nicht.':
    'Automod can delete messages, warn, time out or ban according to rules set by the server administrators. This only affects the respective Discord server. If you disagree, contact its team. We do not create profiles for advertising.',
  '8. Cookies und lokaler Speicher': '8. Cookies and local storage',
  'Wir verwenden nur, was für den Betrieb nötig ist, und keine Tracking- oder Werbe-Cookies:':
    'We only use what is necessary for operation, and no tracking or advertising cookies:',
  'Sitzungs-Cookie: hält dich angemeldet, 7 Tage.': 'Session cookie: keeps you logged in, 7 days.',
  'Status-Cookie: schützt die Anmeldung bei Discord, 10 Minuten.':
    'State cookie: protects the login with Discord, 10 minutes.',
  'Sprach-Cookie: merkt sich Deutsch oder Englisch, wenn du die Sprache wechselst, 1 Jahr.':
    'Language cookie: remembers German or English when you switch the language, 1 year.',
  'Lokaler Speicher: merkt sich das helle oder dunkle Farbschema in deinem Browser.':
    'Local storage: remembers the light or dark color scheme in your browser.',
  '1. Anbieter und Geltung': '1. Provider and scope',
  'Diese Bedingungen gelten für den Discord-Bot Yukora und das zugehörige Web-Dashboard. Verbraucher ist, wer Yukora überwiegend privat nutzt (§ 13 BGB).':
    'These terms apply to the Discord bot Yukora and its web dashboard. A consumer is anyone who uses Yukora predominantly for private purposes (Section 13 of the German Civil Code, BGB).',
  '2. Leistung': '2. Service',
  'Yukora bietet Funktionen für Moderation, Rollen, Community, Sprachkanäle und Automatisierung in Discord-Servern. Die Grundfunktionen sind kostenlos. Welche Funktionen und Grenzen für die einzelnen Pakete gelten, steht auf der Startseite und im Dashboard.':
    'Yukora offers features for moderation, roles, community, voice channels and automation in Discord servers. The basic features are free. The features and limits of each plan are listed on the home page and in the dashboard.',
  'Yukora ist auf Discord angewiesen. Ändert Discord seine Schnittstellen oder Regeln, können einzelne Funktionen eingeschränkt sein oder entfallen.':
    'Yukora depends on Discord. If Discord changes its interfaces or rules, individual features may be restricted or discontinued.',
  '3. Voraussetzungen': '3. Requirements',
  'Du brauchst ein Discord-Konto und musst das Mindestalter erfüllen, das Discord für dein Land vorgibt.':
    'You need a Discord account and must meet the minimum age Discord sets for your country.',
  'Premium kannst du nur kaufen, wenn du volljährig bist oder deine Erziehungsberechtigten zustimmen.':
    'You can only buy Premium if you are of legal age or your legal guardians consent.',
  'Du darfst Yukora nur auf Servern einrichten, für die du die nötigen Rechte hast.':
    'You may only set up Yukora on servers for which you have the necessary permissions.',
  '4. Deine Pflichten': '4. Your obligations',
  'Halte dich an geltendes Recht sowie an die Nutzungsbedingungen und Community-Richtlinien von Discord.':
    'Comply with applicable law and with the terms of service and community guidelines of Discord.',
  'Nutze Yukora nicht für Spam, Belästigung oder rechtswidrige Inhalte und umgehe keine Grenzen oder Schutzmaßnahmen.':
    'Do not use Yukora for spam, harassment or unlawful content, and do not circumvent limits or safeguards.',
  'Für Einstellungen, Texte und Regeln, die du auf deinem Server einrichtest, bist du selbst verantwortlich.':
    'You are responsible for the settings, texts and rules you set up on your server.',
  'Bei erheblichen oder wiederholten Verstößen dürfen wir Konten oder Server sperren. Soweit zumutbar, weisen wir vorher darauf hin.':
    'In the event of significant or repeated violations, we may block accounts or servers. Where reasonable, we will give notice beforehand.',
  '5. Premium: Bestellung und Preise': '5. Premium: ordering and prices',
  'Du wählst im Dashboard ein Paket und den Zeitraum und wirst zu Stripe weitergeleitet. Dort kannst du deine Angaben prüfen und ändern. Der Vertrag kommt zustande, wenn du die Bestellung bei Stripe abschließt.':
    'You choose a plan and billing period in the dashboard and are redirected to Stripe. There you can review and change your details. The contract is concluded when you complete the order at Stripe.',
  'Es gelten die bei der Bestellung angezeigten Endpreise in Euro. Der Betrag wird je nach Auswahl monatlich oder jährlich im Voraus fällig und über Stripe abgebucht.':
    'The final prices in euros shown when ordering apply. Depending on your choice, the amount is due monthly or yearly in advance and is charged via Stripe.',
  'Premium gilt für einen Server, Premium Plus für bis zu drei Server. Du weist sie im Dashboard selbst zu. Wechselst du in ein kleineres Paket, behalten die zuerst zugewiesenen Server Premium.':
    'Premium applies to one server, Premium Plus to up to three servers. You assign them yourself in the dashboard. If you switch to a smaller plan, the servers assigned first keep Premium.',
  '6. Laufzeit und Kündigung': '6. Term and cancellation',
  'Monatsabo: Es läuft einen Monat und verlängert sich jeweils um einen Monat. Du kannst jederzeit zum Ende des laufenden Monats kündigen.':
    'Monthly subscription: it runs for one month and renews for one month at a time. You can cancel at any time effective at the end of the current month.',
  'Das Recht beider Seiten, aus wichtigem Grund fristlos zu kündigen, bleibt unberührt.':
    'The right of both parties to terminate without notice for good cause remains unaffected.',
  'Wird der Bot von einem Server entfernt, endet das Abo dadurch nicht.':
    'Removing the bot from a server does not end the subscription.',
  '7. Widerrufsbelehrung für Verbraucher': '7. Withdrawal instructions for consumers',
  '8. Verfügbarkeit und Änderungen': '8. Availability and changes',
  'Wir bemühen uns um einen durchgehenden Betrieb, können aber keine ununterbrochene Verfügbarkeit zusagen. Wartung, Störungen bei Discord oder anderen Diensten und höhere Gewalt können zu Ausfällen führen. Deine gesetzlichen Rechte bei Mängeln bleiben bestehen.':
    'We strive for continuous operation but cannot promise uninterrupted availability. Maintenance, outages at Discord or other services and force majeure can cause downtime. Your statutory rights in the event of defects remain in place.',
  'Kostenlose Funktionen können wir ändern oder einstellen. Bezahlte Leistungen ändern wir während der Laufzeit nur, soweit das Gesetz es erlaubt.':
    'We may change or discontinue free features. We only change paid services during the term to the extent permitted by law.',
  '9. Haftung': '9. Liability',
  'Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz und soweit wir eine Garantie übernommen haben.':
    'We are liable without limitation for intent and gross negligence, for injury to life, body or health, under the German Product Liability Act and to the extent we have given a guarantee.',
  'Bei leichter Fahrlässigkeit haften wir nur, wenn wir eine wesentliche Vertragspflicht verletzen, also eine Pflicht, auf deren Erfüllung du regelmäßig vertrauen darfst. Die Haftung ist dann auf den vertragstypischen, vorhersehbaren Schaden begrenzt. Im Übrigen ist die Haftung bei leichter Fahrlässigkeit ausgeschlossen.':
    'In cases of slight negligence, we are only liable if we breach an essential contractual obligation, i.e. one on whose fulfilment you may regularly rely. Liability is then limited to the foreseeable damage typical for this type of contract. Otherwise, liability for slight negligence is excluded.',
  '10. Änderungen dieser Bedingungen': '10. Changes to these terms',
  'Die jeweils aktuelle Fassung steht auf dieser Seite. Für ein laufendes Premium-Abo gelten geänderte Bedingungen nur, wenn du ihnen zustimmst.':
    'The current version is available on this page. Amended terms only apply to an ongoing Premium subscription if you agree to them.',
  '11. Schlussbestimmungen': '11. Final provisions',
  'Es gilt deutsches Recht. Bist du Verbraucher, bleiben zwingende Schutzvorschriften des Landes bestehen, in dem du deinen gewöhnlichen Aufenthalt hast.':
    'German law applies. If you are a consumer, mandatory protective provisions of the country in which you have your habitual residence remain in effect.',
  'Maßgeblich ist die deutsche Fassung. Übersetzungen dienen nur dem besseren Verständnis.':
    'The German version is authoritative. Translations are provided for convenience only.',
  'Allgemeine Geschäftsbedingungen': 'Terms and conditions',
  AGB: 'Terms',
  Rechtliches: 'Legal',
  'Hinweis für Betreiber: In der .env fehlen noch Angaben für die Rechtstexte: {missing}':
    'Note for operators: details for the legal texts are still missing in the .env: {missing}',
  'Verträge hier kündigen': 'Cancel contracts here',
  'Vertrag widerrufen': 'Withdraw from contract',
  'Widerruf bestätigen': 'Confirm withdrawal',
  'jetzt kündigen': 'cancel now',
  'Kündigung und Widerruf: Name, E-Mail-Adresse, Vertrag, Zeitpunkt und bei einer außerordentlichen Kündigung der Grund.':
    'Cancellation and withdrawal: name, email address, contract, time and, for an extraordinary cancellation, the reason.',
  'Resend: Versand von Vertrags-, Kündigungs- und Widerrufsbestätigungen per E-Mail.':
    'Resend: sending contract, cancellation and withdrawal confirmations by email.',
  'Kündigungen und Widerrufe: drei Jahre ab dem Ende des Jahres, auch nach dem Löschen des Kontos, damit beide Seiten sie nachweisen können (Art. 6 Abs. 1 lit. f DSGVO).':
    'Cancellations and withdrawals: three years from the end of the year, even after the account is deleted, so that both sides can prove them (Art. 6(1)(f) GDPR).',
  'Discord, Stripe, Cloudflare und Resend können Daten auch in den USA verarbeiten. Grundlage dafür sind ein Angemessenheitsbeschluss der EU-Kommission oder Standardvertragsklauseln.':
    'Discord, Stripe, Cloudflare and Resend may also process data in the USA. The basis for this is an adequacy decision of the EU Commission or standard contractual clauses.',
  'Jahresabo: Es läuft zunächst ein Jahr und kann zum Ende dieses Jahres gekündigt werden. Danach läuft es auf unbestimmte Zeit weiter. Als Verbraucher kannst du es dann jederzeit mit einer Frist von einem Monat kündigen und erhältst im Voraus gezahlte Beträge nach dem Vertragsende automatisch anteilig zurück.':
    'Yearly subscription: it initially runs for one year and can be cancelled effective at the end of that year. After that it continues for an indefinite period. As a consumer you can then cancel at any time with one month’s notice, and after the contract ends you automatically receive a pro rata refund of amounts paid in advance.',
  'So kündigst du: über „Verträge hier kündigen“ unten auf jeder Seite, auch ohne Anmeldung, oder per E-Mail an die oben genannte Adresse. Du erhältst sofort eine Bestätigung.':
    'How to cancel: via “Cancel contracts here” at the bottom of the page, even without logging in, or by email to the address above. You will receive a confirmation immediately.',
  'gekündigt zum {date}': 'cancelled, ends {date}',
  Kündigungen: 'Cancellations',
  'wird ausgeführt': 'being processed',
  'wartet auf Bestätigung': 'awaiting confirmation',
  'zu prüfen': 'needs review',
  vorgemerkt: 'scheduled',
  erledigt: 'done',
  'Sofort beenden und Rest erstatten': 'End now and refund the remainder',
  'Kündigung ausführen': 'Execute cancellation',
  Widerruf: 'Withdrawal',
  Kündigung: 'Cancellation',
  außerordentlich: 'extraordinary',
  'Ende: {date}': 'Ends: {date}',
  'Erstattet: {amount}': 'Refunded: {amount}',
  'Abo-ID aus Stripe': 'Subscription ID from Stripe',
  'Ohne Aktion schließen': 'Close without action',
  'Keine Kündigungen oder Widerrufe': 'No cancellations or withdrawals',
  'Dein Vertrag ist beendet. Erstattet: {amount}.': 'Your contract has ended. Refunded: {amount}.',
  'Danke! Wir bearbeiten deinen Widerruf und melden uns per E-Mail.':
    'Thank you! We are processing your withdrawal and will contact you by email.',
  'Deine Kündigung ist eingegangen': 'We have received your cancellation',
  'Dein Widerruf ist eingegangen': 'We have received your withdrawal',
  'Die Bestätigung schicken wir dir per E-Mail.': 'We will send you the confirmation by email.',
  'Die E-Mail-Bestätigung verzögert sich. Speichere bitte diese Erklärung.':
    'The email confirmation is delayed. Please save this declaration.',
  'Erklärung speichern': 'Save declaration',
  'Dein Vertrag endet am {date}.': 'Your contract ends on {date}.',
  'Hier kannst du dein Premium-Abo kündigen. Du bekommst sofort eine Bestätigung per E-Mail.':
    'Here you can cancel your Premium subscription. You will immediately receive a confirmation by email.',
  'Angemeldet geht es am schnellsten, du kannst das Formular aber auch ohne Anmeldung nutzen.':
    'It is fastest when logged in, but you can also use the form without logging in.',
  Vertrag: 'Contract',
  '{label} (seit {date})': '{label} (since {date})',
  'Anderer Vertrag': 'Another contract',
  'Bitte wählen…': 'Please choose…',
  'Premium, Monatsabo': 'Premium, monthly',
  'Premium, Jahresabo': 'Premium, yearly',
  'Premium Plus, Monatsabo': 'Premium Plus, monthly',
  'Premium Plus, Jahresabo': 'Premium Plus, yearly',
  'Discord-Benutzername oder Discord-ID': 'Discord username or Discord ID',
  'Dein Name': 'Your name',
  'E-Mail für die Bestätigung (am besten die vom Kauf)':
    'Email for the confirmation (ideally the one used for the purchase)',
  'Art der Kündigung': 'Type of cancellation',
  'Ordentliche Kündigung': 'Ordinary cancellation',
  'Außerordentliche Kündigung aus wichtigem Grund': 'Extraordinary cancellation for good cause',
  'Grund der Kündigung': 'Reason for the cancellation',
  'Wann soll der Vertrag enden?': 'When should the contract end?',
  'Zum frühestmöglichen Zeitpunkt': 'At the earliest possible date',
  'Zu einem späteren Datum': 'At a later date',
  'Gewünschtes Enddatum': 'Requested end date',
  'Beispiel: Widerrufst du ein Monatsabo nach 10 von 30 Tagen, bezahlst du ein Drittel und bekommst zwei Drittel zurück. Die Erstattung läuft automatisch.':
    'Example: if you withdraw from a monthly subscription after 10 of 30 days, you pay one third and get two thirds back. The refund is automatic.',
  'Hier kannst du deinen Premium-Kauf innerhalb von 14 Tagen widerrufen. Dein Abo endet dann sofort und du bekommst dein Geld automatisch zurück. Hast du beim Kauf den sofortigen Beginn verlangt, ziehen wir die genutzte Zeit anteilig ab.':
    'Here you can withdraw from your Premium purchase within 14 days. Your subscription then ends immediately and you automatically get your money back. If you requested an immediate start when buying, we deduct the time used pro rata.',
  'Mit dem Klick bestätigst du, dass der Widerruf von dir kommt. Dein Abo endet sofort. Dein Geld erhältst du zurück, gegebenenfalls abzüglich der genutzten Zeit.':
    'By clicking you confirm that the withdrawal came from you. Your subscription ends immediately. You get your money back, less the time used where applicable.',
  'Beenden und erstatten': 'End and refund',
  'Zahlungen: Stripe verarbeitet deine Zahlungsdaten. Wir speichern Kundennummer, Abo-Status, Beträge, Links zu Rechnungen und den Zeitpunkt deiner Zustimmung zum sofortigen Beginn, aber keine Karten- oder Kontodaten.':
    'Payments: Stripe processes your payment data. We store the customer number, subscription status, amounts, links to invoices and the time you agreed to the immediate start, but no card or bank details.',
  '{name} abonnieren': 'Subscribe to {name}',
  'Weiter zur Zahlung': 'Continue to payment',
  Widerrufsbelehrung: 'Withdrawal instructions',
  '{price} pro Monat. Verlängert sich monatlich und ist jederzeit zum Ende des bezahlten Monats kündbar.':
    '{price} per month. Renews monthly and can be cancelled at any time effective at the end of the paid month.',
  '{price} pro Jahr. Kündbar zum Ende des ersten Jahres, danach jederzeit mit einem Monat Frist.':
    '{price} per year. Can be cancelled effective at the end of the first year, after that at any time with one month’s notice.',
  'Nachricht angepinnt/losgelöst': 'Message pinned/unpinned',
  'Emojis geändert': 'Emojis changed',
  'Sticker geändert': 'Stickers changed',
  'Webhooks geändert': 'Webhooks changed',
  'Für Timeouts, Kicks, Pins, Emojis, Sticker, Webhooks und neue Bots braucht Yukora die Berechtigung „Audit-Log anzeigen“.':
    'For timeouts, kicks, pins, emojis, stickers, webhooks and new bots, Yukora needs the “View Audit Log” permission.',
  'Die Suche ist gerade nicht möglich.': 'Search is not available right now.',
  'Nicht gefunden. Du kannst jedes Emoji auch hier in die Suche einfügen.':
    'Not found. You can also paste any emoji into the search here.',
  'Emojis dieses Servers': 'This server’s emojis',
  'Standard-Emojis': 'Standard emojis',
  'Emoji entfernen': 'Remove emoji',
  Durchgestrichen: 'Strikethrough',
  Fett: 'Bold',
  Formatierung: 'Formatting',
  'Formatierung: {name}': 'Formatting: {name}',
  'Hier sind höchstens {max} Zeichen möglich.': 'At most {max} characters are allowed here.',
  'Kanal einfügen': 'Insert channel',
  'Kein Mitglied gefunden.': 'No member found.',
  'Kein Platz mehr': 'No space left',
  Kursiv: 'Italic',
  Liste: 'List',
  'Mitglied einfügen': 'Insert member',
  'Rolle einfügen': 'Insert role',
  'Rollen werden hervorgehoben, aber nicht angepingt.': 'Roles are highlighted but not pinged.',
  'Emoji einfügen': 'Insert emoji',
  'Suche läuft…': 'Searching…',
  'Tippe den Anfang eines Namens.': 'Type the beginning of a name.',
  Unterstrichen: 'Underline',
  'Variable einfügen': 'Insert variable',
  Zitat: 'Quote',
  Überschrift: 'Heading',
  '#unbekannt': '#unknown',
  '@unbekannte-rolle': '@unknown-role',
  'Name von Feld {n}': 'Name of field {n}',
  'Wert von Feld {n}': 'Value of field {n}',
  'Alle Argumente': 'All arguments',
  'Alter (leer ohne Jahr)': 'Age (empty without year)',
  Anzeigename: 'Display name',
  Beitrittsnummer: 'Join number',
  Benutzername: 'Username',
  'Erstes Argument': 'First argument',
  'Erwähntes Mitglied': 'Mentioned member',
  'Kanal verlinken': 'Link channel',
  'Link zum Beitrag': 'Link to the post',
  Mitgliederzahl: 'Member count',
  'Name der Regel': 'Rule name',
  'Neues Video': 'New video',
  Servername: 'Server name',
  'Titel des Beitrags': 'Post title',
  Geburtstagsliste: 'Birthday list',
  'Aktuelle Liste im Kanal anzeigen': 'Show a live list in the channel',
  'Zeigt alle eingetragenen Geburtstage zum Durchblättern im Kanal oben. Die Liste bleibt immer ganz unten und aktualisiert sich von selbst.':
    'Shows all birthdays as a list with pages in the channel above. The list always stays at the bottom and updates itself.',
  'Kanal fehlt': 'Channel missing',
  'Wähle oben unter „Gratulation“ einen Kanal, sonst kann die Liste nicht erscheinen.':
    'Choose a channel under “Congratulations” above, otherwise the list cannot appear.',
  // Einrichtungsassistent
  'Manche Rollen sind ausgegraut?': 'Are some roles greyed out?',
  'Yukora kann nur Rollen vergeben, die unter der eigenen Rolle stehen. Öffne in Discord die Servereinstellungen → Rollen und ziehe die Rolle von Yukora weiter nach oben. Lade danach unten die Kanäle und Rollen neu.':
    'Yukora can only assign roles that are below its own role. In Discord, open Server Settings → Roles and drag the Yukora role further up. Then reload the channels and roles below.',
  'Kanäle und Rollen neu geladen': 'Channels and roles reloaded',
  'Neu laden fehlgeschlagen': 'Reloading failed',
  'Kanal oder Rolle fehlt in der Auswahl?': 'Is a channel or role missing from the list?',
  'Kanal anlegen: Klicke in Discord mit der rechten Maustaste auf eine freie Stelle der Kanalliste und wähle „Kanal erstellen“.':
    'Create a channel: in Discord, right-click an empty spot in the channel list and choose “Create Channel”.',
  'Rolle anlegen: Öffne in Discord die Servereinstellungen → Rollen → „Rolle erstellen“ und ziehe sie unter die Rolle von Yukora.':
    'Create a role: in Discord, open Server Settings → Roles → “Create Role” and drag it below the Yukora role.',
  'Kanäle & Rollen neu laden': 'Reload channels & roles',
  'Wähle einen Kanal aus. Ohne Kanal kann das Modul nichts tun.':
    'Choose a channel. Without a channel the module cannot do anything.',
  'Was soll bei mehreren Warnungen passieren?': 'What should happen after several warnings?',
  'Empfohlen: Schritt für Schritt strenger': 'Recommended: stricter step by step',
  '3 Warnungen: 1 Stunde Timeout. 5 Warnungen: 1 Tag Timeout. 7 Warnungen: Kick vom Server.':
    '3 warnings: 1 hour timeout. 5 warnings: 1 day timeout. 7 warnings: kick from the server.',
  'Nichts automatisch': 'Nothing automatic',
  'Warnungen werden nur gezählt, dein Team entscheidet selbst.':
    'Warnings are only counted, your team decides.',
  'Bisherige Stufen behalten': 'Keep current steps',
  'Deine eigenen Eskalationsstufen bleiben unverändert.': 'Your own escalation steps stay unchanged.',
  'Schon eingerichtet': 'Already set up',
  'Neue Regeln': 'New rules',
  'Verbotene Wörter (optional)': 'Forbidden words (optional)',
  'Mit Enter hinzufügen. Leer lassen, wenn du keinen Wortfilter möchtest.':
    'Press Enter to add. Leave empty if you do not want a word filter.',
  'Höchstens 100 Zeichen': '100 characters at most',
  'Diese Ereignisse protokollieren': 'Log these events',
  'Rollen für neue Mitglieder': 'Roles for new members',
  'Text auf dem Button': 'Text on the button',
  'Leer = Name der Rolle': 'Empty = name of the role',
  'Weitere Rolle': 'Another role',
  'Wie schnell sollen Mitglieder aufsteigen?': 'How fast should members level up?',
  Gemütlich: 'Relaxed',
  '10 bis 15 XP, höchstens alle 90 Sekunden. Gut für sehr aktive Server.':
    '10 to 15 XP, every 90 seconds at most. Good for very active servers.',
  'Normal (empfohlen)': 'Normal (recommended)',
  '15 bis 25 XP, höchstens einmal pro Minute.': '15 to 25 XP, once per minute at most.',
  Schnell: 'Fast',
  '25 bis 40 XP, höchstens alle 30 Sekunden. Gut für kleine Server.':
    '25 to 40 XP, every 30 seconds at most. Good for small servers.',
  'Bisherige Werte behalten': 'Keep current values',
  'Deine eigenen XP-Einstellungen bleiben unverändert.': 'Your own XP settings stay unchanged.',
  'Wo soll Yukora zum neuen Level gratulieren?': 'Where should Yukora congratulate members on a new level?',
  'Dort, wo gerade geschrieben wird': 'Right where they are chatting',
  'Persönlich und direkt sichtbar.': 'Personal and easy to see.',
  'In einem festen Kanal': 'In a fixed channel',
  'Hält deine Gesprächskanäle frei.': 'Keeps your chat channels tidy.',
  'Per Direktnachricht': 'By direct message',
  'Nur das Mitglied sieht es.': 'Only the member sees it.',
  'Gar nicht': 'Not at all',
  'Noch keine Belohnung. Du kannst diesen Schritt auch überspringen.':
    'No reward yet. You can also skip this step.',
  'Ab Level': 'From level',
  'Belohnung hinzufügen': 'Add reward',
  'Frühere Belohnungen behalten': 'Keep earlier rewards',
  'Aus = Mitglieder behalten nur die Rolle ihres höchsten Levels.':
    'Off = members only keep the role of their highest level.',
  'Wähle einen Kanal für diese Nachricht oder schalte sie aus.':
    'Choose a channel for this message or turn it off.',
  'Gilt in der Zeitzone des Mitglieds, sonst in der des Servers.':
    'Uses the member’s time zone, otherwise the server’s.',
  'Was soll Yukora tun?': 'What should Yukora do?',
  'Mit einer Nachricht antworten': 'Reply with a message',
  'Mit einem Emoji reagieren': 'React with an emoji',
  Antwort: 'Reply',
  Montag: 'Monday',
  Dienstag: 'Tuesday',
  Mittwoch: 'Wednesday',
  Donnerstag: 'Thursday',
  Freitag: 'Friday',
  Samstag: 'Saturday',
  Sonntag: 'Sunday',
  'Wie oft?': 'How often?',
  'Jeden Tag': 'Every day',
  'Jede Woche': 'Every week',
  'Jeden Monat am 1.': 'Every month on the 1st',
  Wochentag: 'Day of the week',
  'In der Zeitzone deines Servers': 'In your server’s time zone',
  'Worüber soll Yukora informieren?': 'What should Yukora tell you about?',
  'Twitch-Streams': 'Twitch streams',
  'Meldung, sobald ein Kanal live geht.': 'A message as soon as a channel goes live.',
  'YouTube-Videos': 'YouTube videos',
  'Meldung bei jedem neuen Video eines Kanals.': 'A message for every new video of a channel.',
  'Meldung, wenn es Spiele gerade kostenlos gibt.': 'A message when games are free for a limited time.',
  'Webseite oder Blog (RSS)': 'Website or blog (RSS)',
  'Meldung bei neuen Beiträgen einer Seite mit RSS-Feed.':
    'A message for new posts on a site with an RSS feed.',
  'So findest du sie: Öffne den Kanal auf YouTube, klicke in der Beschreibung auf „mehr“, dann auf „Kanal teilen“ → „Kanal-ID kopieren“. Sie beginnt mit UC.':
    'How to find it: open the channel on YouTube, click “more” in the description, then “Share channel” → “Copy channel ID”. It starts with UC.',
  'Der Name aus der Adresse: twitch.tv/kanalname': 'The name from the address: twitch.tv/channelname',
  'Die Adresse des Feeds, sie endet oft auf /feed oder .xml.':
    'The address of the feed, it often ends in /feed or .xml.',
  'Alle können den Kanal sehen und beitreten.': 'Everyone can see and join the channel.',
  'Alle sehen den Kanal, beitreten können nur Vertraute.':
    'Everyone sees the channel, only trusted members can join.',
  Versteckt: 'Hidden',
  'Nur der Besitzer und Vertraute sehen den Kanal.': 'Only the owner and trusted members see the channel.',
  'Hier legst du die Grundlagen für deinen Server fest: in welcher Sprache Yukora spricht, welche Zeitzone gilt und wer das Dashboard bedienen darf.':
    'Here you set the basics for your server: which language Yukora speaks, which time zone applies and who may use the dashboard.',
  'Mit der richtigen Zeitzone kommen Geburtstagsgrüße und geplante Nachrichten zur richtigen Uhrzeit.':
    'With the right time zone, birthday wishes and scheduled messages arrive at the right time.',
  'Sprache und Zeitzone': 'Language and time zone',
  'In dieser Sprache antwortet der Bot auf deinem Server. Das Dashboard kannst du unabhängig davon umstellen.':
    'The bot replies in this language on your server. You can switch the dashboard language separately.',
  'Farbe und Präfix': 'Colour and prefix',
  'Die Farbe erscheint am Rand vieler Bot-Nachrichten. Das Präfix steht vor deinen selbst erstellten Befehlen, zum Beispiel !regeln. Befehle mit / funktionieren immer.':
    'The colour appears at the edge of many bot messages. The prefix goes in front of commands you create yourself, for example !rules. Commands with / always work.',
  Präfix: 'Prefix',
  'Wer darf das Dashboard bedienen?': 'Who may use the dashboard?',
  'Wer in Discord „Server verwalten“ darf, hat immer Zugriff. Hier kannst du weitere Rollen freischalten. Wähle nur Rollen, denen du vertraust: Sie können alle Einstellungen des Bots ändern.':
    'Anyone with “Manage Server” in Discord always has access. Here you can allow more roles. Only choose roles you trust: they can change all of the bot’s settings.',
  'Zusätzliche Rollen (optional)': 'Additional roles (optional)',
  'Wie lange sollen Daten gespeichert bleiben?': 'How long should data be kept?',
  'Gibt deinem Team Befehle, um Ordnung zu halten: /warn, /timeout, /kick, /ban und mehr. Jede Maßnahme wird als Fall mit Grund und Datum gespeichert.':
    'Gives your team commands to keep order: /warn, /timeout, /kick, /ban and more. Every action is saved as a case with reason and date.',
  'Jemand beleidigt andere. Du schreibst /warn, das Mitglied bekommt eine Nachricht, und später sieht dein Team, dass es schon eine Warnung gab.':
    'Someone insults others. You type /warn, the member gets a message, and later your team can see that there was already a warning.',
  'Hilfreich: ein Textkanal, den nur dein Team sehen kann.':
    'Helpful: a text channel only your team can see.',
  'Wo sollen Maßnahmen protokolliert werden?': 'Where should actions be logged?',
  'In diesem Kanal erscheint jede Warnung und jede Strafe. Nimm am besten einen Kanal, den nur dein Team sieht. Ohne Kanal findest du die Fälle weiterhin im Dashboard.':
    'Every warning and punishment appears in this channel. Ideally use one only your team can see. Without a channel you still find the cases in the dashboard.',
  'Modlog-Kanal (empfohlen)': 'Mod log channel (recommended)',
  'Benachrichtigung und Gründe': 'Notifications and reasons',
  'Klare Gründe helfen allen: dem Mitglied, das die Strafe versteht, und dir, wenn du später nachsiehst.':
    'Clear reasons help everyone: the member who understands the punishment, and you when you look it up later.',
  'Wer ist geschützt?': 'Who is protected?',
  'Mitglieder mit diesen Rollen kann der Bot nicht bestrafen. Trage hier dein Team ein, damit niemand sich versehentlich gegenseitig bannt.':
    'The bot cannot punish members with these roles. Add your team here so nobody bans a teammate by accident.',
  'Mehrere Warnungen': 'Several warnings',
  'Yukora kann automatisch strenger werden, wenn ein Mitglied immer wieder verwarnt wird.':
    'Yukora can automatically become stricter when a member is warned again and again.',
  'Prüft neue Nachrichten automatisch und entfernt Spam, fremde Einladungslinks und andere unerwünschte Inhalte, auch wenn gerade niemand aus deinem Team online ist.':
    'Checks new messages automatically and removes spam, foreign invite links and other unwanted content, even when nobody from your team is online.',
  'Ein Fremder tritt bei und schickt überall Werbung. Yukora löscht die Nachrichten und verwarnt ihn.':
    'A stranger joins and posts ads everywhere. Yukora deletes the messages and warns them.',
  'Was soll verhindert werden?': 'What should be prevented?',
  'Wähle die Regeln aus, die zu deinem Server passen. Die empfohlenen sind beim ersten Mal schon angehakt. Feineinstellungen und Regeln für Links findest du später auf der Automod-Seite.':
    'Choose the rules that suit your server. The first time, the recommended ones are already ticked. Fine-tuning and rules for links are on the Automod page.',
  'Wähle mindestens eine Regel. Ohne Regel prüft Automod nichts.':
    'Choose at least one rule. Without rules Automod checks nothing.',
  'Wie streng soll Yukora sein?': 'How strict should Yukora be?',
  'Das gilt für die Regeln, die du gerade neu ausgewählt hast.':
    'This applies to the rules you have just selected.',
  'Bei einem Verstoß': 'When a rule is broken',
  'Nur löschen': 'Only delete',
  'Die Nachricht verschwindet, mehr nicht.': 'The message disappears, nothing else.',
  'Löschen und verwarnen (empfohlen)': 'Delete and warn (recommended)',
  'Die Warnung zählt zu den Warnungen aus dem Modul Moderation.':
    'The warning counts towards the warnings of the Moderation module.',
  'Löschen, verwarnen und stummschalten': 'Delete, warn and time out',
  'Das Mitglied kann 10 Minuten lang nicht schreiben.': 'The member cannot write for 10 minutes.',
  Ausnahmen: 'Exceptions',
  'Hier greifen die Regeln nicht. Trage zum Beispiel dein Team ein oder einen Kanal, in dem Werbung erlaubt ist.':
    'The rules do not apply here. For example, add your team or a channel where ads are allowed.',
  'Schutz vor Raids und neuen Konten': 'Protection against raids and new accounts',
  'Bei einem Raid treten viele Konten auf einmal bei, um zu stören. Yukora kann das erkennen. Sehr neue Discord-Konten lassen sich ebenfalls abweisen.':
    'In a raid, many accounts join at once to cause trouble. Yukora can detect that. Very new Discord accounts can be turned away as well.',
  'Wähle einen Kanal für den Alarm, sonst bekommt ihn niemand mit.':
    'Choose a channel for the alert, otherwise nobody will notice it.',
  'Löscht in ausgewählten Kanälen laufend alle Nachrichten, die älter als eine bestimmte Zeit sind.':
    'Continuously deletes all messages older than a certain time in the channels you choose.',
  'Im Kanal für Mitspielersuche verschwinden Gesuche nach einem Tag von selbst.':
    'In the channel for finding teammates, requests disappear by themselves after a day.',
  'Welcher Kanal soll aufgeräumt werden?': 'Which channel should be cleaned up?',
  'Achtung: Gelöschte Nachrichten lassen sich nicht wiederherstellen. Auch vorhandene ältere Nachrichten werden gelöscht. Nimm deshalb keinen Kanal mit wichtigen Inhalten.':
    'Careful: deleted messages cannot be restored. Older messages that already exist are deleted too. So do not use a channel with important content.',
  'Was soll wann gelöscht werden?': 'What should be deleted, and when?',
  'Möglich sind 1 Minute bis 13 Tage. Weitere Kanäle fügst du später auf der AutoPurge-Seite hinzu.':
    'Possible values are 1 minute to 13 days. You can add more channels later on the AutoPurge page.',
  'Nur von Mitgliedern': 'Only from members',
  'Nur von Bots': 'Only from bots',
  'Angepinnte Nachrichten behalten': 'Keep pinned messages',
  'Schreibt in einen Kanal, was auf deinem Server passiert: gelöschte und bearbeitete Nachrichten, Beitritte, geänderte Rollen und vieles mehr.':
    'Writes what happens on your server to a channel: deleted and edited messages, joins, changed roles and much more.',
  'Jemand löscht eine Beleidigung schnell wieder. Im Log kann dein Team sie trotzdem nachlesen.':
    'Someone quickly deletes an insult. Your team can still read it in the log.',
  'Ein Textkanal, den nur dein Team sehen kann, und für einige Ereignisse das Recht „Audit-Log anzeigen“.':
    'A text channel only your team can see and, for some events, the “View Audit Log” permission.',
  'Wohin mit dem Protokoll?': 'Where should the log go?',
  'Wähle einen Kanal, den nur dein Team sieht, denn dort erscheinen auch gelöschte Nachrichten. Später kannst du Ereignisse auf mehrere Kanäle verteilen.':
    'Choose a channel only your team can see, because deleted messages appear there too. Later you can spread events across several channels.',
  'Log-Kanal': 'Log channel',
  'Was soll protokolliert werden?': 'What should be logged?',
  'Am Anfang ist alles eingeschaltet. Wird es dir zu viel, nimm zuerst Voice heraus. Einzelne Ereignisse kannst du auf der Logging-Seite auswählen.':
    'Everything is switched on at first. If it gets too much, remove Voice first. You can pick single events on the Logging page.',
  'Wähle mindestens eine Gruppe aus.': 'Choose at least one group.',
  'Was soll ignoriert werden?': 'What should be ignored?',
  'So bleibt das Protokoll übersichtlich. Du kannst alles so lassen, wie es ist.':
    'This keeps the log tidy. You can leave everything as it is.',
  'Gibt neuen Mitgliedern beim Beitritt automatisch eine oder mehrere Rollen.':
    'Automatically gives new members one or more roles when they join.',
  'Jeder Neue bekommt sofort die Rolle „Mitglied“ und kann damit deine Kanäle sehen.':
    'Every newcomer immediately gets the “Member” role and can see your channels.',
  'Eine Rolle, die unter der Rolle von Yukora steht.': 'A role that is below the Yukora role.',
  'Welche Rollen bekommen neue Mitglieder?': 'Which roles do new members get?',
  'Nimm nur Rollen ohne besondere Rechte, denn jeder Neue erhält sie. Eine Verzögerung kannst du später auf der Autorollen-Seite einstellen.':
    'Only use roles without special permissions, because every newcomer gets them. You can set a delay later on the Autoroles page.',
  'Neue Bots können eine eigene Rolle bekommen, zum Beispiel „Bots“. Das ist optional.':
    'New bots can get their own role, for example “Bots”. This is optional.',
  'Bots erhalten die Rollen für neue Mitglieder nicht.': 'Bots do not get the roles for new members.',
  'Rollen beim Wiederkommen': 'Roles when coming back',
  'Verlässt jemand den Server und kommt zurück, kann Yukora die alten Rollen wiederherstellen. Praktisch auch, damit niemand eine Strafrolle durch kurzes Verlassen loswird.':
    'If someone leaves the server and returns, Yukora can restore their old roles. This also stops people from losing a punishment role by leaving briefly.',
  'Bisher ist nichts ausgewählt. Wähle mindestens eine Rolle oder schalte das Wiederherstellen ein.':
    'Nothing is selected yet. Choose at least one role or turn on restoring.',
  'Alte Rollen wiederherstellen': 'Restore old roles',
  'Mitglieder suchen sich ihre Rollen selbst aus, indem sie unter einer Nachricht auf einen Button klicken oder ein Emoji antippen.':
    'Members pick their own roles by clicking a button or an emoji below a message.',
  'Unter „Welche Spiele spielst du?“ klickt jemand auf „Minecraft“ und bekommt die passende Rolle.':
    'Below “Which games do you play?” someone clicks “Minecraft” and gets the matching role.',
  'Rollen zum Auswählen, die unter der Rolle von Yukora stehen, und ein Textkanal.':
    'Roles to choose from that are below the Yukora role, and a text channel.',
  'Möchtest du jetzt eine Nachricht zur Rollenauswahl erstellen?':
    'Do you want to create a role selection message now?',
  'Mitglieder können sich erst Rollen aussuchen, wenn du eine Nachricht erstellt hast.':
    'Members can only pick roles once you have created a message.',
  'Die Nachricht': 'The message',
  'Yukora schickt diese Nachricht in den Kanal. Darunter erscheinen gleich deine Rollen.':
    'Yukora sends this message to the channel. Your roles will appear below it.',
  'Gib einen Text oder einen Titel ein.': 'Enter a title or a text.',
  'Die Rollen': 'The roles',
  'Füge jede Rolle hinzu, die man sich aussuchen darf. Nimm keine Rollen mit Rechten für dein Team.':
    'Add every role people may choose. Do not use roles with permissions for your team.',
  'Wähle in jeder Zeile eine Rolle oder entferne die Zeile.': 'Choose a role in every row or remove the row.',
  'Für Reaktionen braucht jede Rolle ein Emoji.': 'For reactions, every role needs an emoji.',
  'Womit wird ausgewählt?': 'How do members choose?',
  'Buttons (empfohlen)': 'Buttons (recommended)',
  'Gut lesbar, Emojis sind nicht nötig.': 'Easy to read, emojis are not needed.',
  'Klassisch: Emoji unter der Nachricht.': 'The classic way: emojis below the message.',
  'Wie viele Rollen darf man wählen?': 'How many roles may members choose?',
  'Für Farben oder Altersgruppen passt eine Rolle, für Spiele oder Interessen beliebig viele.':
    'For colours or age groups one role fits, for games or interests any number.',
  Auswahl: 'Selection',
  'Beliebig viele': 'Any number',
  'Ein weiterer Klick entfernt die Rolle wieder.': 'Clicking again removes the role.',
  'Nur eine': 'Only one',
  'Eine neue Wahl ersetzt die bisherige Rolle.': 'A new choice replaces the previous role.',
  'Nur hinzufügen': 'Only add',
  'Zum Beispiel für „Ich akzeptiere die Regeln“. Die Rolle bleibt dauerhaft.':
    'For example for “I accept the rules”. The role stays permanently.',
  'Begrüßt neue Mitglieder mit einer eigenen Nachricht und verabschiedet sie auf Wunsch auch.':
    'Welcomes new members with your own message and says goodbye if you like.',
  '„Willkommen @Alex! Du bist Mitglied Nr. 128. Schau zuerst in #regeln vorbei.“':
    '“Welcome @Alex! You are member no. 128. Have a look at #rules first.”',
  'Ein Textkanal für die Begrüßung.': 'A text channel for the welcome message.',
  'Begrüßung im Kanal': 'Welcome message in the channel',
  'Begriffe in geschweiften Klammern ersetzt Yukora automatisch, {user(mention)} zum Beispiel durch den Namen des neuen Mitglieds. Über dem Textfeld findest du weitere Variablen, Kanäle und Emojis.':
    'Yukora automatically replaces terms in curly brackets, {user(mention)} for example with the new member’s name. Above the text field you find more variables, channels and emojis.',
  'Yukora kann neue Mitglieder zusätzlich privat anschreiben, zum Beispiel mit den wichtigsten Regeln.':
    'Yukora can also write to new members privately, for example with the most important rules.',
  'Klappt nur, wenn das Mitglied Direktnachrichten erlaubt.':
    'Only works if the member allows direct messages.',
  'Zeigt an, wenn jemand den Server verlässt.': 'Shows when someone leaves the server.',
  'Optional. Viele Server lassen das weg oder nutzen einen Teamkanal.':
    'Optional. Many servers leave this out or use a team channel.',
  'Banns ankündigen': 'Announce bans',
  'Macht öffentlich, wenn jemand gebannt wurde.': 'Makes it public when someone has been banned.',
  'Optional. Für dein Team reicht meist das Modlog.':
    'Optional. For your team the mod log is usually enough.',
  'Mitglieder reichen mit /suggest Ideen ein, und alle stimmen per Button darüber ab.':
    'Members submit ideas with /suggest and everyone votes with buttons.',
  'Jemand schlägt einen Filmabend vor. 14 stimmen dafür, dein Team nimmt den Vorschlag an.':
    'Someone suggests a movie night. 14 vote for it, your team accepts the suggestion.',
  'Ein Textkanal für die Vorschläge.': 'A text channel for the suggestions.',
  'Wo erscheinen Vorschläge?': 'Where do suggestions appear?',
  'Am besten ein eigener Kanal, in dem Mitglieder nicht selbst schreiben können.':
    'Ideally a separate channel where members cannot write themselves.',
  'Wer entscheidet?': 'Who decides?',
  'Wer „Server verwalten“ darf, kann immer entscheiden. Hier kannst du weitere Rollen dazunehmen.':
    'Anyone with “Manage Server” can always decide. Here you can add more roles.',
  'Optional: Kanal, in dem jede Entscheidung festgehalten wird.':
    'Optional: channel where every decision is recorded.',
  Feinheiten: 'Fine-tuning',
  'Die Voreinstellungen passen für die meisten Server.': 'The defaults suit most servers.',
  'Jeder Vorschlag bekommt einen eigenen Thread zum Diskutieren.':
    'Every suggestion gets its own thread for discussion.',
  'Sammelt die beliebtesten Nachrichten deines Servers. Bekommt eine Nachricht genug Sterne, erscheint sie in einem eigenen Kanal.':
    'Collects the most popular messages of your server. When a message gets enough stars, it appears in its own channel.',
  'Ein lustiger Spruch bekommt drei ⭐ und landet in der Ruhmeshalle.':
    'A funny line gets three ⭐ and lands in the hall of fame.',
  'Ein Textkanal für die besten Nachrichten.': 'A text channel for the best messages.',
  'Wo landen die besten Nachrichten?': 'Where do the best messages go?',
  'Nimm einen eigenen Kanal, in dem nur Yukora schreibt.': 'Use a separate channel where only Yukora writes.',
  'Ab wann ist eine Nachricht beliebt?': 'When is a message popular?',
  'Für kleine Server passen 3 Reaktionen, für große eher 5 bis 10.':
    '3 reactions suit small servers, 5 to 10 suit large ones.',
  'Nötige Reaktionen': 'Reactions needed',
  'Hält eine wichtige Nachricht immer ganz unten im Kanal, auch wenn darüber weitergeschrieben wird.':
    'Keeps an important message at the very bottom of the channel, even while people keep writing.',
  'Unter dem Bilderkanal steht immer: „Bitte nur Bilder posten, reden könnt ihr in #allgemein.“':
    'The picture channel always ends with: “Please only post pictures, you can chat in #general.”',
  'Möchtest du jetzt eine Sticky Message anlegen?': 'Do you want to create a sticky message now?',
  'Es passiert erst etwas, wenn du eine Sticky Message anlegst.':
    'Nothing happens until you create a sticky message.',
  'In welchem Kanal?': 'In which channel?',
  'Yukora löscht die alte Nachricht und schickt sie unten neu. Bei einem höheren Wert passiert das seltener, das ist in belebten Kanälen angenehmer.':
    'Yukora deletes the old message and sends it again at the bottom. With a higher value this happens less often, which is nicer in busy channels.',
  'Neu senden nach so vielen Nachrichten': 'Send again after this many messages',
  'Was soll dort stehen?': 'What should it say?',
  'Halte dich kurz, die Nachricht ist immer im Blick.': 'Keep it short, the message is always in view.',
  'Mitglieder sammeln beim Schreiben Erfahrungspunkte (XP) und steigen im Level auf. Mit /rank sehen sie ihren Stand, mit /leaderboard die Bestenliste.':
    'Members earn experience points (XP) by writing and level up. With /rank they see their progress, with /leaderboard the ranking.',
  'Wer Level 10 erreicht, bekommt automatisch die Rolle „Stammgast“.':
    'Anyone who reaches level 10 automatically gets the “Regular” role.',
  Tempo: 'Speed',
  'Zwischen zwei Belohnungen liegt eine Pause, damit sich Spammen nicht lohnt.':
    'There is a pause between two rewards so that spamming does not pay off.',
  'Glückwunsch zum Aufstieg': 'Congratulations on levelling up',
  'Den Text kannst du frei ändern. {level} wird durch das neue Level ersetzt.':
    'You can change the text freely. {level} is replaced by the new level.',
  'Wähle den Kanal für die Glückwünsche.': 'Choose the channel for the congratulations.',
  'Rollen als Belohnung': 'Roles as a reward',
  'Vergib ab einem bestimmten Level automatisch eine Rolle. Das motiviert zum Mitmachen.':
    'Automatically give a role from a certain level. That motivates people to join in.',
  'Wo gibt es keine XP?': 'Where is there no XP?',
  'Schließe zum Beispiel Kanäle für Bot-Befehle oder Spam aus.':
    'For example, exclude channels for bot commands or spam.',
  'Mitglieder bekommen eigene Sprachkanäle, wenn sie sie brauchen. Ist der Kanal leer, verschwindet er wieder. Den Kanal steuern sie selbst über Buttons oder /voice.':
    'Members get their own voice channels when they need them. Once empty, the channel disappears again. They control it themselves with buttons or /voice.',
  'Alex betritt „➕ Kanal erstellen“, landet sofort in „Alex’ Kanal“ und stellt ein Limit von 4 Personen ein.':
    'Alex joins “➕ Create channel”, immediately lands in “Alex’s channel” and sets a limit of 4 people.',
  'Ein Sprachkanal als Lobby, zum Beispiel mit dem Namen „➕ Kanal erstellen“.':
    'A voice channel as a lobby, for example named “➕ Create channel”.',
  'Die Lobby': 'The lobby',
  'Wer diesen Sprachkanal betritt, bekommt einen eigenen Kanal und wird dorthin verschoben.':
    'Anyone who joins this voice channel gets their own channel and is moved there.',
  'Wähle einen Sprachkanal, der als Lobby dient.': 'Choose a voice channel to use as the lobby.',
  'Kategorie für neue Kanäle': 'Category for new channels',
  'Die neuen Kanäle': 'The new channels',
  'So startet jeder Kanal. Der Besitzer kann alles später selbst ändern.':
    'Every channel starts like this. The owner can change everything later.',
  '{user(name)} wird durch den Namen des Mitglieds ersetzt.':
    '{user(name)} is replaced by the member’s name.',
  Komfort: 'Convenience',
  'Name, Limit und Privatsphäre gelten beim nächsten Mal wieder.':
    'Name, limit and privacy apply again next time.',
  'Wer den Warteraum betritt, bittet um Einlass.': 'Anyone who joins the waiting room asks to be let in.',
  'Geht der Besitzer, übernimmt das nächste Mitglied.': 'If the owner leaves, the next member takes over.',
  'Sorgt in ausgewählten Sprachkanälen dafür, dass alle ihre Kamera anhaben. Wer sie zu lange aus lässt, wird getrennt.':
    'Makes sure everyone has their camera on in the voice channels you choose. Anyone who leaves it off for too long is disconnected.',
  'In der Lerngruppe sind alle mit Kamera dabei, niemand hört heimlich mit.':
    'In the study group everyone is on camera, nobody listens in secretly.',
  'Ein Sprachkanal, in dem Mitglieder das Recht „Video“ haben.':
    'A voice channel where members have the “Video” permission.',
  'In welchen Kanälen gilt Kamerapflicht?': 'In which channels is the camera required?',
  'Weise am besten schon im Kanalnamen darauf hin, zum Beispiel „📷 Nur mit Kamera“.':
    'Ideally mention it in the channel name, for example “📷 Camera only”.',
  'Wie lange darf die Kamera aus sein?': 'How long may the camera be off?',
  'Möglich sind 30 Sekunden bis 1 Stunde. 5 Minuten sind ein guter Anfang.':
    'Possible values are 30 seconds to 1 hour. 5 minutes is a good start.',
  'Kurze Erinnerung im Chat des Sprachkanals': 'Short reminder in the voice channel’s chat',
  'Mitglieder tragen mit /birthday set ihren Geburtstag ein, und Yukora gratuliert am richtigen Tag.':
    'Members add their birthday with /birthday set, and Yukora congratulates them on the right day.',
  'Um 9 Uhr schreibt Yukora: „🎂 Alles Gute zum Geburtstag, @Alex!“':
    'At 9 a.m. Yukora writes: “🎂 Happy birthday, @Alex!”',
  'Ein Textkanal für die Glückwünsche.': 'A text channel for the birthday wishes.',
  'Wo soll gratuliert werden?': 'Where should Yukora congratulate?',
  'Im selben Kanal kann auch eine Liste aller Geburtstage stehen. Sie bleibt immer ganz unten und aktualisiert sich von selbst.':
    'The same channel can also show a list of all birthdays. It always stays at the bottom and updates itself.',
  'Mit Knöpfen zum Durchblättern': 'With buttons to turn pages',
  'Der Glückwunsch': 'The birthday message',
  '{age} zeigt das neue Alter, wenn das Mitglied sein Geburtsjahr angegeben hat.':
    '{age} shows the new age if the member has entered their year of birth.',
  'Geburtstagsrolle und Angaben': 'Birthday role and details',
  'Eine besondere Rolle hebt das Geburtstagskind einen Tag lang hervor. Das ist optional.':
    'A special role highlights the birthday member for a day. This is optional.',
  'Wähle einen Kanal oder eine Geburtstagsrolle, sonst passiert am Geburtstag nichts.':
    'Choose a channel or a birthday role, otherwise nothing happens on the birthday.',
  'Erstelle eigene Befehle mit festen Antworten. Praktisch für alles, was ständig gefragt wird.':
    'Create your own commands with fixed replies. Handy for everything people keep asking.',
  'Jemand schreibt !regeln, und Yukora antwortet mit euren Serverregeln.':
    'Someone types !rules, and Yukora replies with your server rules.',
  'Möchtest du jetzt einen eigenen Befehl anlegen?': 'Do you want to create your own command now?',
  'Eigene Befehle kannst du jederzeit später anlegen.': 'You can create your own commands at any time later.',
  'Wie heißt der Befehl?': 'What is the command called?',
  'Mitglieder schreiben davor das Präfix aus den Einstellungen, zum Beispiel !regeln. Gib den Namen hier ohne Präfix ein.':
    'Members type the prefix from the settings in front of it, for example !rules. Enter the name here without the prefix.',
  'Erlaubt sind 1 bis 32 Zeichen: Kleinbuchstaben, Zahlen, - und _':
    'Allowed are 1 to 32 characters: lowercase letters, numbers, - and _',
  regeln: 'rules',
  'Was antwortet Yukora?': 'What does Yukora reply?',
  'Du kannst Text formatieren, Kanäle verlinken und Emojis einfügen. Auf der Seite Custom Commands geht noch mehr, zum Beispiel zufällige Antworten.':
    'You can format text, link channels and insert emojis. The Custom Commands page offers even more, for example random replies.',
  'Gib eine Antwort ein.': 'Enter a reply.',
  'Yukora reagiert von selbst, wenn ein bestimmtes Wort fällt. Anders als bei Befehlen braucht es kein Präfix.':
    'Yukora reacts by itself when a certain word is used. Unlike commands, no prefix is needed.',
  'Schreibt jemand „server ip“, antwortet Yukora mit der Adresse eures Spielservers.':
    'When someone types “server ip”, Yukora replies with the address of your game server.',
  'Möchtest du jetzt einen Trigger anlegen?': 'Do you want to create a trigger now?',
  'Es passiert erst etwas, wenn du einen Trigger anlegst.': 'Nothing happens until you create a trigger.',
  'Worauf soll Yukora achten?': 'What should Yukora look out for?',
  'Wähle ein Wort, das nicht ständig fällt, sonst wird es schnell zu viel.':
    'Choose a word that is not used all the time, otherwise it quickly becomes too much.',
  'Gib ein Wort oder einen Satz ein.': 'Enter a word or a sentence.',
  'Wort oder Satz': 'Word or sentence',
  'Wann reagieren?': 'When to react?',
  'Wenn es irgendwo in der Nachricht vorkommt': 'When it appears anywhere in the message',
  'Wenn die Nachricht damit beginnt': 'When the message starts with it',
  'Nur wenn die Nachricht genau so lautet': 'Only when the message is exactly this',
  'Die Reaktion': 'The reaction',
  'Zwischen zwei Reaktionen liegen mindestens 10 Sekunden. Auf der Trigger-Seite kannst du das ändern.':
    'There are at least 10 seconds between two reactions. You can change that on the Triggers page.',
  'Gib eine Antwort oder ein Emoji ein.': 'Enter a reply or an emoji.',
  'Mitglieder lassen sich mit /remind an etwas erinnern. Einzustellen gibt es hier nichts, es funktioniert sofort.':
    'Members can be reminded of something with /remind. There is nothing to set up here, it works right away.',
  '„Erinnere mich in 2 Stunden daran, die Pizza zu bestellen.“': '“Remind me in 2 hours to order the pizza.”',
  'Yukora schickt Nachrichten automatisch zu festen Zeiten, einmalig oder regelmäßig.':
    'Yukora sends messages automatically at fixed times, once or regularly.',
  'Jeden Freitag um 18 Uhr erinnert Yukora an den gemeinsamen Spieleabend.':
    'Every Friday at 6 p.m. Yukora reminds everyone of the game night.',
  'Ein Textkanal für die Ankündigung.': 'A text channel for the announcement.',
  'Möchtest du jetzt eine geplante Nachricht anlegen?': 'Do you want to create a scheduled message now?',
  'Es passiert erst etwas, wenn du eine Nachricht planst.': 'Nothing happens until you schedule a message.',
  'Wann und wo?': 'When and where?',
  'Einmalige Nachrichten und besondere Rhythmen kannst du später auf der Seite „Geplante Nachrichten“ anlegen.':
    'You can create one-time messages and special schedules later on the “Scheduled Messages” page.',
  'Gib eine Uhrzeit an.': 'Enter a time.',
  'Der Name ist nur für dich, damit du die Nachricht im Dashboard wiederfindest.':
    'The name is only for you, so you can find the message again in the dashboard.',
  'Gib einen Namen ein.': 'Enter a name.',
  'Meldet Neuigkeiten aus dem Netz: Twitch-Streams, YouTube-Videos, kostenlose Spiele oder Beiträge einer Webseite.':
    'Reports news from the web: Twitch streams, YouTube videos, free games or posts from a website.',
  'Geht euer Streamer live, weiß es ein paar Minuten später der ganze Server.':
    'When your streamer goes live, the whole server knows a few minutes later.',
  'Ein Textkanal für die Meldungen.': 'A text channel for the messages.',
  'Möchtest du jetzt einen Feed anlegen?': 'Do you want to create a feed now?',
  'Es passiert erst etwas, wenn du einen Feed anlegst.': 'Nothing happens until you create a feed.',
  'Die Quelle': 'The source',
  'Yukora schaut alle paar Minuten nach, ob es etwas Neues gibt.':
    'Yukora checks for something new every few minutes.',
  'Die Meldung': 'The message for new posts',
  'Ohne eigenen Text verwendet Yukora eine fertige Meldung mit Titel und Link.':
    'Without your own text, Yukora uses a ready-made message with title and link.',
  'Optional: Diese Rolle wird bei jeder Meldung angepingt.':
    'Optional: this role is pinged with every message.',
  'Eigener Text (optional)': 'Your own text (optional)',
  'Spiele und Spaßbefehle für zwischendurch, von /tictactoe über /poll bis /hug.':
    'Games and fun commands for in between, from /tictactoe and /poll to /hug.',
  'Mit /poll fragst du, welcher Film heute läuft, und alle stimmen ab.':
    'With /poll you ask which movie to watch tonight, and everyone votes.',
  'Welche Befehle sollen da sein?': 'Which commands should be available?',
  'Alle sind eingeschaltet. Schalte aus, was nicht zu deinem Server passt.':
    'All are switched on. Turn off what does not suit your server.',
  'Raids erkennen': 'Detect raids',
  'Schlägt an, wenn in kurzer Zeit sehr viele Konten beitreten.':
    'Triggers when a very large number of accounts join in a short time.',
  'innerhalb von (Sekunden)': 'within (seconds)',
  'Was soll dann passieren?': 'What should happen then?',
  'Nur Alarm (empfohlen)': 'Only alert (recommended)',
  'Dein Team bekommt eine Meldung und entscheidet selbst.':
    'Your team gets a message and decides what to do.',
  'Neue Konten stummschalten': 'Time out new accounts',
  'Neue Konten kicken': 'Kick new accounts',
  'Neue Konten bannen': 'Ban new accounts',
  'Kanal für den Alarm': 'Channel for the alert',
  'Sehr neue Konten abweisen': 'Turn away very new accounts',
  'Trifft auch echte Menschen, die Discord gerade erst entdeckt haben.':
    'This also affects real people who have only just discovered Discord.',
  'Mindestalter des Kontos (Tage)': 'Minimum account age (days)',
  Fertig: 'Done',
  'Schön, dass du da bist! Dieser Assistent geht mit dir alle Funktionen von Yukora durch. Du erfährst, was jede Funktion macht, entscheidest, ob du sie nutzen möchtest, und richtest sie gleich ein.':
    'Great to have you here! This assistant takes you through all of Yukora’s features. You learn what each feature does, decide whether you want to use it, and set it up right away.',
  'Jede Funktion wird einzeln gespeichert. Du kannst jederzeit aufhören und später weitermachen.':
    'Every feature is saved on its own. You can stop at any time and continue later.',
  'Du kannst Schritte überspringen oder in der Liste direkt zu einer Funktion springen.':
    'You can skip steps or jump straight to a feature in the list.',
  'Was schon eingerichtet ist, bleibt erhalten. Du findest den Assistenten immer im Menü unter „Allgemein“.':
    'Whatever is already set up stays as it is. You always find the assistant in the menu under “General”.',
  'Yukora kann noch keine Rollen vergeben': 'Yukora cannot assign any roles yet',
  'Die Rolle von Yukora steht ganz unten. Öffne in Discord die Servereinstellungen → Rollen und ziehe sie über die Rollen, die Yukora vergeben soll. Das brauchst du für Autorollen, Reaction Roles und Level-Belohnungen.':
    'The Yukora role is at the very bottom. In Discord, open Server Settings → Roles and drag it above the roles Yukora should assign. You need this for autoroles, reaction roles and level rewards.',
  'Los geht’s': 'Let’s go',
  'Lege fest, wer welchen Befehl in welchem Kanal nutzen darf.':
    'Decide who may use which command in which channel.',
  'Gestalte schöne Nachrichten mit Farbe und Bildern und schicke sie in einen Kanal.':
    'Design nice messages with colour and pictures and send them to a channel.',
  'Übernimm Einstellungen, wenn du vorher einen anderen Bot genutzt hast.':
    'Bring over your settings if you used a different bot before.',
  'Gib dem Bot auf deinem Server einen eigenen Auftritt (Premium Plus).':
    'Give the bot its own look on your server (Premium Plus).',
  'Höhere Limits und zusätzliche Funktionen im Überblick.':
    'Higher limits and additional features at a glance.',
  'Geschafft! Deine Einstellungen sind gespeichert und sofort aktiv. Probiere am besten gleich in Discord aus, ob alles so läuft, wie du es dir vorstellst.':
    'Done! Your settings are saved and active right away. It is best to try them out in Discord now and see if everything works the way you want.',
  'Das nutzt du': 'You are using',
  'Das ist ausgeschaltet': 'Turned off',
  Nichts: 'Nothing',
  'Was es sonst noch gibt': 'What else there is',
  'Das Limit deines Tarifs ist erreicht. Vorhandene Einträge kannst du auf der Modulseite ändern.':
    'You have reached your plan’s limit. You can change existing entries on the module page.',
  'Vorhandene Einträge: {n}. Sie bleiben unverändert.': 'Existing entries: {n}. They stay unchanged.',
  'Deine Wahl': 'Your choice',
  'Ja, jetzt anlegen': 'Yes, create one now',
  'Nein, nur das Modul einschalten': 'No, just turn on the module',
  '{v} ist ausgeschaltet': '{v} is turned off',
  'Dein Tarif erlaubt {limit} Einträge, {n} gibt es schon. Wähle weniger aus.':
    'Your plan allows {limit} entries, {n} already exist. Select fewer.',
  '{v} ist eingerichtet und aktiv': '{v} is set up and active',
  'Das hat noch nicht geklappt': 'That did not work yet',
  'Beispiel:': 'Example:',
  'Das brauchst du:': 'What you need:',
  'In deinem Tarif nicht enthalten': 'Not included in your plan',
  'Diese Funktion gehört zu Premium. Du kannst sie jetzt überspringen und später einrichten.':
    'This feature is part of Premium. You can skip it now and set it up later.',
  'Der Betreiber hat diese Funktion gerade abgeschaltet. Schau später noch einmal vorbei.':
    'The operator has currently turned off this feature. Please check back later.',
  Einrichten: 'Set up',
  'Möchtest du diese Funktion nutzen?': 'Do you want to use this feature?',
  'Ja, nutzen': 'Yes, use it',
  'Nein, ausschalten': 'No, turn it off',
  'Nein, nicht nutzen': 'No, do not use it',
  'So lassen und weiter': 'Leave as is and continue',
  'Später entscheiden': 'Decide later',
  '{module}: Schritt {n} von {total}': '{module}: step {n} of {total}',
  'Alle weiteren Einstellungen findest du später im Menü unter „{v}“.':
    'You find all other settings later in the menu under “{v}”.',
  'Speichern und aktivieren': 'Save and activate',
  'Einträge konnten nicht geladen werden': 'Entries could not be loaded',
  '{n} von {total}': '{n} of {total}',
  Einrichtungsassistent: 'Setup assistant',
  'Schritt für Schritt durch alle Funktionen. Du kannst jederzeit zurückkommen.':
    'Step by step through all features. You can come back at any time.',
  Fortschritt: 'Progress',
  'Schritte der Einrichtung': 'Setup steps',
  'Alle Schritte anzeigen': 'Show all steps',
  'Willkommen bei Yukora': 'Welcome to Yukora',
  'Alles eingerichtet': 'All set',
  'Eingaben verwerfen?': 'Discard your input?',
  'Deine Eingaben in diesem Schritt sind noch nicht gespeichert.':
    'Your input in this step has not been saved yet.',
  'Einrichtungsassistent öffnen': 'Open setup assistant',
  'Neu hier? Richte Yukora Schritt für Schritt ein': 'New here? Set up Yukora step by step',
  'Der Assistent erklärt jede Funktion und hilft dir bei allen Einstellungen.':
    'The assistant explains every feature and helps you with all settings.',
  'Einrichtung starten': 'Start setup',
  'Abgeschlossene Moderationsfälle, Notizen des Teams, Statistiken und das Audit-Log werden nach dieser Zeit automatisch gelöscht. 0 bedeutet: Sie bleiben dauerhaft gespeichert.':
    'Closed moderation cases, team notes, statistics and the audit log are deleted automatically after this time. 0 means they are kept permanently.',
  'Such dir unten aus, welche Rollen du haben möchtest.': 'Pick the roles you would like below.',
  'Umzug von einem anderen Bot': 'Moving from another bot',
  'In diesem Kanal aufräumen': 'Clean up this channel',
  'Schalte das Aufräumen ein, sonst wird nichts gelöscht.':
    'Turn on the clean-up, otherwise nothing is deleted.',
  'Neue Mitglieder im Kanal begrüßen': 'Welcome new members in the channel',
  'Alle Nachrichten sind ausgeschaltet. Schalte mindestens eine ein.':
    'All messages are turned off. Turn on at least one.',
  'Ein Textfeld ist noch leer oder zu kurz.': 'A text field is still empty or too short.',
  'Ein Text ist zu lang. Erlaubt sind höchstens {n} Zeichen.':
    'A text is too long. At most {n} characters are allowed.',
  'Eine Zahl ist zu klein. Erlaubt ist mindestens {n}.': 'A number is too small. The minimum is {n}.',
  'Eine Zahl ist zu groß. Erlaubt ist höchstens {n}.': 'A number is too large. The maximum is {n}.',
  'Eine Angabe fehlt oder ist ungültig.': 'Something is missing or invalid.',
  'Tickets: Discord-ID, Ticket-Art, deine Antwort auf die Frage beim Öffnen, Zeitpunkte, Bearbeiter und Grund des Schließens. Das Gespräch selbst speichern wir nicht. Hat der Server ein Protokoll eingerichtet, sendet der Bot es beim Schließen in den gewählten Discord-Kanal und auf Wunsch an dich.':
    'Tickets: Discord ID, ticket type, your answer to the question when opening, timestamps, who handled it and the reason for closing. We do not store the conversation itself. If the server has set up transcripts, the bot sends them to the chosen Discord channel on closing and, if enabled, to you.',
  'Automatisch schließen nach (Stunden)': 'Close automatically after (hours)',
  'Beim Schließen löscht Yukora den Ticketkanal. Ohne Protokoll ist das Gespräch dann weg.':
    'When a ticket is closed, Yukora deletes its channel. Without a transcript, the conversation is gone.',
  Darstellung: 'Display',
  'Das Team bekommt bei jedem neuen Ticket eine Benachrichtigung. Dafür muss die Rolle in Discord erwähnbar sein (Servereinstellungen → Rollen).':
    'The team is notified about every new ticket. The role must be mentionable in Discord for this (Server Settings → Roles).',
  'Dein Tarif erlaubt {max} Ticket-Arten.': 'Your plan allows {max} ticket types.',
  'Ein Knopf je Ticket-Art': 'One button per ticket type',
  'Erscheint in einem Fenster, zum Beispiel „Worum geht es?“. Leer = sofort öffnen.':
    'Shown in a pop-up, for example “What is it about?”. Empty = open right away.',
  'Erste Nachricht im Ticket': 'First message in the ticket',
  'Frage vor dem Öffnen (optional)': 'Question before opening (optional)',
  'Gelöschtes Konto': 'Deleted account',
  Geschlossen: 'Closed',
  'Gezählt ab der letzten Nachricht. 0 = nie': 'Counted from the last message. 0 = never',
  'Hier klicken Mitglieder, um ein Ticket zu öffnen.': 'Members click here to open a ticket.',
  'Hier landet jedes Gespräch als Textdatei, höchstens die neuesten {count} Nachrichten. Yukora selbst speichert den Inhalt nicht.':
    'Every conversation is saved here as a text file, up to the latest {count} messages. Yukora itself does not store the content.',
  'Im Ticket': 'Inside the ticket',
  'In Discord öffnen': 'Open in Discord',
  'Keine offenen Tickets': 'No open tickets',
  'Können keine Tickets öffnen.': "Can't open tickets.",
  'Mitglied per DM informieren': 'Notify the member by DM',
  'Mitglieder dürfen ihr eigenes Ticket schließen': 'Members may close their own ticket',
  'Mitglieder öffnen per Knopf einen privaten Kanal mit deinem Team. Beim Schließen landet das Gespräch auf Wunsch als Protokoll in einem Kanal deiner Wahl.':
    'Members open a private channel with your team at the push of a button. On closing, the conversation can be saved as a transcript in a channel of your choice.',
  'Nachricht zum Öffnen': 'Message for opening tickets',
  'Neu senden': 'Send again',
  'Noch keine geschlossenen Tickets': 'No closed tickets yet',
  'Nur im Auswahlmenü sichtbar.': 'Only visible in the select menu.',
  'Nötig, wenn die Nachricht gelöscht wurde oder nicht erscheint. Fehlende Rechte werden dann hier angezeigt.':
    "Needed if the message was deleted or doesn't appear. Missing permissions are then shown here.",
  'Offene Tickets pro Mitglied': 'Open tickets per member',
  Protokollkanal: 'Transcript channel',
  'Schickt beim Schließen den Grund und das Protokoll.':
    'Sends the reason and the transcript when the ticket is closed.',
  'Schließen und Protokoll': 'Closing and transcript',
  'Sehen nur Tickets dieser Art. Die allgemeinen Teamrollen sehen immer alle.':
    'Only see tickets of this type. The general team roles always see all of them.',
  'Sehen und bearbeiten alle Tickets. Administratoren sehen sie immer.':
    'See and handle all tickets. Administrators always see them.',
  'Teamrollen beim Öffnen erwähnen': 'Mention team roles on opening',
  Teamrollen: 'Team roles',
  'Ticket #{number} in Discord öffnen': 'Open ticket #{number} in Discord',
  'Ticket #{number} schließen': 'Close ticket #{number}',
  'Ticket #{number} schließen?': 'Close ticket #{number}?',
  'Ticket wird geschlossen': 'Ticket is being closed',
  'Ticket-Art hinzufügen': 'Add ticket type',
  'Ticket-Art {n} entfernen': 'Remove ticket type {n}',
  'Ticket-Art {n}': 'Ticket type {n}',
  'Ticket-Kanal': 'Ticket channel',
  'Unter dieser Discord-Kategorie entstehen die Tickets.': 'Tickets are created under this Discord category.',
  'Yukora legt das Protokoll ab, falls eingerichtet, und löscht den Kanal.':
    'Yukora saves the transcript, if set up, and deletes the channel.',
  'Yukora sendet sie beim Speichern in den gewählten Kanal und hält sie danach aktuell. Das Modul muss dafür eingeschaltet sein.':
    'Yukora sends it to the chosen channel when you save and keeps it up to date. The module must be turned on.',
  'Zusätzliche Teamrollen': 'Additional team roles',
  'Zwischen diesen Möglichkeiten wählen Mitglieder beim Öffnen.':
    'Members choose between these when opening a ticket.',
  'z. B. Allgemeine Frage': 'e.g. General question',
  'Allgemeine Frage': 'General question',
  'Beim Schließen wird der Ticketkanal gelöscht. Mit einem Protokollkanal, den nur dein Team sieht, bleibt das Gespräch erhalten.':
    'Closing a ticket deletes its channel. With a transcript channel that only your team can see, the conversation is kept.',
  'Brauchst du Hilfe?': 'Need help?',
  'Ein Textkanal für die Nachricht mit den Knöpfen und eine Rolle für dein Team, zum Beispiel „Support“.':
    'A text channel for the message with the buttons and a role for your team, for example “Support”.',
  'Für den Anfang reicht eine Art. Mit mehreren sieht dein Team sofort, worum es geht, zum Beispiel „Frage“ und „Beschwerde“.':
    "One type is enough to start with. With several, your team sees right away what it's about, for example “Question” and “Complaint”.",
  'Hallo {user(mention)}, beschreibe dein Anliegen. Das Team meldet sich so bald wie möglich.':
    'Hi {user(mention)}, please describe your request. The team will get back to you as soon as possible.',
  'Kim klickt auf „Allgemeine Frage“, beschreibt kurz das Problem und schreibt danach in Ruhe mit deinem Team.':
    'Kim clicks “General question”, briefly describes the problem and then chats with your team in private.',
  'Mitglieder mit diesen Rollen sehen alle Tickets und können antworten. Ohne Rolle sehen sie nur Administratoren.':
    'Members with these roles see all tickets and can reply. Without a role, only administrators see them.',
  'Mitglieder öffnen per Knopf einen privaten Kanal, den nur sie und dein Team sehen. So gehen Fragen und Beschwerden nicht im Chat unter.':
    "Members open a private channel at the push of a button that only they and your team can see. Questions and complaints don't get lost in chat.",
  'Optional, aber empfohlen.': 'Optional, but recommended.',
  'Und danach?': 'And afterwards?',
  'Welche Tickets gibt es?': 'Which tickets are there?',
  'Wer hilft?': 'Who helps?',
  'Wo öffnet man ein Ticket?': 'Where do you open a ticket?',
  'Yukora sendet diese Nachricht nach dem Speichern in den Kanal. Darunter stehen die Knöpfe.':
    'Yukora sends this message to the channel after saving. The buttons appear below it.',
  'Öffne ein Ticket. Nur du und das Team können es lesen.':
    'Open a ticket. Only you and the team can read it.',
  'Ticket aktualisiert': 'Ticket updated',
  'Private Kanäle für Fragen an dein Team, mit eigenen Ticket-Arten und Gesprächsprotokoll.':
    'Private channels for questions to your team, with your own ticket types and transcripts.',
  'Mitglieder erreichen dein Team jetzt in einem privaten Kanal.':
    'Members can now reach your team in a private channel.',
  'Öffnen per Knopf oder Auswahlmenü, auf Wunsch mit einer Frage vorab':
    'Open by button or select menu, with an optional question first',
  'Übernehmen, weitere Mitglieder dazuholen und schließen': 'Claim, add more members and close',
  'Protokoll als Textdatei in einen Kanal deiner Wahl':
    'Transcript as a text file in a channel of your choice',
  'Gewinnspiele, Quiz und Zählkanal: Discord-ID deiner Teilnahmen und Gewinne, deine Quizpunkte und wer zuletzt gezählt hat. Beendete Gewinnspiele samt Teilnahmen löschen wir nach 90 Tagen.':
    'Giveaways, quiz and counting channel: the Discord ID for your entries and wins, your quiz points and who counted last. We delete finished giveaways and their entries after 90 days.',
  'Server-Backups: Rollen, Kanäle, Kanalrechte von Rollen und Einstellungen eines Servers sowie die Discord-ID der Person, die das Backup erstellt hat. Nachrichten und Mitglieder sind nicht enthalten. Sie bleiben gespeichert, bis die Server-Administration sie löscht oder die Daten des Servers gelöscht werden.':
    "Server backups: a server's roles, channels, channel permissions of roles and settings, plus the Discord ID of the person who created the backup. Messages and members are not included. Backups are kept until the server's administrators delete them or the server's data is deleted.",
  'Sichert Rollen, Kanäle, ihre Rechte und die Einstellungen der Module. Nicht enthalten sind Nachrichten, Mitglieder, deren Rollen und die Regeln unter „Befehle & Rechte“.':
    'Backs up roles, channels, their permissions and the module settings. Messages, members, their roles and the rules under “Commands & permissions” are not included.',
  'Ist der Platz voll, ersetzt ein neues automatisches Backup das älteste automatische. Von Hand erstellte bleiben immer.':
    'When there is no room left, a new automatic backup replaces the oldest automatic one. Backups you create by hand always stay.',
  Täglich: 'Daily',
  Wöchentlich: 'Weekly',
  'Backup erstellt': 'Backup created',
  'Backup fehlgeschlagen': 'Backup failed',
  'Backup gelöscht': 'Backup deleted',
  'Backup aktualisiert': 'Backup updated',
  'Gewinnspiel aktualisiert': 'Giveaway updated',
  'Wiederherstellen und löschen dürfen nur Mitglieder mit dem Recht „Administrator“.':
    'Only members with the “Administrator” permission can restore and delete.',
  'Name des Backups': 'Backup name',
  'z. B. Vor dem Umbau': 'e.g. Before the redesign',
  'Backup erstellen': 'Create backup',
  'Der Platz ist voll. Lösche ein altes Backup, um ein neues zu erstellen.':
    'There is no room left. Delete an old backup to create a new one.',
  'Noch kein Backup': 'No backup yet',
  'Rollen: {roles} · Kanäle: {channels}': 'Roles: {roles} · Channels: {channels}',
  '{name} wiederherstellen': 'Restore {name}',
  Wiederherstellen: 'Restore',
  '{name} löschen': 'Delete {name}',
  'Backup löschen?': 'Delete backup?',
  '„{name}“ wird endgültig gelöscht. Dein Server bleibt unverändert.':
    '“{name}” will be permanently deleted. Your server stays unchanged.',
  'Wird wiederhergestellt: {done} von {total}': 'Restoring: {done} of {total}',
  'Wiederherstellung unvollständig': 'Restore incomplete',
  'Wiederhergestellt – Rollen: {roles}, Kanäle: {channels}':
    'Restored – roles: {roles}, channels: {channels}',
  'Nichts fehlt.': 'Nothing is missing.',
  'Wiederherstellung gestartet': 'Restore started',
  'Wiederherstellen fehlgeschlagen': 'Restore failed',
  '„{name}“ wiederherstellen': 'Restore “{name}”',
  'Yukora legt nur an, was fehlt. Vorhandene Rollen und Kanäle werden weder geändert noch gelöscht.':
    'Yukora only creates what is missing. Existing roles and channels are neither changed nor deleted.',
  'Fehlende Rollen ({n})': 'Missing roles ({n})',
  'Fehlende Kanäle ({n})': 'Missing channels ({n})',
  'Einige Rechte musst du selbst vergeben': 'You need to grant some permissions yourself',
  'Yukora kann nur Rechte weitergeben, die es selbst hat. Betroffen: {list}':
    'Yukora can only grant permissions it has itself. Affected: {list}',
  'Neue Kanäle sind leer, neue Rollen hat noch niemand. Einstellungen von Yukora, die auf fehlende Kanäle oder Rollen zeigen, werden automatisch angepasst.':
    'New channels are empty and nobody has the new roles yet. Yukora settings that point to missing channels or roles are adjusted automatically.',
  'Auch die Einstellungen von Yukora zurücksetzen': "Also reset Yukora's settings",
  'Überschreibt die jetzigen Moduleinstellungen mit dem Stand des Backups und ergänzt fehlende Regeln, Befehle und Feeds. Module, die damals aus waren, werden ausgeschaltet. Bei den Statistik-Kanälen löscht Yukora dann auch deren Kanäle.':
    'Overwrites the current module settings with those from the backup and adds missing rules, commands and feeds. Modules that were off back then are turned off. For stats channels, Yukora then also deletes their channels.',
  'Mitglieder zählen gemeinsam hoch: 1, 2, 3 und so weiter. Yukora prüft jede Zahl und merkt sich den Rekord.':
    'Members count up together: 1, 2, 3 and so on. Yukora checks every number and remembers the record.',
  'Ändern kannst du ihn in Discord mit /counting set.': 'You can change it in Discord with /counting set.',
  'Letzte Zahl': 'Last number',
  Rekord: 'Record',
  'Kanal zum Zählen': 'Counting channel',
  'Nimm einen eigenen Kanal. Dort gibt es keine XP, Trigger und Sticky Messages. Yukora braucht das Recht „Reaktionen hinzufügen“.':
    'Use a separate channel. There are no XP, triggers or sticky messages in it. Yukora needs the “Add Reactions” permission.',
  'Bei einem Fehler von vorn': 'Start over after a mistake',
  'Nach einer falschen Zahl geht es wieder bei 1 los.': 'After a wrong number, counting starts again at 1.',
  'Mehrmals hintereinander erlauben': 'Allow counting several times in a row',
  'Sonst muss nach jeder Zahl erst jemand anderes weiterzählen.':
    'Otherwise someone else has to count after each number.',
  'Nur Zahlen erlauben': 'Allow numbers only',
  'Löscht alle anderen Nachrichten in diesem Kanal.': 'Deletes all other messages in this channel.',
  'Mit /quiz start stellt Yukora Fragen mit Antwortknöpfen. Richtige Antworten geben einen Punkt, die schnellste gibt zwei.':
    'With /quiz start, Yukora asks questions with answer buttons. Correct answers give one point, the fastest gives two.',
  Ablauf: 'How it works',
  'Zeit zum Antworten (Sekunden)': 'Time to answer (seconds)',
  'Leer = überall.': 'Empty = everywhere.',
  'Mitgelieferte Fragen verwenden': 'Use the included questions',
  '60 Fragen zu Natur, Technik, Geografie und Kultur, passend zur Bot-Sprache.':
    "60 questions about nature, technology, geography and culture, in the bot's language.",
  'Ohne mitgelieferte Fragen brauchst du mindestens eine eigene.':
    'Without the included questions you need at least one of your own.',
  'Eigene Fragen': 'Your own questions',
  'Markiere jeweils die richtige Antwort. Die Reihenfolge mischt Yukora.':
    'Mark the correct answer for each question. Yukora shuffles the order.',
  'Frage {n}': 'Question {n}',
  Fragetext: 'Question text',
  'Frage {n} entfernen': 'Remove question {n}',
  'Frage hinzufügen': 'Add question',
  'Antwort {i} von Frage {n} ist richtig': 'Answer {i} of question {n} is correct',
  'Antwort {i}': 'Answer {i}',
  'Antwort {i} von Frage {n}': 'Answer {i} of question {n}',
  'Antwort {i} von Frage {n} entfernen': 'Remove answer {i} of question {n}',
  'Antwort hinzufügen': 'Add answer',
  'Bestenliste geleert': 'Leaderboard cleared',
  'Aktion fehlgeschlagen': 'Action failed',
  Bestenliste: 'Leaderboard',
  'Noch keine Punkte': 'No points yet',
  '{points} Punkte · {correct} richtig': '{points} points · {correct} correct',
  'Bestenliste leeren?': 'Clear leaderboard?',
  'Alle Quizpunkte dieses Servers werden gelöscht. Das lässt sich nicht rückgängig machen.':
    'All quiz points on this server will be deleted. This cannot be undone.',
  'Mitglieder nehmen per Knopf teil, Yukora lost zum gewählten Zeitpunkt aus und gibt das Ergebnis bekannt.':
    'Members enter with a button. Yukora draws the winners at the chosen time and announces the result.',
  'Rollen, die Gewinnspiele starten dürfen': 'Roles that can start giveaways',
  'Wer den Server verwalten darf, kann es immer.': 'Anyone who can manage the server always can.',
  'Gewinner per DM benachrichtigen': 'Notify winners by DM',
  'Zusätzlich zur Erwähnung im Kanal.': 'In addition to the mention in the channel.',
  'Gewinnspiel beendet': 'Giveaway ended',
  'Neu ausgelost': 'New winner drawn',
  'Gewinnspiel abgebrochen': 'Giveaway cancelled',
  'Deine Gewinnspiele': 'Your giveaways',
  'Beendete Gewinnspiele samt Teilnahmen löscht Yukora nach 90 Tagen.':
    'Yukora deletes finished giveaways and their entries after 90 days.',
  'Neues Gewinnspiel': 'New giveaway',
  'Noch keine Gewinnspiele': 'No giveaways yet',
  'Starte eines hier oder in Discord mit /giveaway start.':
    'Start one here or in Discord with /giveaway start.',
  Läuft: 'Running',
  Beendet: 'Ended',
  Abgebrochen: 'Cancelled',
  'Teilnahmen: {n}': 'Entries: {n}',
  'Plätze: {n}': 'Winners: {n}',
  'Endet am {date}': 'Ends on {date}',
  'Gewonnen:': 'Winners:',
  '{name} in Discord öffnen': 'Open {name} in Discord',
  '{name} jetzt auslosen': 'Draw winners for {name} now',
  'Jetzt auslosen': 'Draw now',
  '{name} abbrechen': 'Cancel {name}',
  '{name}: neu auslosen': '{name}: reroll',
  'Neu auslosen': 'Reroll',
  'Jetzt auslosen?': 'Draw now?',
  'Eine weitere Person auslosen?': 'Draw one more winner?',
  'Gewinnspiel abbrechen?': 'Cancel giveaway?',
  'Das Gewinnspiel endet sofort und das Ergebnis erscheint in Discord.':
    'The giveaway ends immediately and the result is posted in Discord.',
  'Wer schon gewonnen hat, wird nicht noch einmal gezogen. Yukora gibt das Ergebnis im Kanal bekannt.':
    "Previous winners won't be drawn again. Yukora announces the result in the channel.",
  'Es wird niemand ausgelost. Das lässt sich nicht rückgängig machen.':
    'No winner will be drawn. This cannot be undone.',
  Auslosen: 'Draw',
  'Gewinnspiel beenden': 'Cancel giveaway',
  'Gewinnspiel gestartet': 'Giveaway started',
  'Starten fehlgeschlagen': 'Could not start',
  Starten: 'Start',
  'z. B. 1 Monat Discord Nitro': 'e.g. 1 month of Discord Nitro',
  'Möglich sind 1 Minute bis 60 Tage.': 'Between 1 minute and 60 days.',
  'Anzahl der Gewinner': 'Number of winners',
  'Beschreibung (optional)': 'Description (optional)',
  'Nur mit dieser Rolle (optional)': 'Only with this role (optional)',
  Mindestlevel: 'Minimum level',
  '0 = egal. Braucht das Modul „Levels & XP“.': '0 = any. Requires the “Levels & XP” module.',
  'Alle Mitglieder': 'All members',
  '👥 Mitglieder: {count}': '👥 Members: {count}',
  'Mitglieder ohne Bots': 'Members without bots',
  '🧑 Menschen: {count}': '🧑 Humans: {count}',
  'Gerade online (ungefähr)': 'Online now (approximate)',
  'Mitglieder mit einer Rolle': 'Members with a role',
  'In Sprachkanälen': 'In voice channels',
  '🔊 Im Voice: {count}': '🔊 In voice: {count}',
  'Server-Boosts': 'Server boosts',
  '💬 Kanäle: {count}': '💬 Channels: {count}',
  '🏷️ Rollen: {count}': '🏷️ Roles: {count}',
  'Zähler {n}': 'Counter {n}',
  'Was wird gezählt?': 'What is counted?',
  'Zähler {n} entfernen': 'Remove counter {n}',
  'So sieht es aus:': 'This is how it looks:',
  'Zähler hinzufügen': 'Add counter',
  'Kanäle sind auf dem neuesten Stand': 'Channels are up to date',
  'Aktualisieren fehlgeschlagen': 'Update failed',
  'Sprachkanäle, deren Name eine Zahl anzeigt, zum Beispiel „Mitglieder: 1.234“. Beitreten kann dort niemand.':
    'Voice channels whose name shows a number, for example “Members: 1,234”. Nobody can join them.',
  Zähler: 'Counters',
  'Yukora legt die Kanäle beim Speichern an und erneuert die Zahlen etwa alle 10 Minuten, öfter erlaubt Discord nicht. Entfernst du einen Zähler oder schaltest das Modul aus, löscht Yukora den zugehörigen Kanal.':
    "Yukora creates the channels when you save and refreshes the numbers about every 10 minutes, because Discord doesn't allow more. If you remove a counter or turn the module off, Yukora deletes its channel.",
  'Discord-Kategorie': 'Discord category',
  'Leer = ganz oben ohne Kategorie. Yukora braucht dort „Kanäle verwalten“.':
    'Empty = at the top without a category. Yukora needs “Manage Channels” there.',
  'Jetzt aktualisieren': 'Update now',
  'Nötig, wenn du einen Kanal von Hand gelöscht hast oder keiner erscheint. Fehlende Rechte werden dann hier angezeigt.':
    'Needed if you deleted a channel yourself or none appears. Missing permissions are then shown here.',
  'Verlose etwas auf deinem Server: Mitglieder nehmen per Knopf teil, Yukora lost fair und zufällig aus.':
    'Give something away on your server: members enter with a button, and Yukora draws winners fairly at random.',
  'Du verlost ein Spiel. Nach drei Tagen zieht Yukora von selbst zwei Gewinner.':
    'You give away a game. After three days, Yukora draws two winners on its own.',
  'Wer darf Gewinnspiele starten?': 'Who can start giveaways?',
  'Wer den Server verwalten darf, kann es immer. Danach startest du dein erstes Gewinnspiel in Discord mit /giveaway start oder auf der Gewinnspiel-Seite.':
    'Anyone who can manage the server always can. After that, start your first giveaway in Discord with /giveaway start or on the giveaways page.',
  'Weitere Rollen (optional)': 'More roles (optional)',
  'Ein Kanal, in dem alle gemeinsam hochzählen. Yukora prüft jede Zahl und merkt sich den Rekord.':
    'A channel where everyone counts up together. Yukora checks every number and remembers the record.',
  'Alex schreibt 41, Kim schreibt 42. Schreibt jemand 44, geht es wieder bei 1 los.':
    'Alex writes 41, Kim writes 42. If someone writes 44, counting starts again at 1.',
  'Ein eigener Textkanal, zum Beispiel „zählen“.': 'A separate text channel, for example “counting”.',
  'Wo wird gezählt?': 'Where do you count?',
  'Nimm einen eigenen Kanal, denn normale Gespräche stören das Zählen.':
    'Use a separate channel, because normal conversations get in the way of counting.',
  'Welche Regeln gelten?': 'Which rules apply?',
  'Die Vorgaben passen für die meisten Server.': 'The defaults suit most servers.',
  'Fragerunden mit Antwortknöpfen, Punkten und Bestenliste. 60 Fragen sind schon dabei.':
    'Quiz rounds with answer buttons, points and a leaderboard. 60 questions are already included.',
  'Du schreibst /quiz start und alle im Kanal raten mit, bis die Zeit um ist.':
    'You type /quiz start and everyone in the channel can guess until time is up.',
  'Wie läuft das Quiz?': 'How does the quiz work?',
  'Eigene Fragen fügst du später auf der Quiz-Seite hinzu.':
    'You can add your own questions later on the quiz page.',
  'Zeigt Zahlen wie deine Mitgliederzahl als Kanalname ganz oben in der Kanalliste.':
    'Shows numbers such as your member count as a channel name at the top of the channel list.',
  'Alle sehen auf einen Blick „Mitglieder: 1.234“, und die Zahl erneuert sich von selbst.':
    'Everyone sees “Members: 1,234” at a glance, and the number updates itself.',
  'Yukora braucht das Recht „Kanäle verwalten“. Die Kanäle legt es selbst an.':
    'Yukora needs the “Manage Channels” permission. It creates the channels itself.',
  'Was soll gezählt werden?': 'What should be counted?',
  '{count} wird durch die Zahl ersetzt. Aktualisiert wird etwa alle 10 Minuten.':
    '{count} is replaced by the number. It updates about every 10 minutes.',
  'Füge mindestens einen Zähler hinzu.': 'Add at least one counter.',
  'Wo sollen die Kanäle stehen?': 'Where should the channels go?',
  'Ohne Kategorie erscheinen sie ganz oben. Du kannst sie in Discord frei verschieben.':
    'Without a category they appear at the top. You can move them freely in Discord.',
  'Discord-Kategorie (optional)': 'Discord category (optional)',
  'Sichert Rollen, Kanäle, ihre Rechte und die Einstellungen von Yukora. Nachrichten sind nicht enthalten.':
    "Backs up roles, channels, their permissions and Yukora's settings. Messages are not included.",
  'Jemand löscht versehentlich eine ganze Kategorie. Mit dem Backup legt Yukora die Kanäle neu an.':
    'Someone deletes a whole category by accident. With the backup, Yukora creates the channels again.',
  'Automatisch sichern?': 'Back up automatically?',
  'Von Hand erstellst du Backups jederzeit auf der Seite „Server-Backup“.':
    'You can create backups by hand at any time on the “Server backup” page.',
  'Automatische Backups gibt es ab Premium': 'Automatic backups are available from Premium',
  'Erstelle dein erstes Backup nach der Einrichtung einfach von Hand.':
    'Simply create your first backup by hand after setup.',
  'Nur von Hand': 'By hand only',
  'Teilnahme per Knopf, Bedingungen wie Rolle oder Mindestlevel, automatische Auslosung und Neuauslosung.':
    'Enter with a button, requirements such as a role or minimum level, automatic draws and rerolls.',
  'Zählkanal & Quiz': 'Counting & quiz',
  'Gemeinsam hochzählen und Fragerunden mit Punkten, Bestenliste und eigenen Fragen.':
    'Count up together and play quiz rounds with points, a leaderboard and your own questions.',
  'Mitgliederzahl, Boosts und mehr als Kanalname, der sich von selbst aktualisiert.':
    'Member count, boosts and more as a channel name that updates itself.',
  'Rollen, Kanäle und Einstellungen sichern und Fehlendes wieder anlegen, ohne Vorhandenes anzutasten.':
    'Back up roles, channels and settings, and recreate what is missing without touching what exists.',
  'Gewinnspiele, Quiz und Server-Backup': 'Giveaways, quiz and server backup',
  'Vier neue Bereiche für deine Community und ein Sicherheitsnetz für deinen Server.':
    'Four new areas for your community and a safety net for your server.',
  'Gewinnspiele mit automatischer Auslosung und Neuauslosung': 'Giveaways with automatic draws and rerolls',
  'Zählkanal mit Rekord und Quiz mit eigenen Fragen':
    'Counting channel with a record and a quiz with your own questions',
  'Statistik-Kanäle zeigen deine Mitgliederzahl in der Kanalliste':
    'Stats channels show your member count in the channel list',
  'Backups von Rollen, Kanälen und Einstellungen wiederherstellen':
    'Restore backups of roles, channels and settings',
  Stand: 'Current count',
  'Eintrag {n} ist zu lang. Erlaubt sind {max} Zeichen.':
    'Entry {n} is too long. The limit is {max} characters.',
  'Nur PNG, JPEG oder WebP': 'PNG, JPEG or WebP only',
  'Bild zu groß (max. 10 MB)': 'Image too large (max. 10 MB)',
  'Bild konnte nicht geladen werden': 'Image could not be loaded',
  'Vorschau der Rangkarte': 'Rank card preview',
  'Vorschau der Willkommenskarte': 'Welcome card preview',
  'Bild gespeichert': 'Image saved',
  'Bild nicht gespeichert': 'Image not saved',
  'Bild entfernt': 'Image removed',
  'Bild nicht entfernt': 'Image not removed',
  Hintergrund: 'Background',
  'Eigenes Bild (Premium)': 'Your own image (Premium)',
  'Mit Premium lädst du ein eigenes Hintergrundbild hoch.':
    'With Premium you can upload your own background image.',
  'Lade ein Bild hoch. Bis dahin gilt die Vorlage „Polarlicht“.':
    'Upload an image. Until then the “Northern lights” design is used.',
  'Lädt …': 'Loading …',
  'Bild hochladen': 'Upload image',
  'Bild entfernen': 'Remove image',
  'Am besten {width} × {height} Pixel. Andere Größen schneiden wir mittig zu. Das Bild gilt sofort.':
    '{width} × {height} pixels works best. Other sizes are cropped from the centre. The image takes effect immediately.',
  Akzentfarbe: 'Accent colour',
  'Farbe der Vorlage nutzen': "Use the design's colour",
  'Zeile unter dem Namen': 'Line below the name',
  '{name} pro Tag': '{name} per day',
  'Noch keine Daten.': 'No data yet.',
  'Gelöschte Kanäle': 'Deleted channels',
  '{n} Std.': '{n} hrs',
  '{day}, {h}:00 Uhr: {n} Nachrichten': '{day}, {h}:00: {n} messages',
  'Je kräftiger die Farbe, desto mehr Nachrichten.': 'The stronger the colour, the more messages.',
  'Nachrichten nach Wochentag und Uhrzeit': 'Messages by weekday and time',
  'Alle Zahlen als Tabelle': 'All figures as a table',
  Austritte: 'Leaves',
  'Sprachzeit (Min.)': 'Voice time (min)',
  'Server-Statistiken': 'Server statistics',
  'Wachstum, Aktivität und beliebte Kanäle. Gespeichert werden nur Summen, keine Nachrichteninhalte und keine Personen.':
    'Growth, activity and popular channels. Only totals are stored, no message content and no individuals.',
  Zeitraum: 'Period',
  '{n} Tage': '{n} days',
  'Statistiken konnten nicht geladen werden': 'Statistics could not be loaded',
  'Dein Tarif zeigt die letzten {n} Tage.': 'Your plan shows the last {n} days.',
  'Längere Zeiträume mit Premium': 'Longer periods with Premium',
  'Noch keine Statistiken': 'No statistics yet',
  'Yukora zählt ab jetzt mit. Schau morgen wieder vorbei.':
    'Yukora is counting from now on. Check back tomorrow.',
  Wachstum: 'Growth',
  '{joins} Beitritte, {leaves} Austritte': '{joins} joins, {leaves} leaves',
  'Im Schnitt {n} pro Tag': '{n} per day on average',
  Sprachzeit: 'Voice time',
  'Alle Mitglieder zusammen': 'All members combined',
  'Mitgliederzahl pro Tag': 'Member count per day',
  'Beitritte und Austritte': 'Joins and leaves',
  'Beitritte und Austritte pro Tag': 'Joins and leaves per day',
  'Stunden aller Mitglieder zusammen': 'Hours of all members combined',
  'Stunden in Sprachkanälen': 'Hours in voice channels',
  'Beliebte Textkanäle': 'Popular text channels',
  'Nach Nachrichten': 'By messages',
  'Beliebte Sprachkanäle': 'Popular voice channels',
  'Nach gemeinsamer Zeit': 'By combined time',
  'Wann ist am meisten los?': 'When is it busiest?',
  'Zeitzone: {v}': 'Time zone: {v}',
  Rangkarte: 'Rank card',
  'So sieht die Antwort auf /rank aus.': 'This is what the reply to /rank looks like.',
  'Rang als Bild zeigen': 'Show rank as an image',
  'Aus = Antwort als Text. Yukora braucht im Kanal das Recht „Dateien anhängen“.':
    'Off = text reply. Yukora needs the “Attach Files” permission in the channel.',
  'Suche beendet': 'Search ended',
  'Nicht beendet': 'Not ended',
  'Offene Suchen': 'Open searches',
  'Gerade sucht niemand': 'Nobody is searching right now',
  'Mitglieder starten eine Suche in Discord mit /lfg.': 'Members start a search in Discord with /lfg.',
  '{n} von {slots} dabei': '{n} of {slots} joined',
  '{name} beenden': 'End {name}',
  'Mit /lfg nennen Mitglieder ein Spiel und die Größe der Gruppe. Andere treten per Knopf bei, und Yukora legt gleich einen Sprachkanal an.':
    'With /lfg, members name a game and the group size. Others join with a button, and Yukora creates a voice channel right away.',
  'Kanal für Suchen': 'Channel for searches',
  'Leer = dort, wo jemand den Befehl benutzt.': 'Empty = wherever someone uses the command.',
  'Höchstens einmal in 10 Minuten, damit es nicht nervt.':
    "At most once every 10 minutes, so it doesn't get annoying.",
  'So lange bleibt eine Suche offen': 'How long a search stays open',
  'Spiele als Vorschläge': 'Suggested games',
  'Ein Spiel pro Zeile. Andere Spiele bleiben trotzdem möglich.':
    'One game per line. Other games are still possible.',
  Sprachkanal: 'Voice channel',
  'Zu jeder Suche einen Sprachkanal anlegen': 'Create a voice channel for every search',
  'Er verschwindet, sobald die Suche beendet und der Kanal leer ist.':
    'It disappears once the search has ended and the channel is empty.',
  'Nur für die Gruppe': 'Group only',
  'Andere sehen den Kanal, können aber nicht beitreten.': "Others can see the channel but can't join.",
  'Kategorie der Sprachkanäle': 'Voice channel category',
  'Leer = dieselbe Kategorie wie die Suche.': 'Empty = same category as the search.',
  'Frage gestellt, aber ohne Thread': 'Question posted, but without a thread',
  'Yukora fehlt das Recht „Öffentliche Threads erstellen“.':
    'Yukora is missing the “Create Public Threads” permission.',
  'Frage gestellt': 'Question posted',
  'Frage nicht gestellt': 'Question not posted',
  'Zuletzt gestellt': 'Last question',
  'Jetzt eine Frage stellen': 'Post a question now',
  'Noch keine Frage gestellt.': 'No question posted yet.',
  'Schalte das Modul ein und speichere einen Kanal, dann kannst du sofort eine Frage stellen.':
    'Turn on the module and save a channel, then you can post a question right away.',
  'Yukora stellt jeden Tag eine Frage und bringt so Gespräche in Gang. Bis alle dran waren, wiederholt sich keine.':
    'Yukora asks a question every day to get conversations going. None repeats until all have been used.',
  'Zeit und Ort': 'Time and place',
  'Thread zu jeder Frage öffnen': 'Open a thread for every question',
  'Die Antworten sammeln sich dort, und der Kanal bleibt übersichtlich.':
    'Answers collect there and the channel stays tidy.',
  Fragen: 'Questions',
  '100 Fragen auf Deutsch und Englisch, passend zur Bot-Sprache.':
    '100 questions in German and English, matching the bot language.',
  'Eine Frage pro Zeile.': 'One question per line.',
  'Welches Spiel spielst du gerade?': 'Which game are you playing right now?',
  'Willkommenskarte anhängen': 'Attach a welcome card',
  'Ein Bild mit Profilbild und Name. Das Aussehen stellst du unten ein.':
    'An image with avatar and name. Set its look below.',
  Willkommenskarte: 'Welcome card',
  'Gilt für alle Begrüßungen mit Karte. Yukora braucht dort das Recht „Dateien anhängen“.':
    'Applies to all greetings with a card. Yukora needs the “Attach Files” permission there.',
  'Ein Bild mit Profilbild und Name. Das Aussehen änderst du später auf der Seite Welcome.':
    'An image with avatar and name. You can change its look later on the Welcome page.',
  'Mitglieder suchen mit /lfg Mitspieler. Andere treten per Knopf bei, und Yukora legt gleich einen passenden Sprachkanal an.':
    'Members look for players with /lfg. Others join with a button, and Yukora creates a matching voice channel right away.',
  'Kim schreibt /lfg für Minecraft mit 4 Plätzen. Ist die Gruppe voll, ruft Yukora alle zusammen.':
    'Kim uses /lfg for Minecraft with 4 slots. When the group is full, Yukora calls everyone together.',
  'Für die Sprachkanäle braucht Yukora das Recht „Kanäle verwalten“.':
    'Yukora needs the “Manage Channels” permission for the voice channels.',
  'Wo erscheinen die Suchen?': 'Where should searches appear?',
  'Ein eigener Kanal hält die Suchen zusammen. Ohne Auswahl erscheinen sie dort, wo jemand /lfg benutzt.':
    'A dedicated channel keeps searches together. Without one, they appear wherever someone uses /lfg.',
  'Welche Spiele spielt ihr?': 'Which games do you play?',
  'Yukora schlägt sie beim Tippen vor. Du kannst diesen Schritt auch überspringen.':
    'Yukora suggests them while typing. You can also skip this step.',
  'Soll es einen Sprachkanal geben?': 'Should there be a voice channel?',
  'Yukora stellt jeden Tag eine Frage und bringt so Gespräche in Gang. 100 Fragen sind schon dabei.':
    'Yukora asks a question every day to get conversations going. 100 questions are included.',
  'Um 12 Uhr fragt Yukora: „Welchen Film kannst du immer wieder schauen?“':
    'At 12 noon Yukora asks: “Which film can you watch again and again?”',
  'Ein Textkanal, in dem alle schreiben dürfen.': 'A text channel where everyone can write.',
  'Wann und wo kommt die Frage?': 'When and where is the question posted?',
  'Die Uhrzeit gilt in der Zeitzone deines Servers.': "The time is in your server's time zone.",
  'Welche Fragen?': 'Which questions?',
  'Bis alle Fragen dran waren, wiederholt sich keine.': 'No question repeats until all have been used.',
  'Mitspielersuche aktualisiert': 'Player search updated',
  'Rang- und Willkommenskarten': 'Rank and welcome cards',
  'Bilder mit Profilbild und Fortschrittsbalken in mehreren Designs. Mit Premium auch auf deinem eigenen Hintergrund.':
    'Images with avatar and progress bar in several designs. With Premium also on your own background.',
  'Spiel und Plätze angeben, andere treten per Knopf bei. Der passende Sprachkanal entsteht von selbst.':
    'Name a game and the slots, others join with a button. The matching voice channel is created automatically.',
  'Jeden Tag eine Frage zur Wunschzeit, aus 100 mitgelieferten oder deinen eigenen, auf Wunsch mit Thread.':
    'A question every day at the time you choose, from 100 built-in ones or your own, with a thread if you like.',
  'Diagramme zu Wachstum, Aktivität und beliebten Kanälen. Nur Summen, keine Nachrichteninhalte.':
    'Charts on growth, activity and popular channels. Totals only, no message content.',
  'Karten, Statistiken und Mitspielersuche': 'Cards, statistics and player search',
  'Vier Neuerungen, die Leben in deinen Server bringen und zeigen, was dort los ist.':
    "Four additions that liven up your server and show what's going on there.",
  'Rang- und Willkommenskarten als Bild, mit Premium auf eigenem Hintergrund':
    'Rank and welcome cards as images, with Premium on your own background',
  'Server-Statistiken mit Diagrammen zu Wachstum, Aktivität und Kanälen':
    'Server statistics with charts on growth, activity and channels',
  'Mitspielersuche mit /lfg und eigenem Sprachkanal': 'Player search with /lfg and its own voice channel',
  'Frage des Tages aus 100 mitgelieferten oder eigenen Fragen':
    'Question of the day from 100 built-in questions or your own',
  'Mitspielersuche: Spiel, dein Text dazu und die Discord-IDs der Gruppe. Beendete Suchen löschen wir nach 7 Tagen.':
    "Player search: the game, your text and the group's Discord IDs. We delete ended searches after 7 days.",
  'Rang- und Willkommenskarten: Dein Profilbild und Name werden zum Zeichnen des Bildes kurz geladen, aber nicht gespeichert. Hintergrundbilder, die ein Server hochlädt, bleiben bis zum Entfernen gespeichert.':
    'Rank and welcome cards: your avatar and name are loaded briefly to draw the image but not stored. Background images uploaded by a server stay stored until removed.',
};
