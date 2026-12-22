import { randomInt } from 'node:crypto';
import { cacheKeys, evaluateAutomod, extractDomains, extractInviteCodes, t } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  escapeMarkdown,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, errEmbed } from '../lib/embeds.js';
import {
  RPS,
  isRps,
  mockCase,
  reverseText,
  rpsWinner,
  stablePercent,
  tttResult,
  tttTurn,
  type RpsChoice,
} from '../lib/fun-games.js';
import {
  ACTIONS,
  BOT_ACTION,
  COMPLIMENTS,
  DARES,
  DILEMMAS,
  FORTUNES,
  JOKES,
  RPS_LABELS,
  SELF_ACTION,
  SHIP_VERDICTS,
  TRUTHS,
} from './fun-texts.js';
import type { SlashCommand } from './types.js';

const pick = <T>(list: readonly T[]): T => list[randomInt(list.length)]!;
const embed = (text: string) => new EmbedBuilder().setColor(COLORS.brand).setDescription(text);
const NO_PING = { parse: [] };
const RPS_EMOJI: Record<RpsChoice, string> = { rock: '🪨', paper: '📄', scissors: '✂️' };
const rpsLabel = (c: RpsChoice) => `${RPS_EMOJI[c]} ${t(RPS_LABELS[c])}`;
const RPS_TTL_SECONDS = 900;

function base(name: string, description: string): SlashCommandBuilder {
  return new SlashCommandBuilder().setName(name).setDescription(description).setContexts(0);
}

/**
 * Darf der Bot diesen Benutzertext ausgeben? Automod prüft keine Bot-Nachrichten – deshalb läuft der Text
 * hier durch dieselben Regeln, sonst ließen sich Wort- und Linkfilter z. B. mit /reverse umgehen.
 */
async function rejectText(ctx: BotContext, i: ChatInputCommandInteraction<'cached'>, text: string) {
  const rt = await ctx.settings.get(i.guildId);
  const violation = rt.settings.enabled.automod
    ? evaluateAutomod(rt.automodRules, {
        content: text,
        channelId: i.channelId,
        parentChannelId: i.channel?.isThread() ? i.channel.parentId : null,
        authorRoleIds: [...i.member.roles.cache.keys()],
        userMentionCount: 0,
        roleMentionCount: 0,
        mentionsEveryone: false,
        attachmentCount: 0,
        history: [],
        now: Date.now(),
        ownInviteCodes: [],
        slurList: ctx.settings.globalSlurList,
      })
    : null;
  if (!violation && extractDomains(text).length === 0 && extractInviteCodes(text).length === 0) return false;
  await i.reply({ embeds: [errEmbed(t('Diesen Text kann ich nicht ausgeben.'))], ephemeral: true });
  return true;
}

async function replyWithText(ctx: BotContext, i: ChatInputCommandInteraction<'cached'>, text: string) {
  if (await rejectText(ctx, i, text)) return;
  await i.reply({ content: text, allowedMentions: NO_PING });
}

/* --------------------------------------------------------- Schere, Stein, Papier */
const rpsRow = (a: string, b: string) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(
    RPS.map((c) =>
      new ButtonBuilder()
        .setCustomId(`fun:rps:${a}:${b}:${c}`)
        .setEmoji(RPS_EMOJI[c])
        .setLabel(t(RPS_LABELS[c]))
        .setStyle(ButtonStyle.Secondary),
    ),
  );

function rpsText(a: string, ca: RpsChoice, b: string, cb: RpsChoice): string {
  const w = rpsWinner(ca, cb);
  const result = w === 0 ? t('Unentschieden!') : t('<@{id}> gewinnt!', { id: w === 1 ? a : b });
  return `<@${a}> ${rpsLabel(ca)} – ${rpsLabel(cb)} <@${b}>\n**${result}**`;
}

