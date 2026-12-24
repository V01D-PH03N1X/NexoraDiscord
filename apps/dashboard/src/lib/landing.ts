import {
  Archive,
  Bell,
  Brain,
  Cake,
  Camera,
  ChartLine,
  ChartNoAxesColumn,
  Gamepad2,
  IdCard,
  MessageCircleQuestion,
  Eraser,
  Gavel,
  Gift,
  Import,
  Languages,
  LifeBuoy,
  type LucideIcon,
  MessagesSquare,
  Mic,
  PartyPopper,
  ScrollText,
  ShieldAlert,
  Smile,
  Tags,
  TrendingUp,
  Zap,
} from 'lucide-react';

/** Inhalte der Startseite. Texte sind Katalogschlüssel; Englisch steht in i18n/en/dashboard.ts. */
export interface LandingFeature {
  icon: LucideIcon;
  title: string;
  text: string;
  badge?: 'Neu' | 'Premium';
}

export const LANDING_FEATURES: { title: string; items: LandingFeature[] }[] = [
  {
    title: 'Sicherheit & Ordnung',
    items: [
      {
        icon: Gavel,
        title: 'Moderation',
        text: 'Ban, Kick, Timeout, Warnungen mit Fall-IDs, Notizen, Eskalationsstufen und Modlog.',
      },
      {
        icon: ShieldAlert,
        title: 'Automod',
        text: 'Spam, Links, Einladungen, Wortfilter, Caps, Zalgo, Raid-Schutz und eigene Regex-Regeln.',
      },
      {
        icon: ScrollText,
        title: 'Logging',
        text: 'Über 30 Server-Ereignisse, verteilt auf mehrere Log-Kanäle mit eigener Auswahl.',
      },
      {
        icon: Eraser,
        title: 'AutoPurge',
        text: 'Löscht alte Nachrichten pro Kanal von selbst – nach 1 Minute bis 13 Tagen. Angepinntes bleibt auf Wunsch stehen.',
        badge: 'Premium',
      },
      {
        icon: Camera,
        title: 'CamOnly-Kanäle',
        text: 'Sprachkanäle nur mit Kamera: Wer sie zu lange auslässt, wird erinnert und dann getrennt.',
        badge: 'Neu',
      },
      {
        icon: Smile,
        title: 'Reaction Roles',
        text: 'Rollen per Reaktion, Button oder Auswahlmenü – mit Modi wie Unique, Verify und Binding.',
      },
    ],
  },
  {
    title: 'Community & Spaß',
    items: [
      {
        icon: MessagesSquare,
        title: 'Welcome & Farewell',
        text: 'Begrüßungen, DMs, Abschiede und Bann-Ankündigungen mit Embed-Builder.',
      },
      {
        icon: LifeBuoy,
        title: 'Tickets',
        text: 'Private Kanäle für Fragen an dein Team, mit eigenen Ticket-Arten und Gesprächsprotokoll.',
        badge: 'Neu',
      },
      {
        icon: Gift,
        title: 'Gewinnspiele',
        text: 'Teilnahme per Knopf, Bedingungen wie Rolle oder Mindestlevel, automatische Auslosung und Neuauslosung.',
        badge: 'Neu',
      },
      {
        icon: Brain,
        title: 'Zählkanal & Quiz',
        text: 'Gemeinsam hochzählen und Fragerunden mit Punkten, Bestenliste und eigenen Fragen.',
        badge: 'Neu',
      },
      {
        icon: IdCard,
        title: 'Rang- und Willkommenskarten',
        text: 'Bilder mit Profilbild und Fortschrittsbalken in mehreren Designs. Mit Premium auch auf deinem eigenen Hintergrund.',
        badge: 'Neu',
      },
      {
        icon: Gamepad2,
        title: 'Mitspielersuche',
        text: 'Spiel und Plätze angeben, andere treten per Knopf bei. Der passende Sprachkanal entsteht von selbst.',
        badge: 'Neu',
      },
      {
        icon: MessageCircleQuestion,
        title: 'Frage des Tages',
        text: 'Jeden Tag eine Frage zur Wunschzeit, aus 100 mitgelieferten oder deinen eigenen, auf Wunsch mit Thread.',
        badge: 'Neu',
      },
      {
        icon: ChartNoAxesColumn,
        title: 'Statistik-Kanäle',
        text: 'Mitgliederzahl, Boosts und mehr als Kanalname, der sich von selbst aktualisiert.',
        badge: 'Neu',
      },
      {
        icon: TrendingUp,
        title: 'Levels & Community',
        text: 'XP, Rollenbelohnungen, Suggestions, Starboard und Sticky Messages.',
      },
      {
        icon: Mic,
        title: 'Temp Voice',
        text: 'Eigene Sprachkanäle auf Knopfdruck: umbenennen, sperren, einladen und ein Warteraum mit Beitrittsanfragen.',
      },
      {
        icon: Cake,
        title: 'Geburtstage',
        text: 'Gratulation zur Wunschzeit in der eigenen Zeitzone, dazu eine Geburtstagsrolle für 24 Stunden.',
      },
      {
        icon: PartyPopper,
        title: 'Spiele & Spaß',
        text: 'Tic-Tac-Toe, Slots, Schere-Stein-Papier, Umarmungen, Witze und viele weitere Befehle.',
        badge: 'Neu',
      },
      {
        icon: Bell,
        title: 'Feeds',
        text: 'Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele-Aktionen.',
      },
    ],
  },
  {
    title: 'Automatisierung & Einrichtung',
    items: [
      {
        icon: Tags,
        title: 'Custom Commands',
        text: 'Eigene Befehle und Tags mit TagScript: Variablen, Bedingungen, Zufall und Rollenaktionen.',
      },
      {
        icon: Zap,
        title: 'Trigger & Zeitpläne',
        text: 'Automatische Antworten, Reaktionen und Cron-basierte Ankündigungen.',
      },
      {
        icon: Archive,
        title: 'Server-Backup',
        text: 'Rollen, Kanäle und Einstellungen sichern und Fehlendes wieder anlegen, ohne Vorhandenes anzutasten.',
        badge: 'Neu',
      },
      {
        icon: ChartLine,
        title: 'Server-Statistiken',
        text: 'Diagramme zu Wachstum, Aktivität und beliebten Kanälen. Nur Summen, keine Nachrichteninhalte.',
        badge: 'Neu',
      },
      {
        icon: Import,
        title: 'Umzugsassistent',
        text: 'Hilft beim Wechsel von einem anderen Bot: Reaction Roles, Tags, Level und Logging übernehmen.',
        badge: 'Neu',
      },
    ],
  },
];

