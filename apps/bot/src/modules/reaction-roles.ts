import type { ReactionRole } from '@nexora/database';
import type { MessageTemplate } from '@nexora/shared';
import {
  ActionRow,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonComponent,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuComponent,
  type ButtonInteraction,
  type Guild,
  type GuildMember,
  type Message,
  type MessageReaction,
  type PartialMessageReaction,
  type PartialUser,
  type StringSelectMenuInteraction,
  type User,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { buildMessage } from '../lib/send.js';
import { buildTagContext } from '../lib/tag-context.js';
import { t } from '@nexora/shared';

interface Option {
  roleId: string;
  emoji?: string;
  label?: string;
  description?: string;
  style: 'primary' | 'secondary' | 'success' | 'danger';
}

const STYLE: Record<Option['style'], ButtonStyle> = {
  primary: ButtonStyle.Primary,
  secondary: ButtonStyle.Secondary,
  success: ButtonStyle.Success,
  danger: ButtonStyle.Danger,
};

/** Discord-Emoji-Identifikator für Reaktionen: Unicode oder name:id. */
function emojiKey(emoji: string): string {
  const custom = /<a?:(\w+):(\d+)>/.exec(emoji);
  return custom ? `${custom[1]}:${custom[2]}` : emoji;
}

function matchEmoji(stored: string | undefined, reaction: MessageReaction | PartialMessageReaction): boolean {
  if (!stored) return false;
  const custom = /<a?:\w+:(\d+)>/.exec(stored);
  return custom ? reaction.emoji.id === custom[1] : reaction.emoji.name === stored;
}

function components(rr: ReactionRole, options: Option[]) {
  if (rr.type === 'button') {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    options.forEach((o, idx) => {
      if (idx % 5 === 0) rows.push(new ActionRowBuilder());
      const b = new ButtonBuilder().setCustomId(`rr:${rr.id}:${o.roleId}`).setStyle(STYLE[o.style]);
      if (o.label) b.setLabel(o.label);
      if (o.emoji) b.setEmoji(o.emoji);
      rows.at(-1)!.addComponents(b);
    });
    return rows;
  }
  if (rr.type === 'select') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`rrs:${rr.id}`)
      .setPlaceholder(t('Rollen auswählen …'))
      .setMinValues(0)
      .setMaxValues(rr.mode === 'unique' ? 1 : Math.min(rr.maxSelect, options.length))
      .addOptions(
        options.map((o) => ({
          label: o.label ?? o.roleId,
          value: o.roleId,
          description: o.description,
          emoji: o.emoji,
        })),
      );
    return [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)];
  }
  return [];
}

/** Erstellt oder aktualisiert die Nachricht im Discord (Dashboard → Discord-Synchronisierung). */
export async function publishReactionRole(
  ctx: BotContext,
  guild: Guild,
  id: string,
): Promise<{ messageId: string; url: string; adopted: boolean }> {
  const rr = await ctx.prisma.reactionRole.findFirst({ where: { id, guildId: guild.id } });
  if (!rr) throw new Error(t('Reaction-Role-Konfiguration nicht gefunden'));
  const channel = await guild.channels.fetch(rr.channelId).catch(() => null);
  if (!channel?.isTextBased()) throw new Error(t('Kanal nicht gefunden oder kein Textkanal'));
  const options = rr.options as unknown as Option[];
  const rt = await ctx.settings.get(guild.id);
  const tagCtx = buildTagContext({ guild, user: ctx.client.user!, channel });
  const built = buildMessage(rr.message as unknown as MessageTemplate, tagCtx, {
    ent: rt.entitlements,
    defaultColor: rt.settings.configs.general.embedColor,
    allowUserPings: false,
  });
  if (!built) throw new Error(t('Nachricht ist leer'));
  const payload = {
    content: built.content ?? '',
    embeds: built.embeds,
    components: components(rr, options),
    allowedMentions: { parse: [] as never[] },
  };

  let message = rr.messageId ? await channel.messages.fetch(rr.messageId).catch(() => null) : null;
  // Übernommene Nachricht eines anderen Bots: Der Text ist nicht änderbar, Reaktionen funktionieren trotzdem.
  // Buttons und Menüs brauchen eine eigene Nachricht.
  const foreign = Boolean(message && message.author.id !== ctx.client.user!.id);
  const adopted = foreign && rr.type === 'reaction';
  if (foreign && !adopted) message = null;
  if (!message) message = await channel.send(payload);
  else if (!adopted) await message.edit(payload);

  if (rr.type === 'reaction') {
    const wanted = new Set(options.map((o) => emojiKey(o.emoji!)));
    for (const r of message.reactions.cache.values()) {
      const key = r.emoji.id ? `${r.emoji.name}:${r.emoji.id}` : r.emoji.name!;
      if (!wanted.has(key) && r.me) await r.users.remove(ctx.client.user!.id).catch(() => undefined);
    }
    for (const o of options) {
      // Bei übernommenen Nachrichten sind die Emojis schon da; ein fremdes Emoji darf dann nicht scheitern
      const reaction = message.react(emojiKey(o.emoji!));
      await (adopted ? reaction.catch(() => undefined) : reaction);
    }
  } else if (message.reactions.cache.size > 0) {
    await message.reactions.removeAll().catch(() => undefined);
  }
  await ctx.prisma.reactionRole.update({ where: { id: rr.id }, data: { messageId: message.id } });
  ctx.settings.invalidate(guild.id);
  return { messageId: message.id, url: message.url, adopted };
}

