import { loadEntitlements, loadGuildSettings, type GuildSettings, type PrismaClient } from '@nexora/database';
import {
  DEFAULT_LOCALE,
  isLocale,
  type AutomodRuleInput,
  type CustomCommandInput,
  type EntitlementContext,
  type Locale,
  type TriggerInput,
} from '@nexora/shared';

export interface CachedAutomodRule extends AutomodRuleInput {
  id: string;
}
export interface CachedCommand extends CustomCommandInput {
  id: string;
}
export interface CachedTrigger extends TriggerInput {
  id: string;
}

export interface GuildRuntime {
  settings: GuildSettings;
  entitlements: EntitlementContext;
  automodRules: CachedAutomodRule[];
  commands: Map<string, CachedCommand>;
  triggers: CachedTrigger[];
  stickyChannels: Set<string>;
  reactionRoleMessages: Set<string>;
  commandPermissions: Map<
    string,
    {
      enabled: boolean;
      allowedRoleIds: string[];
      deniedRoleIds: string[];
      allowedChannelIds: string[];
      deniedChannelIds: string[];
    }
  >;
  loadedAt: number;
}

const TTL_MS = 5 * 60_000;

/**
 * In-Memory-Cache der vollständigen Server-Konfiguration pro Shard.
 * Wird über Redis Pub/Sub invalidiert, sobald das Dashboard Änderungen speichert,
 * und läuft zusätzlich nach 5 Minuten ab (Sicherheitsnetz bei verpassten Nachrichten).
 */
export class SettingsCache {
  private readonly cache = new Map<string, GuildRuntime>();
  private readonly loading = new Map<string, Promise<GuildRuntime>>();
  globalSlurList: string[] = [];
  /** Sprache pro Server – synchron abrufbar, damit jedes Gateway-Ereignis sofort in der richtigen Sprache läuft. */
  private readonly locales = new Map<string, Locale>();

  constructor(private readonly prisma: PrismaClient) {}

  async get(guildId: string): Promise<GuildRuntime> {
    const hit = this.cache.get(guildId);
    if (hit && Date.now() - hit.loadedAt < TTL_MS) return hit;
    const pending = this.loading.get(guildId);
    if (pending) return pending;
    const p: Promise<GuildRuntime> = this.load(guildId)
      .then((runtime) => {
        // Kam währenddessen eine Änderung, ist dieses Ergebnis schon veraltet: neu laden statt merken
        if (this.loading.get(guildId) !== p) return this.get(guildId);
        this.cache.set(guildId, runtime);
        this.locales.set(guildId, runtime.settings.configs.general.language);
        return runtime;
      })
      .finally(() => {
        if (this.loading.get(guildId) === p) this.loading.delete(guildId);
      });
    this.loading.set(guildId, p);
    return p;
  }

  invalidate(guildId: string): void {
    if (guildId === '*') {
      this.cache.clear();
      this.loading.clear();
      void this.loadLocales([...this.locales.keys()]);
    } else {
      this.cache.delete(guildId);
      this.loading.delete(guildId);
      void this.loadLocales([guildId]);
    }
  }

  localeOf(guildId: string): Locale {
    return this.locales.get(guildId) ?? DEFAULT_LOCALE;
  }

  /** Lädt die Sprache vieler Server mit einer Abfrage (beim Start und nach Änderungen). */
  async loadLocales(guildIds: string[]): Promise<void> {
    for (let i = 0; i < guildIds.length; i += 1000) {
      const ids = guildIds.slice(i, i + 1000);
      const rows = await this.prisma.guildModule
        .findMany({
          where: { module: 'general', guildId: { in: ids } },
          select: { guildId: true, config: true },
        })
        .catch(() => []);
      const found = new Map(
        rows.map((r) => [r.guildId, (r.config as { language?: unknown } | null)?.language]),
      );
      for (const id of ids) {
        const l = found.get(id);
        this.locales.set(id, isLocale(l) ? l : DEFAULT_LOCALE);
      }
    }
  }

  async loadGlobal(): Promise<void> {
    const row = await this.prisma.globalConfig.findUnique({ where: { key: 'automod.slurList' } });
    this.globalSlurList = Array.isArray(row?.value) ? (row.value as string[]) : [];
  }

  private async load(guildId: string): Promise<GuildRuntime> {
    const [settings, entitlements, rules, commands, triggers, sticky, rr, perms] = await Promise.all([
      loadGuildSettings(this.prisma, guildId),
      loadEntitlements(this.prisma, guildId),
      this.prisma.automodRule.findMany({ where: { guildId, enabled: true }, orderBy: { priority: 'asc' } }),
      this.prisma.customCommand.findMany({ where: { guildId } }),
      this.prisma.trigger.findMany({ where: { guildId, enabled: true }, orderBy: { priority: 'desc' } }),
      this.prisma.stickyMessage.findMany({ where: { guildId, enabled: true }, select: { channelId: true } }),
      this.prisma.reactionRole.findMany({
        where: { guildId, messageId: { not: null } },
        select: { messageId: true },
      }),
      this.prisma.commandPermission.findMany({ where: { guildId } }),
    ]);
    const cmdMap = new Map<string, CachedCommand>();
    for (const c of commands) {
      const data = { ...(c.data as unknown as CustomCommandInput), id: c.id };
      if (!data.enabled) continue;
      cmdMap.set(c.name, data);
      for (const alias of data.aliases) if (!cmdMap.has(alias)) cmdMap.set(alias, data);
    }
    return {
      settings,
      entitlements,
      automodRules: rules.map((r) => ({ ...(r.data as unknown as AutomodRuleInput), id: r.id })),
      commands: cmdMap,
      triggers: triggers.map((item) => ({ ...(item.data as unknown as TriggerInput), id: item.id })),
      stickyChannels: new Set(sticky.map((s) => s.channelId)),
      reactionRoleMessages: new Set(rr.map((r) => r.messageId!)),
      commandPermissions: new Map(perms.map((p) => [p.command, p])),
      loadedAt: Date.now(),
    };
  }
}