async function rpsButton(ctx: BotContext, i: ButtonInteraction<'cached'>, a: string, b: string, c: string) {
  if (!isRps(c)) return;
  if (i.user.id !== a && i.user.id !== b)
    return i.reply({ embeds: [errEmbed(t('Das ist nicht dein Spiel.'))], ephemeral: true });
  const key = cacheKeys.rpsGame(i.message.id);
  // hsetnx: Die erste Wahl zählt; ein zweiter Klick ändert sie nicht mehr
  const isNew = (await ctx.redis.hsetnx(key, i.user.id, c)) === 1;
  await ctx.redis.expire(key, RPS_TTL_SECONDS);
  const picks = await ctx.redis.hgetall(key);
  const ca = picks[a];
  const cb = picks[b];
  if (ca && cb && isRps(ca) && isRps(cb))
    return i.update({ embeds: [embed(rpsText(a, ca, b, cb))], components: [] });
  return i.reply({
    content: isNew ? t('Deine Wahl steht. Jetzt ist die andere Person dran.') : t('Du hast schon gewählt.'),
    ephemeral: true,
  });
}

/* ------------------------------------------------------------------- Tic-Tac-Toe */
const SYMBOL: Record<string, string> = { x: '❌', o: '⭕' };

/** Der Spielstand steckt vollständig in den Button-IDs – kein Speicher nötig, übersteht Neustarts. */
function tttView(x: string, o: string, board: string) {
  const result = tttResult(board);
  const status =
    result === 'draw'
      ? t('Unentschieden!')
      : result
        ? t('{symbol} <@{id}> gewinnt!', { symbol: SYMBOL[result]!, id: result === 'x' ? x : o })
        : t('{symbol} <@{id}> ist am Zug.', {
            symbol: SYMBOL[tttTurn(board)]!,
            id: tttTurn(board) === 'x' ? x : o,
          });
  return {
    embeds: [embed(`❌ <@${x}> – <@${o}> ⭕\n${status}`)],
    components: [0, 3, 6].map((row) =>
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        [0, 1, 2].map((col) => {
          const cell = row + col;
          const mark = board[cell]!;
          const b = new ButtonBuilder()
            .setCustomId(`fun:ttt:${x}:${o}:${board}:${cell}`)
            .setStyle(
              mark === 'x' ? ButtonStyle.Danger : mark === 'o' ? ButtonStyle.Primary : ButtonStyle.Secondary,
            )
            .setDisabled(mark !== '-' || result !== null);
          return mark === '-' ? b.setLabel('\u200b') : b.setEmoji(SYMBOL[mark]!);
        }),
      ),
    ),
  };
}

async function tttButton(i: ButtonInteraction<'cached'>, x: string, o: string, board: string, cell: number) {
  if (i.user.id !== x && i.user.id !== o)
    return i.reply({ embeds: [errEmbed(t('Das ist nicht dein Spiel.'))], ephemeral: true });
  const turn = tttTurn(board);
  if (i.user.id !== (turn === 'x' ? x : o))
    return i.reply({ embeds: [errEmbed(t('Du bist gerade nicht am Zug.'))], ephemeral: true });
  if (board[cell] !== '-') return i.deferUpdate();
  return i.update(tttView(x, o, board.slice(0, cell) + turn + board.slice(cell + 1)));
}

export async function handleFunButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const [, game, a, b, c, d] = i.customId.split(':') as string[];
  if (game === 'rps') await rpsButton(ctx, i, a!, b!, c!);
  else if (game === 'ttt') await tttButton(i, a!, b!, c!, Number(d));
}

/* ------------------------------------------------------------------------ Befehle */
const ACTION_DESCRIPTIONS: Record<keyof typeof ACTIONS, string> = {
  hug: 'Jemanden umarmen',
  pat: 'Jemandem den Kopf tätscheln',
  highfive: 'Jemandem ein High Five geben',
  boop: 'Jemanden auf die Nase stupsen',
  slap: 'Jemandem scherzhaft eine verpassen',
};