/** Löscht die Nachricht einer Reaction Role – aber nie eine übernommene Nachricht anderer Autoren. */
export async function deleteReactionRoleMessage(
  ctx: BotContext,
  guild: Guild,
  channelId: string,
  messageId: string,
): Promise<void> {
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;
  const message = await channel.messages.fetch(messageId).catch(() => null);
  if (message?.author.id === ctx.client.user!.id) await message.delete().catch(() => undefined);
}

/** Wendet den Modus an und liefert hinzugefügte/entfernte Rollen. */
async function applyRole(
  ctx: BotContext,
  rr: ReactionRole,
  member: GuildMember,
  roleId: string,
  adding: boolean,
): Promise<{ added: string[]; removed: string[]; denied?: string }> {
  const options = rr.options as unknown as Option[];
  if (rr.requiredRoleIds.length && !rr.requiredRoleIds.some((r) => member.roles.cache.has(r)))
    return { added: [], removed: [], denied: t('Dir fehlt eine erforderliche Rolle.') };
  if (rr.blacklistedRoleIds.some((r) => member.roles.cache.has(r)))
    return { added: [], removed: [], denied: t('Du darfst diese Rollen nicht nutzen.') };
  const has = member.roles.cache.has(roleId);
  const reason = t('Reaction Role: {name}', { name: rr.name });
  const added: string[] = [];
  const removed: string[] = [];
  switch (rr.mode) {
    case 'verify': // nur hinzufügen
      if (adding && !has) added.push(roleId);
      break;
    case 'drop': // nur entfernen
      if (adding && has) removed.push(roleId);
      break;
    case 'reverse': // Reaktion entfernt die Rolle, Entfernen der Reaktion fügt hinzu
      if (adding && has) removed.push(roleId);
      if (!adding && !has) added.push(roleId);
      break;
    case 'binding': // einmal gewählt, nicht mehr änderbar
      if (adding && !options.some((o) => member.roles.cache.has(o.roleId))) added.push(roleId);
      break;
    case 'unique':
      if (adding) {
        if (!has) added.push(roleId);
        for (const o of options)
          if (o.roleId !== roleId && member.roles.cache.has(o.roleId)) removed.push(o.roleId);
      } else if (has) removed.push(roleId);
      break;
    default:
      if (adding && !has) added.push(roleId);
      if (!adding && has) removed.push(roleId);
  }
  if (added.length) await member.roles.add(added, reason);
  if (removed.length) await member.roles.remove(removed, reason);
  if (added.length && rr.tempDurationSeconds > 0) {
    const expiresAt = new Date(Date.now() + rr.tempDurationSeconds * 1000);
    for (const r of added) {
      await ctx.prisma.temporaryRole.upsert({
        where: { guildId_userId_roleId: { guildId: member.guild.id, userId: member.id, roleId: r } },
        create: { guildId: member.guild.id, userId: member.id, roleId: r, expiresAt, source: `rr:${rr.id}` },
        update: { expiresAt },
      });
    }
  }
  return { added, removed };
}

export async function handleReaction(
  ctx: BotContext,
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
  adding: boolean,
): Promise<void> {
  if (user.bot || !reaction.message.guildId) return;
  const rt = await ctx.settings.get(reaction.message.guildId);
  if (!rt.settings.enabled.reactionRoles || !rt.reactionRoleMessages.has(reaction.message.id)) return;
  const rr = await ctx.prisma.reactionRole.findFirst({
    where: { messageId: reaction.message.id, type: 'reaction' },
  });
  if (!rr) return;
  const option = (rr.options as unknown as Option[]).find((o) => matchEmoji(o.emoji, reaction));
  if (!option) return;
  const guild = ctx.client.guilds.cache.get(rr.guildId);
  const member = await guild?.members.fetch(user.id).catch(() => null);
  if (!member) return;
  const result = await applyRole(ctx, rr, member, option.roleId, adding);
  // Bei Unique/Binding andere Reaktionen des Benutzers entfernen
  if (
    adding &&
    (rr.mode === 'unique' || (rr.mode === 'binding' && result.added.length === 0)) &&
    reaction.message
  ) {
    const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
    for (const r of msg.reactions.cache.values()) {
      if (rr.mode === 'unique' && matchEmoji(option.emoji, r)) continue;
      if (rr.mode === 'binding' && !matchEmoji(option.emoji, r)) continue;
      await r.users.remove(user.id).catch(() => undefined);
    }
  }
}