export interface LandingUpdate {
  /** ISO-Datum der Veröffentlichung */
  date: string;
  icon: LucideIcon | 'logo';
  title: string;
  text: string;
  points?: string[];
}

/** Neueste zuerst. Für ein neues Update hier einen Eintrag ergänzen und die Texte übersetzen. */
export const LANDING_UPDATES: LandingUpdate[] = [
  {
    date: '2026-12-24',
    icon: IdCard,
    title: 'Karten, Statistiken und Mitspielersuche',
    text: 'Vier Neuerungen, die Leben in deinen Server bringen und zeigen, was dort los ist.',
    points: [
      'Rang- und Willkommenskarten als Bild, mit Premium auf eigenem Hintergrund',
      'Server-Statistiken mit Diagrammen zu Wachstum, Aktivität und Kanälen',
      'Mitspielersuche mit /lfg und eigenem Sprachkanal',
      'Frage des Tages aus 100 mitgelieferten oder eigenen Fragen',
    ],
  },
  {
    date: '2026-12-24',
    icon: Gift,
    title: 'Gewinnspiele, Quiz und Server-Backup',
    text: 'Vier neue Bereiche für deine Community und ein Sicherheitsnetz für deinen Server.',
    points: [
      'Gewinnspiele mit automatischer Auslosung und Neuauslosung',
      'Zählkanal mit Rekord und Quiz mit eigenen Fragen',
      'Statistik-Kanäle zeigen deine Mitgliederzahl in der Kanalliste',
      'Backups von Rollen, Kanälen und Einstellungen wiederherstellen',
    ],
  },
  {
    date: '2026-12-24',
    icon: LifeBuoy,
    title: 'Tickets',
    text: 'Mitglieder erreichen dein Team jetzt in einem privaten Kanal.',
    points: [
      'Öffnen per Knopf oder Auswahlmenü, auf Wunsch mit einer Frage vorab',
      'Übernehmen, weitere Mitglieder dazuholen und schließen',
      'Protokoll als Textdatei in einen Kanal deiner Wahl',
    ],
  },
  {
    date: '2026-12-23',
    icon: 'logo',
    title: 'Aus Nexora wird Yukora',
    text: 'Neuer Name, neues Logo, derselbe Bot. Alle Einstellungen und Daten bleiben erhalten.',
  },
  {
    date: '2026-12-22',
    icon: Import,
    title: 'Umzugsassistent',
    text: 'Wechsle von deinem bisherigen Bot, ohne ganz von vorn anzufangen.',
    points: [
      'Vorhandene Reaction-Role-Nachrichten weiterverwenden',
      'Tags und Begrüßungstexte übersetzen lassen',
      'Level samt passender Levelkurve übernehmen',
    ],
  },
  {
    date: '2026-12-22',
    icon: Camera,
    title: 'AutoPurge, CamOnly und mehr Spaß',
    text: 'Drei Neuerungen für aufgeräumte Kanäle und lebendige Runden.',
    points: [
      'AutoPurge löscht alte Nachrichten automatisch (Premium)',
      'CamOnly-Kanäle für Runden mit eingeschalteter Kamera',
      '17 neue Befehle, von /tictactoe bis /hug',
    ],
  },
  {
    date: '2026-12-15',
    icon: Languages,
    title: 'Deutsch und Englisch',
    text: 'Dashboard, Bot und Slash-Befehle sprechen beide Sprachen. Die Bot-Sprache wählst du pro Server.',
  },
  {
    date: '2026-12-15',
    icon: Mic,
    title: 'Temp Voice und Geburtstage',
    text: 'Sprachkanäle, die Mitglieder selbst steuern, und automatische Glückwünsche zum Geburtstag.',
  },
];
