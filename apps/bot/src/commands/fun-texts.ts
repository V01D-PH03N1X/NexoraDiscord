/**
 * Eigene Texte der Spaß-Befehle. Deutsch ist der Katalogschlüssel; bei Wortspielen steht im englischen
 * Katalog bewusst ein eigener Witz statt einer Übersetzung.
 */
export const JOKES = [
  'Warum können Geister so schlecht lügen? Weil man durch sie hindurchsieht.',
  'Was macht ein Pirat am Computer? Er drückt die Enter-Taste.',
  'Treffen sich zwei Magneten. Sagt der eine: „Was soll ich heute bloß anziehen?“',
  'Was ist orange und geht über die Berge? Eine Wanderine.',
  'Wie nennt man einen Bumerang, der nicht zurückkommt? Stock.',
  'Ich habe einen Witz über UDP, aber ich weiß nicht, ob er ankommt.',
  'Es gibt 10 Arten von Menschen: die, die Binär verstehen, und die anderen.',
  'Warum verwechseln Programmierer Halloween und Weihnachten? Weil Oct 31 = Dec 25.',
  'Was sagt ein Bot, wenn er müde ist? „Ich geh offline.“',
  'Was ist braun und schwimmt im Wasser? Ein U-Brot.',
  'Mein WLAN und ich haben uns getrennt. Es gab keine Verbindung mehr.',
  'Was liegt am Strand und spricht undeutlich? Eine Nuschel.',
];
export const COMPLIMENTS = [
  'du machst diesen Server ein ganzes Stück besser.',
  'deine Nachrichten sind immer ein Lichtblick im Chat.',
  'mit dir würde ich sogar einen Gruppenanruf ohne Stummschalten überstehen.',
  'du bist wie ein stabiler Ping: selten und wertvoll.',
  'deine gute Laune ist ansteckend.',
  'du hättest eine eigene Rolle in Gold verdient.',
  'du bist der Grund, warum es hier „Community“ heißt.',
  'dein Humor hat mindestens Level 100.',
];
export const FORTUNES = [
  'Heute wartet eine gute Nachricht auf dich – vielleicht sogar ohne Ping.',
  'Wer früh online ist, hat den Chat für sich.',
  'Eine alte Freundschaft meldet sich bald wieder.',
  'Trink erst mal ein Glas Wasser. Danach sieht alles besser aus.',
  'Dein nächstes Spiel gewinnst du. Oder das danach.',
  'Mut zahlt sich aus: Schreib die Nachricht, die du schon lange schreiben wolltest.',
  'Eine Pause ist auch Fortschritt.',
  'Das Glück ist dir hold, aber lies trotzdem die Serverregeln.',
];
export const TRUTHS = [
  'Was war dein peinlichster Moment im Voice-Chat?',
  'Welches Lied hörst du heimlich in Dauerschleife?',
  'Wann hast du zuletzt so getan, als wärst du AFK?',
  'Welche Angewohnheit würdest du gern loswerden?',
  'Wem hier würdest du dein Haustier anvertrauen?',
  'Was war die verrückteste Ausrede, die du je benutzt hast?',
  'In welchem Spiel bist du schlechter, als du zugibst?',
  'Welche Serie hast du öfter als dreimal gesehen?',
];
export const DARES = [
  'Schreibe die nächsten drei Nachrichten nur mit Emojis.',
  'Mach jemandem hier ein ehrliches Kompliment.',
  'Sprich im Voice-Chat eine Minute lang wie ein Nachrichtensprecher.',
  'Beschreibe deinen Tag als Filmtrailer.',
  'Schicke das letzte harmlose Foto von etwas zu essen aus deiner Galerie.',
  'Dichte einen Vierzeiler über diesen Server.',
  'Verrate dein aktuelles Lieblingslied und singe die erste Zeile.',
  'Lass den Chat bis morgen deinen Nickname bestimmen.',
];
/** Antworten höchstens 55 Zeichen (Discord-Umfragen). */
export const DILEMMAS: [string, string][] = [
  ['Nie wieder Musik hören', 'Nie wieder Videospiele spielen'],
  ['Fliegen können', 'Unsichtbar sein'],
  ['Immer 10 Minuten zu spät', 'Immer 2 Stunden zu früh'],
  ['In die Vergangenheit reisen', 'In die Zukunft reisen'],
  ['Nur noch Pizza essen', 'Nie wieder Pizza essen'],
  ['Mit Tieren sprechen', 'Alle Sprachen der Welt sprechen'],
  ['Ein Jahr ohne Internet', 'Ein Jahr ohne Süßes'],
  ['Immer Sommer', 'Immer Winter'],
  ['Im Weltall leben', 'Unter Wasser leben'],
  ['Laggy WLAN für immer', 'Kaltes Wasser für immer'],
];
/** {a} = wer, {b} = wen */
export const ACTIONS = {
  hug: {
    emoji: '🤗',
    lines: [
      '{a} umarmt {b} ganz fest.',
      '{a} verteilt eine Umarmung an {b}.',
      '{a} drückt {b}, bis alles wieder gut ist.',
    ],
  },
  pat: {
    emoji: '🫳',
    lines: [
      '{a} tätschelt {b} den Kopf.',
      '{a} streichelt {b}. Gut gemacht!',
      '{b} bekommt von {a} ein sanftes Kopftätscheln.',
    ],
  },
  highfive: {
    emoji: '🙌',
    lines: [
      '{a} gibt {b} ein High Five!',
      '{a} und {b} klatschen ab. Was für ein Team!',
      'High Five! {a} trifft die Hand von {b} perfekt.',
    ],
  },
  boop: {
    emoji: '👉',
    lines: [
      '{a} stupst {b} auf die Nase. Boop!',
      'Boop! {a} hat {b} erwischt.',
      '{b} wurde von {a} gebooped.',
    ],
  },
  slap: {
    emoji: '🐟',
    lines: [
      '{a} haut {b} eine nasse Forelle um die Ohren.',
      '{a} wirft {b} ein Kissen ins Gesicht.',
      '{a} verpasst {b} einen Klaps mit dem Gummihuhn.',
    ],
  },
} as const;
export const SELF_ACTION = '{a} versucht es bei sich selbst. Wir fühlen mit.';
export const BOT_ACTION = 'Oh, für mich? Danke, {a}! 💜';
export const SHIP_VERDICTS: [number, string][] = [
  [90, 'Seelenverwandte! Wann ist die Hochzeit?'],
  [70, 'Da knistert es gewaltig.'],
  [50, 'Ausbaufähig, aber vielversprechend.'],
  [30, 'Gute Freunde. Sehr gute Freunde.'],
  [10, 'Eher ein höfliches Nicken im Flur.'],
  [0, 'Das wird wohl nichts.'],
];
export const RPS_LABELS = { rock: 'Stein', paper: 'Papier', scissors: 'Schere' } as const;

/** Alle Texte, die über Variablen an t() gehen – für den Übersetzungstest. */
export const FUN_TEXTS: string[] = [
  ...JOKES,
  ...COMPLIMENTS,
  ...FORTUNES,
  ...TRUTHS,
  ...DARES,
  ...DILEMMAS.flat(),
  ...Object.values(ACTIONS).flatMap((a) => a.lines),
  SELF_ACTION,
  BOT_ACTION,
  ...SHIP_VERDICTS.map((v) => v[1]),
  ...Object.values(RPS_LABELS),
];
