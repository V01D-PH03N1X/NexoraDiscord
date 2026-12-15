import {
  renderTagScript,
  t,
  type EmbedData,
  type MessageTemplate,
  type TagContext,
  type TagOptions,
} from '@nexora/shared';
import {
  AllowedMentionsTypes,
  type APIEmbed,
  type RESTPostAPIChannelMessageJSONBody,
} from 'discord-api-types/v10';

const hexToInt = (hex: string | undefined): number | undefined =>
  hex ? Number.parseInt(hex.slice(1), 16) : undefined;

/**
 * Mitgelieferte Standardtexte (z. B. die Begrüßung) sind Katalogschlüssel: `t()` übersetzt sie in die
 * Sprache des Servers. Eigene Texte der Server bleiben unverändert, da sie nicht im Katalog stehen.
 */
const localized = (value: string) => t(value);

/** Ersetzt TagScript in einem String; leere Ergebnisse werden zu undefined. */
function tpl(value: string | undefined, ctx: TagContext, opts: TagOptions): string | undefined {
  if (!value) return undefined;
  const out = renderTagScript(localized(value), ctx, opts).output;
  return out.length > 0 ? out : undefined;
}

const isUrl = (v: string | undefined) => (v && /^https?:\/\//.test(v) ? v : undefined);

/** Wandelt ein gespeichertes Embed (mit Variablen) in ein Discord-API-Embed um. */
export function renderEmbed(
  embed: EmbedData,
  ctx: TagContext,
  opts: TagOptions = {},
  defaultColor?: string,
): APIEmbed {
  const out: APIEmbed = {};
  const title = tpl(embed.title, ctx, opts);
  if (title) out.title = title.slice(0, 256);
  const description = tpl(embed.description, ctx, opts);
  if (description) out.description = description.slice(0, 4096);
  const url = isUrl(tpl(embed.url, ctx, opts));
  if (url) out.url = url;
  const color = hexToInt(embed.color ?? defaultColor);
  if (color !== undefined) out.color = color;
  if (embed.timestamp) out.timestamp = (ctx.now ?? new Date()).toISOString();
  if (embed.author) {
    const name = tpl(embed.author.name, ctx, opts);
    if (name) {
      out.author = { name: name.slice(0, 256) };
      const aurl = isUrl(tpl(embed.author.url, ctx, opts));
      const icon = isUrl(tpl(embed.author.iconUrl, ctx, opts));
      if (aurl) out.author.url = aurl;
      if (icon) out.author.icon_url = icon;
    }
  }
  if (embed.footer) {
    const text = tpl(embed.footer.text, ctx, opts);
    if (text) {
      out.footer = { text: text.slice(0, 2048) };
      const icon = isUrl(tpl(embed.footer.iconUrl, ctx, opts));
      if (icon) out.footer.icon_url = icon;
    }
  }
  const thumb = isUrl(tpl(embed.thumbnailUrl, ctx, opts));
  if (thumb) out.thumbnail = { url: thumb };
  const image = isUrl(tpl(embed.imageUrl, ctx, opts));
  if (image) out.image = { url: image };
  const fields = embed.fields
    .map((f) => ({
      name: tpl(f.name, ctx, opts) ?? '​',
      value: tpl(f.value, ctx, opts) ?? '​',
      inline: f.inline,
    }))
    .slice(0, 25);
  if (fields.length) out.fields = fields;
  return out;
}

export interface RenderedMessage {
  body: RESTPostAPIChannelMessageJSONBody;
  /** true, wenn weder Text noch Embed übrig bleiben. */
  empty: boolean;
}

/**
 * Rendert eine Nachrichtenvorlage. Pings sind auf Benutzer beschränkt, außer `allowRoleIds`
 * enthält explizit erlaubte Rollen (z. B. Feed-Rollenping).
 */
export function renderMessage(
  template: MessageTemplate,
  ctx: TagContext,
  opts: TagOptions & { defaultColor?: string; allowRoleIds?: string[]; allowUserPings?: boolean } = {},
): RenderedMessage {
  const content = template.content
    ? renderTagScript(localized(template.content), ctx, opts).output.slice(0, 2000)
    : '';
  const embeds = template.embed ? [renderEmbed(template.embed, ctx, opts, opts.defaultColor)] : [];
  const nonEmptyEmbeds = embeds.filter((e) => Object.keys(e).some((k) => k !== 'color' && k !== 'timestamp'));
  return {
    body: {
      content: content || undefined,
      embeds: nonEmptyEmbeds,
      allowed_mentions: {
        parse: opts.allowUserPings === false ? [] : [AllowedMentionsTypes.User],
        roles: opts.allowRoleIds ?? [],
      },
    },
    empty: !content && nonEmptyEmbeds.length === 0,
  };
}
