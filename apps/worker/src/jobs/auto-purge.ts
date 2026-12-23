import { loadEntitlements, loadGuildSettings } from '@nexora/database';
import {
  BULK_DELETE_MAX_AGE_MS,
  activeAutoPurgeRules,
  cacheKeys,
  selectPurgeTargets,
  snowflakeAt,
  t,
  type AutoPurgeRule,
  type AutoPurgeStatus,
} from '@nexora/shared';
import { inGuild, type WorkerContext } from '../context.js';

/** Obergrenze pro Kanal und Durchlauf; der Rest folgt im nächsten Durchlauf (jede Minute). */
const PAGES_PER_RUN = 5;
const PARALLEL_CHANNELS = 4;
/** Nach so langer Zeit wird der ganze Zeitraum neu geprüft (z. B. weil Nachrichten losgelöst wurden). */
const FULL_SWEEP_MS = 3_600_000;
const BACKOFF_SECONDS = 900;
/** Kein Zugriff, fehlende Rechte, Kanal existiert nicht mehr. */
const PERMISSION_CODES = new Set([50001, 50013, 10003]);

/**
 * Fortschritt pro Kanal. `floor`: bis hierhin ist alles geprüft – sonst würden Nachrichten, die
 * bleiben dürfen (angepinnt, andere Autoren), jede Minute erneut geladen. `before`/`top`: ein wegen
 * der Obergrenze unterbrochener Durchlauf wird dort fortgesetzt.
 */
interface State {
  rule: string;
  floor: string;
  fullSweepAt: number;
  before?: string;
  top?: string;
}

async function purgeChannel(
  ctx: WorkerContext,
  rule: AutoPurgeRule,
  protectedIds: ReadonlySet<string>,
  now: number,
): Promise<number> {
  const key = cacheKeys.autoPurgeState(rule.channelId);
  const oldest = snowflakeAt(now - BULK_DELETE_MAX_AGE_MS);
  const signature = JSON.stringify([rule.maxAgeSeconds, rule.authors, rule.keepPinned]);
  const raw = await ctx.redis.get(key);
  let state = raw ? (JSON.parse(raw) as State) : null;
  if (!state || state.rule !== signature || (!state.before && now - state.fullSweepAt > FULL_SWEEP_MS))
    state = { rule: signature, floor: oldest, fullSweepAt: now };

  const floor = BigInt(state.floor) > BigInt(oldest) ? state.floor : oldest;
  const top = state.top ?? snowflakeAt(now - rule.maxAgeSeconds * 1000);
  let before = state.before ?? top;
  let deleted = 0;
  let done = false;
  for (let page = 0; page < PAGES_PER_RUN && !done; page++) {
    const batch = await ctx.discord.getMessages(rule.channelId, before);
    const fresh = batch.filter((m) => BigInt(m.id) >= BigInt(floor));
    const ids = selectPurgeTargets(fresh, rule, protectedIds, now);
    await ctx.discord
      .deleteMessages(rule.channelId, ids, t('AutoPurge'))
      .catch((err: { code?: number | string }) => {
        if (err.code !== 10008) throw err; // inzwischen anderweitig gelöscht
      });
    deleted += ids.length;
    if (batch.length > 0) before = batch.at(-1)!.id;
    done = batch.length < 100 || fresh.length < batch.length;
  }
  const next: State = done
    ? { rule: signature, floor: top, fullSweepAt: state.fullSweepAt }
    : { ...state, rule: signature, before, top };
  await ctx.redis.set(key, JSON.stringify(next), 'EX', 86_400);
  return deleted;
}

async function runRule(
  ctx: WorkerContext,
  guildId: string,
  rule: AutoPurgeRule,
  protectedIds: ReadonlySet<string>,
  now: number,
): Promise<number> {
  const backoff = cacheKeys.autoPurgeBackoff(rule.channelId);
  if (await ctx.redis.exists(backoff)) return 0;
  const status: AutoPurgeStatus = { at: now, deleted: 0, error: null };
  try {
    status.deleted = await purgeChannel(ctx, rule, protectedIds, now);
  } catch (err) {
    const code = Number((err as { code?: number | string }).code);
    status.error = PERMISSION_CODES.has(code) ? 'permissions' : 'failed';
    ctx.logger.warn({ err, guildId, channelId: rule.channelId }, 'AutoPurge fehlgeschlagen');
    await ctx.redis.set(backoff, '1', 'EX', BACKOFF_SECONDS);
  }
  await ctx.redis.set(cacheKeys.autoPurgeStatus(rule.channelId), JSON.stringify(status), 'EX', 7 * 86_400);
  return status.deleted;
}

/** Nachrichten, die der Bot selbst noch braucht: Reaction Roles, Sticky Messages, Geburtstagsliste, offene Vorschläge. */
async function protectedMessages(
  ctx: WorkerContext,
  guildId: string,
  channelIds: string[],
): Promise<Set<string>> {
  const where = { guildId, channelId: { in: channelIds } };
  const [rr, sticky, birthdays, suggestions] = await Promise.all([
    ctx.prisma.reactionRole.findMany({ where, select: { messageId: true } }),
    ctx.prisma.stickyMessage.findMany({ where, select: { lastMessageId: true } }),
    ctx.prisma.birthdayList.findMany({ where, select: { messageId: true } }),
    ctx.prisma.suggestion.findMany({ where: { ...where, status: 'PENDING' }, select: { messageId: true } }),
  ]);
  return new Set(
    [
      ...rr.map((r) => r.messageId),
      ...sticky.map((s) => s.lastMessageId),
      ...birthdays.map((b) => b.messageId),
      ...suggestions.map((s) => s.messageId),
    ].filter((id): id is string => Boolean(id)),
  );
}

/** Löscht in allen AutoPurge-Kanälen Nachrichten, die älter als eingestellt sind. */
export async function processAutoPurge(ctx: WorkerContext, now = Date.now()): Promise<number> {
  const guilds = await ctx.prisma.guildModule.findMany({
    where: { module: 'autoPurge', enabled: true, guild: { botPresent: true } },
    select: { guildId: true },
  });
  let deleted = 0;
  for (const { guildId } of guilds) {
    try {
      const [settings, ent] = await Promise.all([
        loadGuildSettings(ctx.prisma, guildId),
        loadEntitlements(ctx.prisma, guildId),
      ]);
      const rules = activeAutoPurgeRules(settings, ent);
      if (rules.length === 0) continue;
      const keep = await protectedMessages(
        ctx,
        guildId,
        rules.map((r) => r.channelId),
      );
      await inGuild(ctx, guildId, async () => {
        for (let i = 0; i < rules.length; i += PARALLEL_CHANNELS) {
          const counts = await Promise.all(
            rules.slice(i, i + PARALLEL_CHANNELS).map((r) => runRule(ctx, guildId, r, keep, now)),
          );
          deleted += counts.reduce((a, b) => a + b, 0);
        }
      });
    } catch (err) {
      ctx.logger.warn({ err, guildId }, 'AutoPurge für Server fehlgeschlagen');
    }
  }
  return deleted;
}
