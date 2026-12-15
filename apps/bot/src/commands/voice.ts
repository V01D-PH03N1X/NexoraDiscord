import { SlashCommandBuilder, type ChatInputCommandInteraction, type EmbedBuilder } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { errEmbed, okEmbed } from '../lib/embeds.js';
import {
  TempVoiceError,
  VOICE_REGIONS,
  actionClaim,
  actionDelete,
  actionInfo,
  actionLimit,
  actionPrivacy,
  actionRegion,
  actionRename,
  actionUsers,
  actionWaitingRoom,
  interfaceMessage,
  type UserAction,
} from '../modules/temp-voice.js';
import type { SlashCommand } from './types.js';

const USER_SUBS: { name: UserAction; description: string }[] = [
  {
    name: 'trust',
    description: 'Mitglied vertrauen (darf trotz Sperre beitreten und versteckten Kanal sehen)',
  },
  { name: 'untrust', description: 'Vertrauen entziehen' },
  { name: 'invite', description: 'Mitglied vertrauen und per DM einladen' },
  { name: 'kick', description: 'Mitglied aus deinem Kanal werfen' },
  { name: 'block', description: 'Mitglied blockieren (kann weder sehen noch beitreten)' },
  { name: 'unblock', description: 'Blockierung aufheben' },
  { name: 'transfer', description: 'Kanal an ein Mitglied im Kanal übertragen' },
];

const builder = new SlashCommandBuilder()
  .setName('voice')
  .setDescription('Deinen temporären Sprachkanal steuern')
  .setContexts(0)
  .addSubcommand((s) =>
    s
      .setName('name')
      .setDescription('Kanal umbenennen')
      .addStringOption((o) =>
        o.setName('name').setDescription('Neuer Name').setRequired(true).setMaxLength(100),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName('limit')
      .setDescription('Benutzerlimit setzen')
      .addIntegerOption((o) =>
        o.setName('anzahl').setDescription('0 = unbegrenzt').setRequired(true).setMinValue(0).setMaxValue(99),
      ),
  )
  .addSubcommand((s) => s.setName('lock').setDescription('Kanal sperren – nur Vertraute können beitreten'))
  .addSubcommand((s) => s.setName('unlock').setDescription('Kanal entsperren'))
  .addSubcommand((s) => s.setName('hide').setDescription('Kanal verstecken'))
  .addSubcommand((s) => s.setName('unhide').setDescription('Kanal wieder sichtbar machen'))
  .addSubcommand((s) =>
    s
      .setName('region')
      .setDescription('Sprachregion festlegen')
      .addStringOption((o) =>
        o
          .setName('region')
          .setDescription('Region')
          .setRequired(true)
          .addChoices(...VOICE_REGIONS.map((r) => ({ name: r.label, value: r.value }))),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName('waitingroom')
      .setDescription('Warteraum an- oder ausschalten (Wartende bitten um Einlass)')
      .addBooleanOption((o) => o.setName('aktiv').setDescription('Warteraum aktivieren').setRequired(true)),
  )
  .addSubcommand((s) =>
    s.setName('claim').setDescription('Kanal übernehmen, wenn der Besitzer ihn verlassen hat'),
  )
  .addSubcommand((s) => s.setName('info').setDescription('Informationen zu deinem Kanal'))
  .addSubcommand((s) => s.setName('delete').setDescription('Deinen Kanal löschen'))
  .addSubcommand((s) =>
    s.setName('panel').setDescription('Steuerungs-Interface hier anzeigen (nur für dich)'),
  );
for (const sub of USER_SUBS) {
  builder.addSubcommand((s) =>
    s
      .setName(sub.name)
      .setDescription(sub.description)
      .addUserOption((o) => o.setName('mitglied').setDescription('Mitglied').setRequired(true)),
  );
}

async function run(
  ctx: BotContext,
  i: ChatInputCommandInteraction<'cached'>,
): Promise<string | EmbedBuilder> {
  const sub = i.options.getSubcommand();
  const m = i.member;
  const ch = i.channelId;
  switch (sub) {
    case 'name':
      return actionRename(ctx, m, ch, i.options.getString('name', true));
    case 'limit':
      return actionLimit(ctx, m, ch, i.options.getInteger('anzahl', true));
    case 'lock':
    case 'unlock':
    case 'hide':
    case 'unhide':
      return actionPrivacy(ctx, m, ch, sub);
    case 'region':
      return actionRegion(ctx, m, ch, i.options.getString('region', true));
    case 'waitingroom':
      return actionWaitingRoom(ctx, m, ch, i.options.getBoolean('aktiv', true));
    case 'claim':
      return actionClaim(ctx, m, ch);
    case 'info':
      return actionInfo(ctx, m, ch);
    case 'delete':
      return actionDelete(ctx, m, ch);
    default:
      return actionUsers(ctx, m, ch, sub as UserAction, [i.options.getUser('mitglied', true).id]);
  }
}

export const voiceCommands: SlashCommand[] = [
  {
    data: builder,
    module: 'tempChannels',
    async execute(ctx, i) {
      if (i.options.getSubcommand() === 'panel') return i.reply({ ...interfaceMessage(), ephemeral: true });
      try {
        const res = await run(ctx, i);
        return i.reply({
          embeds: [typeof res === 'string' ? okEmbed(res) : res],
          ephemeral: true,
          allowedMentions: { parse: [] },
        });
      } catch (err) {
        if (err instanceof TempVoiceError)
          return i.reply({ embeds: [errEmbed(err.message)], ephemeral: true });
        throw err;
      }
    },
  },
];