/** Rollen, die die Knöpfe oder das Menü einer Nachricht anbieten. */
function offeredRoles(message: Message): string[] {
  return message.components
    .flatMap((row) => (row instanceof ActionRow ? row.components : []))
    .flatMap((c) => {
      if (c instanceof StringSelectMenuComponent) return c.options.map((o) => o.value);
      return c instanceof ButtonComponent && c.customId?.startsWith('rr:') ? [c.customId.split(':')[2]!] : [];
    });
}

/**
 * Konfiguration zu einem Knopf oder Menü. Nach dem Wiederherstellen eines Backups hat der Eintrag eine neue
 * ID und kennt seine Nachricht nicht mehr. Dann zählt die Nachricht, danach genau dieselbe Rollenauswahl im
 * selben Kanal. Gelöschte Einträge bleiben ungültig.
 */
async function findRoleConfig(
  ctx: BotContext,
  i: ButtonInteraction<'cached'> | StringSelectMenuInteraction<'cached'>,
  id: string | undefined,
): Promise<ReactionRole | null> {
  const { guildId, channelId, message } = i;
  const type = i.isButton() ? 'button' : 'select';
  const known =
    (id && (await ctx.prisma.reactionRole.findFirst({ where: { id, guildId } }))) ||
    (await ctx.prisma.reactionRole.findFirst({ where: { messageId: message.id, guildId, type } }));
  if (known) return known;
  const offered = offeredRoles(message).sort().join();
  const loose = await ctx.prisma.reactionRole.findMany({
    where: { guildId, channelId, type, messageId: null },
  });
  const same = loose.filter(
    (r) =>
      (r.options as unknown as Option[])
        .map((o) => o.roleId)
        .sort()
        .join() === offered,
  );
  if (same.length !== 1) {
    ctx.logger.warn(
      { guildId, channelId, messageId: message.id, reactionRoleId: id },
      'Reaction Role nicht in der Datenbank: Eintrag gelöscht, oder dieser Bot nutzt eine andere Datenbank als das Dashboard',
    );
    return null;
  }
  await ctx.prisma.reactionRole.update({ where: { id: same[0]!.id }, data: { messageId: message.id } });
  ctx.settings.invalidate(guildId);
  return same[0]!;
}

export async function handleRoleButton(ctx: BotContext, i: ButtonInteraction<'cached'>): Promise<void> {
  const [, rrId, roleId] = i.customId.split(':');
  const rr = await findRoleConfig(ctx, i, rrId);
  if (!rr || !roleId) {
    await i.reply({ content: t('Diese Auswahl ist nicht mehr gültig.'), ephemeral: true });
    return;
  }
  const adding = !i.member.roles.cache.has(roleId) || rr.mode === 'drop';
  const res = await applyRole(ctx, rr, i.member, roleId, rr.mode === 'reverse' ? !adding : adding);
  await i.reply({ content: res.denied ?? summary(res), ephemeral: true });
}

export async function handleRoleSelect(
  ctx: BotContext,
  i: StringSelectMenuInteraction<'cached'>,
): Promise<void> {
  const rr = await findRoleConfig(ctx, i, i.customId.split(':')[1]);
  if (!rr) {
    await i.reply({ content: t('Diese Auswahl ist nicht mehr gültig.'), ephemeral: true });
    return;
  }
  const options = rr.options as unknown as Option[];
  const selected = new Set(i.values);
  const total = { added: [] as string[], removed: [] as string[] };
  for (const o of options) {
    const want = selected.has(o.roleId);
    const has = i.member.roles.cache.has(o.roleId);
    if (want === has) continue;
    const res = await applyRole(ctx, rr, i.member, o.roleId, want);
    if (res.denied) {
      await i.reply({ content: res.denied, ephemeral: true });
      return;
    }
    total.added.push(...res.added);
    total.removed.push(...res.removed);
  }
  await i.reply({ content: summary(total), ephemeral: true });
}

function summary(r: { added: string[]; removed: string[] }): string {
  const parts: string[] = [];
  if (r.added.length)
    parts.push(t('✅ Hinzugefügt: {v}', { v: r.added.map((id) => `<@&${id}>`).join(', ') }));
  if (r.removed.length)
    parts.push(t('➖ Entfernt: {v}', { v: r.removed.map((id) => `<@&${id}>`).join(', ') }));
  return parts.join('\n') || t('Keine Änderungen.');
}