const actionCommands: SlashCommand[] = (Object.keys(ACTIONS) as (keyof typeof ACTIONS)[]).map((key) => ({
  data: base(key, ACTION_DESCRIPTIONS[key]).addUserOption((o) =>
    o.setName('mitglied').setDescription('Mitglied').setRequired(true),
  ),
  module: 'fun',
  async execute(ctx, i) {
    const target = i.options.getUser('mitglied', true);
    const line =
      target.id === i.user.id
        ? SELF_ACTION
        : target.id === ctx.client.user!.id
          ? BOT_ACTION
          : pick<string>(ACTIONS[key].lines);
    return i.reply({
      content: `${ACTIONS[key].emoji} ${t(line, { a: `<@${i.user.id}>`, b: `<@${target.id}>` })}`,
      allowedMentions: { users: target.id === i.user.id ? [] : [target.id] },
    });
  },
}));

export const funCommands: SlashCommand[] = [
  {
    data: base('rps', 'Schere, Stein, Papier spielen')
      .addStringOption((o) =>
        o
          .setName('wahl')
          .setDescription('Deine Wahl gegen den Bot')
          .addChoices(RPS.map((c) => ({ name: RPS_LABELS[c], value: c }))),
      )
      .addUserOption((o) =>
        o.setName('gegner').setDescription('Ein Mitglied herausfordern (beide wählen geheim)'),
      ),
    module: 'fun',
    async execute(ctx, i) {
      const bot = ctx.client.user!.id;
      const opponent = i.options.getUser('gegner');
      if (opponent && opponent.id !== bot) {
        if (opponent.bot || opponent.id === i.user.id)
          return i.reply({
            embeds: [errEmbed(t('Wähle ein anderes Mitglied als Gegner.'))],
            ephemeral: true,
          });
        return i.reply({
          content: t('✂️ <@{a}> fordert <@{b}> zu Schere, Stein, Papier heraus!', {
            a: i.user.id,
            b: opponent.id,
          }),
          embeds: [embed(t('Beide wählen geheim über die Buttons.'))],
          components: [rpsRow(i.user.id, opponent.id)],
          allowedMentions: { users: [opponent.id] },
        });
      }
      const mine = i.options.getString('wahl') ?? pick(RPS);
      if (!isRps(mine)) return;
      return i.reply({ embeds: [embed(rpsText(i.user.id, mine, bot, pick(RPS)))] });
    },
  },
  {
    data: base('tictactoe', 'Tic-Tac-Toe gegen ein Mitglied spielen').addUserOption((o) =>
      o.setName('gegner').setDescription('Dein Gegner').setRequired(true),
    ),
    module: 'fun',
    async execute(_ctx, i) {
      const opponent = i.options.getUser('gegner', true);
      if (opponent.bot || opponent.id === i.user.id)
        return i.reply({ embeds: [errEmbed(t('Wähle ein anderes Mitglied als Gegner.'))], ephemeral: true });
      // Wer beginnt, entscheidet der Zufall
      const [x, o] = randomInt(2) ? [i.user.id, opponent.id] : [opponent.id, i.user.id];
      return i.reply({
        content: t('🎮 <@{a}> fordert <@{b}> zu Tic-Tac-Toe heraus!', { a: i.user.id, b: opponent.id }),
        ...tttView(x, o, '---------'),
        allowedMentions: { users: [opponent.id] },
      });
    },
  },
  {
    data: base('slots', 'Am Spielautomaten drehen (nur zum Spaß, ohne Einsatz)'),
    module: 'fun',
    async execute(_ctx, i) {
      const reels = [0, 1, 2].map(() => pick(['🍒', '🍋', '🍇', '🔔', '⭐', '💎']));
      const unique = new Set(reels).size;
      const result =
        unique === 1 ? t('JACKPOT! 🎉') : unique === 2 ? t('Zwei gleiche – fast!') : t('Leider nichts.');
      return i.reply({ embeds: [embed(`🎰 ┃ ${reels.join(' ┃ ')} ┃\n**${result}**`)] });
    },
  },
  {
    data: base('ship', 'Wie gut passen zwei Personen zusammen?')
      .addUserOption((o) => o.setName('person1').setDescription('Erste Person').setRequired(true))
      .addUserOption((o) => o.setName('person2').setDescription('Zweite Person (leer = du)')),
    module: 'fun',
    async execute(_ctx, i) {
      const a = i.options.getUser('person1', true);
      const b = i.options.getUser('person2') ?? i.user;
      const score = a.id === b.id ? 100 : stablePercent([a.id, b.id].sort().join(':'));
      const verdict =
        a.id === b.id
          ? t('Selbstliebe ist die beste Liebe.')
          : t(SHIP_VERDICTS.find(([min]) => score >= min)![1]);
      const bar = '❤️'.repeat(Math.round(score / 10)) + '🖤'.repeat(10 - Math.round(score / 10));
      return i.reply({
        embeds: [embed(`💘 <@${a.id}> × <@${b.id}>\n${bar} **${score} %**\n${verdict}`)],
      });
    },
  },
  {
    data: base('rate', 'Etwas auf einer Skala von 0 bis 10 bewerten lassen').addStringOption((o) =>
      o.setName('was').setDescription('Was soll bewertet werden?').setRequired(true).setMaxLength(100),
    ),
    module: 'fun',
    async execute(ctx, i) {
      const what = i.options.getString('was', true);
      if (await rejectText(ctx, i, what)) return;
      return i.reply({
        embeds: [
          embed(
            t('⭐ **{what}** bekommt von mir **{score}/10**.', {
              what: escapeMarkdown(what),
              score: Math.round(stablePercent(what) / 10),
            }),
          ),
        ],
      });
    },
  },
  ...actionCommands,
  {
    data: base('joke', 'Einen Witz erzählen'),
    module: 'fun',
    execute: async (_ctx, i) => i.reply({ embeds: [embed(`😄 ${t(pick(JOKES))}`)] }),
  },
  {
    data: base('compliment', 'Jemandem ein Kompliment machen').addUserOption((o) =>
      o.setName('mitglied').setDescription('Mitglied (leer = du)'),
    ),
    module: 'fun',
    async execute(_ctx, i) {
      const user = i.options.getUser('mitglied') ?? i.user;
      return i.reply({
        content: `💜 <@${user.id}>, ${t(pick(COMPLIMENTS))}`,
        allowedMentions: { users: user.id === i.user.id ? [] : [user.id] },
      });
    },
  },
  {
    data: base('fortune', 'Einen Glückskeks öffnen'),
    module: 'fun',
    execute: async (_ctx, i) => i.reply({ embeds: [embed(`🥠 *${t(pick(FORTUNES))}*`)] }),
  },
  {
    data: base('truthordare', 'Wahrheit oder Pflicht').addStringOption((o) =>
      o
        .setName('art')
        .setDescription('Leer = Zufall')
        .addChoices({ name: 'Wahrheit', value: 'truth' }, { name: 'Pflicht', value: 'dare' }),
    ),
    module: 'fun',
    async execute(_ctx, i) {
      const truth = (i.options.getString('art') ?? pick(['truth', 'dare'])) === 'truth';
      return i.reply({
        embeds: [embed(t(pick(truth ? TRUTHS : DARES))).setTitle(truth ? t('🗣️ Wahrheit') : t('🔥 Pflicht'))],
      });
    },
  },
  {
    data: base('wouldyourather', '„Würdest du lieber …?“ als Umfrage starten'),
    module: 'fun',
    async execute(_ctx, i) {
      return i.reply({
        poll: {
          question: { text: t('Würdest du lieber …?') },
          answers: pick(DILEMMAS).map((text) => ({ text: t(text) })),
          duration: 1,
          allowMultiselect: false,
        },
      });
    },
  },
  {
    data: base('mock', 'tExT iN sPoTtScHrIfT uMwAnDeLn').addStringOption((o) =>
      o.setName('text').setDescription('Text').setRequired(true).setMaxLength(500),
    ),
    module: 'fun',
    execute: (ctx, i) => replyWithText(ctx, i, mockCase(i.options.getString('text', true))),
  },
  {
    data: base('reverse', 'Text rückwärts schreiben').addStringOption((o) =>
      o.setName('text').setDescription('Text').setRequired(true).setMaxLength(500),
    ),
    module: 'fun',
    execute: (ctx, i) => replyWithText(ctx, i, reverseText(i.options.getString('text', true))),
  },
];
