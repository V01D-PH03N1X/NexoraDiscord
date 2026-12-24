import { intlLocale } from '@nexora/shared';

/**
 * Häufig genutzte Standard-Emojis: Zeichen, deutscher und englischer Name (auch zum Suchen).
 * Jedes andere Emoji lässt sich in das Suchfeld einfügen und dann auswählen.
 */
const DATA = `
👍 Daumen hoch|thumbs up
👎 Daumen runter|thumbs down
✅ Haken|check mark
❌ Kreuz|cross mark
⭐ Stern|star
🌟 Leuchtender Stern|glowing star
❤️ Rotes Herz|red heart
🧡 Oranges Herz|orange heart
💛 Gelbes Herz|yellow heart
💚 Grünes Herz|green heart
💙 Blaues Herz|blue heart
💜 Lila Herz|purple heart
🩷 Rosa Herz|pink heart
🖤 Schwarzes Herz|black heart
🤍 Weißes Herz|white heart
💔 Gebrochenes Herz|broken heart
🎉 Konfetti Party|party popper
🔥 Feuer|fire
💯 Hundert Punkte|hundred points
👀 Augen|eyes
👋 Winken|waving hand
🙏 Danke Bitte|folded hands thanks
👏 Klatschen|clapping hands
🙌 Hände hoch|raising hands
🤝 Handschlag|handshake
💪 Starker Arm|flexed biceps
✌️ Siegeszeichen|victory hand
👌 Okay Hand|OK hand
🫶 Herz aus Händen|heart hands
😀 Lachendes Gesicht|grinning face
😂 Freudentränen|tears of joy
🤣 Vor Lachen rollen|rolling on the floor laughing
😊 Lächeln|smiling face
😉 Zwinkern|winking face
😍 Herzaugen|heart eyes
🥰 Verliebt|smiling face with hearts
😘 Kuss|blowing a kiss
😎 Coole Sonnenbrille|sunglasses cool
🤔 Nachdenken|thinking face
😅 Verlegen lachen|grinning with sweat
😢 Traurig|crying face
😭 Weinen|loudly crying
😡 Wütend|angry face
😱 Schreien|screaming in fear
😴 Schlafen|sleeping face
🥳 Feiern|partying face
🤯 Explodierender Kopf|exploding head
🥺 Bettelnder Blick|pleading face
🙄 Augen rollen|rolling eyes
😈 Teufel|smiling devil
🤡 Clown|clown
💀 Totenkopf|skull
👻 Geist|ghost
👽 Alien|alien
🤖 Roboter|robot
💩 Kothaufen|poop
🔴 Roter Kreis|red circle
🟠 Oranger Kreis|orange circle
🟡 Gelber Kreis|yellow circle
🟢 Grüner Kreis|green circle
🔵 Blauer Kreis|blue circle
🟣 Lila Kreis|purple circle
🟤 Brauner Kreis|brown circle
⚫ Schwarzer Kreis|black circle
⚪ Weißer Kreis|white circle
1️⃣ Eins|one
2️⃣ Zwei|two
3️⃣ Drei|three
4️⃣ Vier|four
5️⃣ Fünf|five
6️⃣ Sechs|six
7️⃣ Sieben|seven
8️⃣ Acht|eight
9️⃣ Neun|nine
🔟 Zehn|ten
🎮 Videospiel Controller|video game controller
🕹️ Joystick|joystick
🎲 Würfel|dice
🧩 Puzzle|puzzle piece
♟️ Schach|chess
🃏 Joker Karten|joker cards
🎯 Zielscheibe|bullseye
⛏️ Spitzhacke|pickaxe
⚔️ Schwerter|crossed swords
🛡️ Schild|shield
🔫 Wasserpistole Shooter|water pistol shooter
🏎️ Rennwagen|racing car
🚀 Rakete|rocket
⚽ Fußball|soccer ball
🏀 Basketball|basketball
🏆 Pokal|trophy
🥇 Goldmedaille|gold medal
🥈 Silbermedaille|silver medal
🥉 Bronzemedaille|bronze medal
🎵 Musiknote|musical note
🎧 Kopfhörer|headphones
🎤 Mikrofon|microphone
🎸 Gitarre|guitar
🎬 Film|clapper board movie
🍿 Popcorn|popcorn
📺 Fernseher|television
🎥 Filmkamera|movie camera
📷 Kamera|camera
🎨 Kunst Malen|artist palette
📚 Bücher|books
✏️ Bleistift|pencil
💻 Laptop|laptop
📱 Handy|mobile phone
⌨️ Tastatur|keyboard
💡 Idee Glühbirne|light bulb idea
🔧 Schraubenschlüssel|wrench
⚙️ Zahnrad|gear
🔨 Hammer|hammer
🔒 Schloss|lock
🔑 Schlüssel|key
📌 Stecknadel|pushpin
📢 Lautsprecher Ankündigung|loudspeaker announcement
🔔 Glocke|bell
📅 Kalender|calendar
⏰ Wecker|alarm clock
📝 Notiz|memo
📜 Regeln Schriftrolle|scroll rules
💬 Sprechblase|speech bubble
❓ Fragezeichen|question mark
❗ Ausrufezeichen|exclamation mark
⚠️ Warnung|warning
🚫 Verboten|prohibited
➕ Plus|plus
➡️ Pfeil rechts|right arrow
🎂 Geburtstagskuchen|birthday cake
🎁 Geschenk|gift
🎈 Luftballon|balloon
🍕 Pizza|pizza
🍔 Burger|burger
🍪 Keks|cookie
☕ Kaffee|coffee
🍺 Bier|beer
🍎 Apfel|apple
🍓 Erdbeere|strawberry
🐱 Katze|cat
🐶 Hund|dog
🦊 Fuchs|fox
🐼 Panda|panda
🐻 Bär|bear
🐰 Hase|rabbit
🐸 Frosch|frog
🐧 Pinguin|penguin
🐺 Wolf|wolf
🐉 Drache|dragon
🦄 Einhorn|unicorn
🦋 Schmetterling|butterfly
🌸 Kirschblüte|cherry blossom
🌹 Rose|rose
🍀 Kleeblatt Glück|four leaf clover luck
🌲 Baum|tree
🌈 Regenbogen|rainbow
☀️ Sonne|sun
🌙 Mond|moon
❄️ Schneeflocke|snowflake
⚡ Blitz|lightning
🌊 Welle|wave
✨ Funkeln|sparkles
💎 Edelstein|gem
👑 Krone|crown
💰 Geld|money
🏠 Haus|house
🌍 Erde|earth
🎄 Weihnachtsbaum|christmas tree
🎃 Kürbis|pumpkin
🔞 Ab 18|over 18
🇩🇪 Deutschland Flagge|flag Germany
🇦🇹 Österreich Flagge|flag Austria
🇨🇭 Schweiz Flagge|flag Switzerland
🇬🇧 Großbritannien Flagge|flag United Kingdom
🇺🇸 USA Flagge|flag United States`;

export const STANDARD_EMOJIS = DATA.trim()
  .split('\n')
  .map((line) => {
    const at = line.indexOf(' ');
    const [de, en] = line.slice(at + 1).split('|') as [string, string];
    return { char: line.slice(0, at), de, en };
  });

/** Name in der Sprache des Dashboards. */
export const emojiName = (e: { de: string; en: string }) => (intlLocale().startsWith('de') ? e.de : e.en);

/** Ist der Text genau ein Emoji (Standardzeichen oder Server-Emoji in Discord-Schreibweise)? */
export function isSingleEmoji(text: string): boolean {
  if (/^<a?:\w+:\d{17,20}>$/.test(text)) return true;
  if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[\d#*]\uFE0F?\u20E3/u.test(text)) return false;
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].length === 1;
}
