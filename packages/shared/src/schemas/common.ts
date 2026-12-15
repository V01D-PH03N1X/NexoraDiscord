import { z } from 'zod';

export const snowflake = z.string().regex(/^\d{17,20}$/, 'Ungültige Discord-ID');
export const snowflakeList = z.array(snowflake).max(250).default([]);
export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Farbe im Format #RRGGBB')
  .optional();

/** Discord-Limits für Embeds (https://discord.com/developers/docs/resources/message#embed-object-embed-limits) */
const httpUrl = z
  .string()
  .max(2048)
  .regex(/^(https?:\/\/|\{)/, 'Nur http(s)-URLs oder Variablen');

export const embedFieldSchema = z.object({
  name: z.string().min(1).max(256),
  value: z.string().min(1).max(1024),
  inline: z.boolean().default(false),
});

export const embedSchema = z
  .object({
    title: z.string().max(256).optional(),
    description: z.string().max(4096).optional(),
    url: httpUrl.optional(),
    color: hexColor,
    timestamp: z.boolean().default(false),
    author: z
      .object({ name: z.string().min(1).max(256), url: httpUrl.optional(), iconUrl: httpUrl.optional() })
      .optional(),
    footer: z.object({ text: z.string().min(1).max(2048), iconUrl: httpUrl.optional() }).optional(),
    thumbnailUrl: httpUrl.optional(),
    imageUrl: httpUrl.optional(),
    fields: z.array(embedFieldSchema).max(25).default([]),
  })
  .refine(
    (e) =>
      (e.title?.length ?? 0) +
        (e.description?.length ?? 0) +
        (e.author?.name.length ?? 0) +
        (e.footer?.text.length ?? 0) +
        e.fields.reduce((n, f) => n + f.name.length + f.value.length, 0) <=
      6000,
    'Ein Embed darf insgesamt maximal 6000 Zeichen enthalten',
  );

export type EmbedData = z.infer<typeof embedSchema>;

/** Nachricht = Text und/oder Embed. */
export const messageTemplateSchema = z
  .object({
    content: z.string().max(2000).default(''),
    embed: embedSchema.optional(),
  })
  .refine((m) => m.content.trim().length > 0 || m.embed !== undefined, 'Text oder Embed erforderlich');

export type MessageTemplate = z.infer<typeof messageTemplateSchema>;

export function isEmbedEmpty(e: EmbedData | undefined): boolean {
  if (!e) return true;
  return (
    !e.title &&
    !e.description &&
    !e.author &&
    !e.footer &&
    !e.imageUrl &&
    !e.thumbnailUrl &&
    e.fields.length === 0
  );
}

export const timezone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unbekannte Zeitzone');
