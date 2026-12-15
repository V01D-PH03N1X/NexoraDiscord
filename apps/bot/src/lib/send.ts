import { renderMessage } from '@nexora/discord';
import { getLimit, type EntitlementContext, type MessageTemplate, type TagContext } from '@nexora/shared';
import type { APIEmbed, MessageCreateOptions } from 'discord.js';

/** Rendert eine gespeicherte Nachrichtenvorlage (TagScript + Embed) in discord.js-Sendeoptionen. */
export function buildMessage(
  template: MessageTemplate,
  tagCtx: TagContext,
  opts: {
    ent?: EntitlementContext;
    defaultColor?: string;
    allowRoleIds?: string[];
    allowUserPings?: boolean;
  } = {},
): MessageCreateOptions | null {
  const maxSteps = opts.ent ? getLimit(opts.ent, 'tagscript.advanced') : 2000;
  const r = renderMessage(template, tagCtx, {
    maxSteps,
    defaultColor: opts.defaultColor,
    allowRoleIds: opts.allowRoleIds,
    allowUserPings: opts.allowUserPings,
  });
  if (r.empty) return null;
  return {
    content: r.body.content ?? undefined,
    embeds: (r.body.embeds ?? []) as APIEmbed[],
    allowedMentions: {
      parse: opts.allowUserPings === false ? [] : ['users'],
      roles: opts.allowRoleIds ?? [],
    },
  };
}
