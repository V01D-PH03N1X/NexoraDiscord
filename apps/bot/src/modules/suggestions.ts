import { nextCounter, type Suggestion } from '@nexora/database';
import { t, CHANNELS, type DashboardEvent } from '@nexora/shared';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type ButtonInteraction,
  type Guild,
  type User,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS } from '../lib/embeds.js';

const STATUS: Record<Suggestion['status'], { label: string; color: number }> = {
  PENDING: { label: 'Offen', color: COLORS.info },
  APPROVED: { label: 'Angenommen', color: COLORS.success },
  DENIED: { label: 'Abgelehnt', color: COLORS.danger },
  CONSIDERED: { label: 'Wird geprüft', color: COLORS.warning },
  IMPLEMENTED: { label: 'Umgesetzt', color: 0x8b5cf6 },
};

export function suggestionEmbed(s: Suggestion, author: User | null): EmbedBuilder {
  const st = STATUS[s.status];
  const e = new EmbedBuilder()
    .setColor(st.color)
    .setTitle(t('Vorschlag #{number}', { number: s.number }))
    .setDescription(s.content)
    .addFields(
      { name: t('Status'), value: t(st.label), inline: true },
      { name: t('Stimmen'), value: `👍 ${s.upvotes} · 👎 ${s.downvotes}`, inline: true },
    )
    .setTimestamp(s.createdAt);
  if (s.anonymous || !author) e.setAuthor({ name: t('Anonymer Vorschlag') });
  else e.setAuthor({ name: author.tag, iconURL: author.displayAvatarURL() });
  if (s.decisionReason) e.addFields({ name: t('Begründung'), value: s.decisionReason });
  if (s.decidedById)
    e.setFooter({ text: t('Entschieden von Moderator-ID {decidedById}', { decidedById: s.decidedById }) });
  return e;
}

function voteRow(id: string, disabled: boolean) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`sug:up:${id}`)
      .setEmoji('👍')
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(`sug:down:${id}`)
      .setEmoji('👎')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
  );
}

export async function createSuggestion(
  ctx: BotContext,
  guild: Guild,
  author: User,
  content: string,
  anonymous: boolean,
): Promise<Suggestion> {
  const rt = await ctx.settings.get(guild.id);
  const cfg = rt.settings.configs.suggestions;
  if (!cfg.channelId) throw new Error(t('Kein Vorschlagskanal konfiguriert.'));
  if (anonymous && !cfg.allowAnonymous) throw new Error(t('Anonyme Vorschläge sind deaktiviert.'));
  const channel = guild.channels.cache.get(cfg.channelId);
  if (!channel?.isTextBased()) throw new Error(t('Vorschlagskanal nicht gefunden.'));
  const number = await nextCounter(ctx.prisma, guild.id, 'suggestion');
  let s = await ctx.prisma.suggestion.create({
    data: { guildId: guild.id, number, authorId: author.id, anonymous, content, channelId: channel.id },
  });
  const msg = await channel.send({
    embeds: [suggestionEmbed(s, author)],
    components: [voteRow(s.id, false)],
  });
  s = await ctx.prisma.suggestion.update({ where: { id: s.id }, data: { messageId: msg.id } });
  if (cfg.createThread && 'startThread' in msg)
    await msg.startThread({ name: t('Vorschlag #{number}', { number }) }).catch(() => undefined);
  return s;
}

/** Abstimmung über Buttons: ein Stimmrecht pro Person, erneutes Klicken entfernt die Stimme. */
export async function handleVote(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const [, dir, id] = i.customId.split(':');
  const value = dir === 'up' ? 1 : -1;
  const s = await ctx.prisma.suggestion.findFirst({ where: { id, guildId: i.guildId } });
  if (!s || s.status !== 'PENDING') {
    await i.reply({ content: t('Für diesen Vorschlag kann nicht mehr abgestimmt werden.'), ephemeral: true });
    return;
  }
  const existing = await ctx.prisma.suggestionVote.findUnique({
    where: { suggestionId_userId: { suggestionId: s.id, userId: i.user.id } },
  });
  if (existing?.value === value)
    await ctx.prisma.suggestionVote.delete({
      where: { suggestionId_userId: { suggestionId: s.id, userId: i.user.id } },
    });
  else
    await ctx.prisma.suggestionVote.upsert({
      where: { suggestionId_userId: { suggestionId: s.id, userId: i.user.id } },
      create: { suggestionId: s.id, userId: i.user.id, value },
      update: { value },
    });
  const [up, down] = await Promise.all([
    ctx.prisma.suggestionVote.count({ where: { suggestionId: s.id, value: 1 } }),
    ctx.prisma.suggestionVote.count({ where: { suggestionId: s.id, value: -1 } }),
  ]);
  const updated = await ctx.prisma.suggestion.update({
    where: { id: s.id },
    data: { upvotes: up, downvotes: down },
  });
  const author = updated.anonymous ? null : await ctx.client.users.fetch(updated.authorId).catch(() => null);
  await i.update({ embeds: [suggestionEmbed(updated, author)] });
}

export async function decideSuggestion(
  ctx: BotContext,
  guild: Guild,
  id: string,
  status: 'APPROVED' | 'DENIED' | 'CONSIDERED' | 'IMPLEMENTED',
  reason: string | null,
  moderatorId: string,
): Promise<Suggestion> {
  const rt = await ctx.settings.get(guild.id);
  const cfg = rt.settings.configs.suggestions;
  const s = await ctx.prisma.suggestion.findFirst({ where: { id, guildId: guild.id } });
  if (!s) throw new Error(t('Vorschlag nicht gefunden'));
  if (
    cfg.minVotesForDecision > 0 &&
    s.upvotes + s.downvotes < cfg.minVotesForDecision &&
    status !== 'CONSIDERED'
  ) {
    throw new Error(
      t('Mindestens {minVotesForDecision} Stimmen erforderlich (aktuell {v}).', {
        minVotesForDecision: cfg.minVotesForDecision,
        v: s.upvotes + s.downvotes,
      }),
    );
  }
  const updated = await ctx.prisma.suggestion.update({
    where: { id },
    data: { status, decisionReason: reason, decidedById: moderatorId, decidedAt: new Date() },
  });
  const author = updated.anonymous ? null : await ctx.client.users.fetch(updated.authorId).catch(() => null);
  const channel = guild.channels.cache.get(updated.channelId);
  if (channel?.isTextBased() && updated.messageId) {
    await channel.messages
      .edit(updated.messageId, {
        embeds: [suggestionEmbed(updated, author)],
        components: [voteRow(updated.id, status !== 'CONSIDERED')],
      })
      .catch(() => undefined);
  }
  if (cfg.decisionLogChannelId) {
    const log = guild.channels.cache.get(cfg.decisionLogChannelId);
    if (log?.isTextBased())
      await log.send({ embeds: [suggestionEmbed(updated, author)] }).catch(() => undefined);
  }
  if (cfg.dmOnDecision && updated.authorId !== '0') {
    const user = await ctx.client.users.fetch(updated.authorId).catch(() => null);
    await user
      ?.send({
        content: t('Dein Vorschlag #{number} auf **{name}** wurde aktualisiert:', {
          number: updated.number,
          name: guild.name,
        }),
        embeds: [suggestionEmbed(updated, author)],
      })
      .catch(() => undefined);
  }
  const ev: DashboardEvent = { type: 'suggestion.updated', guildId: guild.id, suggestionId: id };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev));
  return updated;
}
