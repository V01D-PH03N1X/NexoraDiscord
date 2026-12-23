import { z } from 'zod';

/**
 * Zentrale Umgebungsvariablen. Jeder Prozess validiert nur die Teilmenge, die er benötigt,
 * damit z. B. der Worker keinen OAuth-Client-Secret kennen muss.
 */
const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
});

export const discordEnvSchema = z.object({
  DISCORD_CLIENT_ID: z.string().regex(/^\d{17,20}$/, 'DISCORD_CLIENT_ID muss eine Snowflake sein'),
  DISCORD_BOT_TOKEN: z.string().min(50),
});

export const apiEnvSchema = baseEnvSchema.merge(discordEnvSchema).extend({
  DISCORD_CLIENT_SECRET: z.string().min(16),
  API_PORT: z.coerce.number().int().default(4000),
  API_HOST: z.string().default('0.0.0.0'),
  /** Interner Port für Prometheus-Metriken (/metrics); nicht öffentlich freigeben. */
  API_METRICS_PORT: z.coerce.number().int().default(9464),
  /** Öffentliche URL des Dashboards, z. B. https://app.example.com */
  PUBLIC_DASHBOARD_URL: z.string().url(),
  /** Öffentliche URL, unter der die API für OAuth-Callbacks erreichbar ist. */
  PUBLIC_API_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET muss mindestens 32 Zeichen haben'),
  /** 32-Byte-Schlüssel (hex, 64 Zeichen) zum Verschlüsseln gespeicherter OAuth-Tokens. */
  TOKEN_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
  /** Komma-separierte Discord-User-IDs mit Zugriff auf den Admin-Bereich. */
  PLATFORM_ADMIN_IDS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PREMIUM_MONTHLY: z.string().optional(),
  STRIPE_PRICE_PREMIUM_YEARLY: z.string().optional(),
  STRIPE_PRICE_PLUS_MONTHLY: z.string().optional(),
  STRIPE_PRICE_PLUS_YEARLY: z.string().optional(),
  /** E-Mail-Versand über Resend: Bestätigungen für Käufe, Kündigungen und Widerrufe. */
  RESEND_API_KEY: z.string().optional(),
  /** Absender, z. B. Yukora <vertrag@example.com>; die Domain muss bei Resend verifiziert sein. */
  MAIL_FROM: z.string().optional(),
  LEGAL_OPERATOR_NAME: z.string().optional(),
  LEGAL_OPERATOR_ADDRESS: z.string().optional(),
  LEGAL_CONTACT_EMAIL: z.string().optional(),
  COOKIE_SECURE: bool,
});

/**
 * Shard-Liste für Sharding über mehrere Hosts, z. B. "0-3" oder "0,1,2,3".
 * Leer = alle Shards in diesem Prozess. Erfordert eine feste SHARD_COUNT.
 */
export function parseShardList(raw: string | undefined): number[] | null {
  if (!raw || raw.trim() === '' || raw.trim() === 'auto') return null;
  const ids = new Set<number>();
  for (const part of raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (from > to) throw new Error(`Ungültiger Bereich "${part}"`);
      for (let i = from; i <= to; i++) ids.add(i);
    } else if (/^\d+$/.test(part)) ids.add(Number(part));
    else throw new Error(`Ungültiger Eintrag "${part}"`);
  }
  return [...ids].sort((a, b) => a - b);
}

export const botEnvSchema = baseEnvSchema
  .merge(discordEnvSchema)
  .extend({
    /** Für Links ins Dashboard, z. B. wenn ein Modul ausgeschaltet ist. */
    PUBLIC_DASHBOARD_URL: z.string().url().optional(),
    SHARD_COUNT: z.union([z.literal('auto'), z.coerce.number().int().positive()]).default('auto'),
    /** Shards, die dieser Host startet (Sharding über mehrere Hosts). Leer = alle. */
    SHARD_LIST: z
      .string()
      .optional()
      .transform((v, ctx) => {
        try {
          return parseShardList(v);
        } catch (err) {
          ctx.addIssue({ code: 'custom', message: `SHARD_LIST: ${(err as Error).message}` });
          return z.NEVER;
        }
      }),
    BOT_HEALTH_PORT: z.coerce.number().int().default(4100),
    /** Optional: Guild-ID, in der Slash-Commands während der Entwicklung sofort registriert werden. */
    DEV_GUILD_ID: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.SHARD_LIST && env.SHARD_COUNT === 'auto')
      ctx.addIssue({
        code: 'custom',
        path: ['SHARD_COUNT'],
        message: 'Bei SHARD_LIST muss SHARD_COUNT eine feste Zahl sein (auf allen Hosts gleich)',
      });
    if (
      env.SHARD_LIST &&
      typeof env.SHARD_COUNT === 'number' &&
      env.SHARD_LIST.some((id) => id >= (env.SHARD_COUNT as number))
    ) {
      ctx.addIssue({ code: 'custom', path: ['SHARD_LIST'], message: 'SHARD_LIST enthält IDs ≥ SHARD_COUNT' });
    }
  });

export const workerEnvSchema = baseEnvSchema.merge(discordEnvSchema).extend({
  WORKER_HEALTH_PORT: z.coerce.number().int().default(4200),
  TWITCH_CLIENT_ID: z.string().optional(),
  TWITCH_CLIENT_SECRET: z.string().optional(),
  FEED_POLL_INTERVAL_SECONDS: z.coerce.number().int().min(60).default(300),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
export type BotEnv = z.infer<typeof botEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function loadEnv<T extends z.ZodTypeAny>(
  schema: T,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<T> {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Ungültige Konfiguration (Umgebungsvariablen):\n${issues}`);
  }
  return parsed.data;
}
