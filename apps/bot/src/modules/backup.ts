import { withLocale } from '@nexora/config';
import { loadGuildSettings, saveModuleConfig, setModuleEnabled, type PrismaClient } from '@nexora/database';
import {
  BACKUP_COLLECTIONS,
  CHANNELS,
  EntitlementError,
  MODULES,
  MODULE_CONFIG_SCHEMAS,
  getLimit,
  hasFeature,
  isConfigurableModule,
  assertModuleLimits,
  assertWithinLimit,
  nextCronRun,
  remapIds,
  t,
  type BackupChannel,
  type BackupCollection,
  type BackupData,
  type BackupPreview,
  type BackupRestoreState,
  type BackupRole,
  type DashboardEvent,
  type FeatureKey,
  type IdMap,
} from '@nexora/shared';
import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits as P,
  PermissionsBitField,
  type Guild,
  type GuildChannelCreateOptions,
  type OverwriteResolvable,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { UserError } from '../lib/errors.js';
import { SerialQueue } from '../lib/serial.js';

const SWEEP_MS = 3_600_000;
const LOCK_SECONDS = 3 * 3_600;
/** Bremst Discord länger als das, wird abgebrochen; ein zweiter Lauf macht dort weiter. */
const STEP_TIMEOUT_MS = 2 * 60_000;
const lockKey = (guildId: string) => `nexora:backup:restore:${guildId}`;
const queue = new SerialQueue();
const errorCode = (err: unknown) => (err as { code?: number | string }).code;

/* ------------------------------------------------------------------ Sammlungen */

interface Collection {
  /** Gesicherte Felder; Zähler, Nachrichten-IDs und Zustände gehören nicht dazu. */
  fields: string[];
  /** Woran ein bereits vorhandener Eintrag erkannt wird. */
  key: string[];
  limit: FeatureKey;
  label: () => string;
}

const COLLECTIONS: Record<BackupCollection, Collection> = {
  automodRule: {
    fields: ['name', 'type', 'enabled', 'priority', 'data'],
    key: ['name', 'type'],
    limit: 'automod.rules',
    label: () => t('Automod-Regeln'),
  },
  customCommand: {
    fields: ['name', 'kind', 'aliases', 'data'],
    key: ['name'],
    limit: 'customCommands.count',
    label: () => t('Eigene Befehle'),
  },
  trigger: {
    fields: ['name', 'event', 'priority', 'enabled', 'data'],
    key: ['name', 'event'],
    limit: 'triggers.count',
    label: () => t('Trigger'),
  },
  reactionRole: {
    fields: [
      'name',
      'channelId',
      'type',
      'mode',
      'message',
      'options',
      'tempDurationSeconds',
      'maxSelect',
      'requiredRoleIds',
      'blacklistedRoleIds',
    ],
    key: ['name'],
    limit: 'reactionRoles.messages',
    label: () => t('Reaction Roles'),
  },
  stickyMessage: {
    fields: ['channelId', 'message', 'enabled', 'repostAfterMessages'],
    key: ['channelId'],
    limit: 'sticky.count',
    label: () => t('Sticky Messages'),
  },
  scheduledMessage: {
    fields: ['name', 'channelId', 'message', 'cron', 'runAt', 'timezone', 'mentionRoleId', 'enabled'],
    key: ['name'],
    limit: 'scheduled.count',
    label: () => t('Geplante Nachrichten'),
  },
  feed: {
    fields: ['type', 'source', 'channelId', 'mentionRoleId', 'message', 'embed', 'enabled'],
    key: ['type', 'source', 'channelId'],
    limit: 'feeds.count',
    label: () => t('Feeds'),
  },
};

type Row = Record<string, unknown> & { id: string };
interface Table {
  findMany(a: { where: { guildId: string } }): Promise<Row[]>;
  create(a: { data: Record<string, unknown> }): Promise<unknown>;
  update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
}
const table = (prisma: PrismaClient, c: BackupCollection) => prisma[c] as unknown as Table;
const pickFields = (row: Record<string, unknown>, fields: string[]) =>
  Object.fromEntries(fields.map((f) => [f, row[f] ?? null]));
const withoutNull = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null));

/* ------------------------------------------------------------------ Sichern */

async function snapshot(ctx: BotContext, guild: Guild): Promise<BackupData> {
  const where = { guildId: guild.id };
  const { prisma } = ctx;
  const [settings, tickets, temp, stat, ...rows] = await Promise.all([
    loadGuildSettings(prisma, guild.id),
    prisma.ticket.findMany({ where: { ...where, closedAt: null }, select: { channelId: true } }),
    prisma.tempChannel.findMany({ where }),
    prisma.statChannel.findMany({ where }),
    ...BACKUP_COLLECTIONS.map((c) => table(prisma, c).findMany({ where })),
  ]);
  // Kurzlebige Kanäle, die der Bot selbst verwaltet, kämen sonst als leere Hüllen zurück
  const skip = new Set(
    [
      ...tickets.map((x) => x.channelId),
      ...temp.flatMap((x) => [x.channelId, x.textChannelId, x.waitingRoomId]),
      ...stat.map((x) => x.channelId),
    ].filter(Boolean) as string[],
  );
  const channels: BackupChannel[] = [];
  for (const ch of guild.channels.cache.values()) {
    if (ch.isThread() || skip.has(ch.id)) continue;
    channels.push({
      id: ch.id,
      name: ch.name,
      type: ch.type,
      parentId: ch.parentId,
      position: ch.rawPosition,
      ...('topic' in ch && { topic: ch.topic }),
      ...('nsfw' in ch && { nsfw: ch.nsfw }),
      ...('rateLimitPerUser' in ch && { slowmode: ch.rateLimitPerUser ?? 0 }),
      ...('bitrate' in ch && { bitrate: ch.bitrate }),
      ...('userLimit' in ch && { userLimit: ch.userLimit }),
      ...('availableTags' in ch && {
        tags: ch.availableTags.map((x) => ({ name: x.name, moderated: x.moderated })),
      }),
      // Rechte einzelner Mitglieder bleiben draußen: Ein Backup enthält keine Personen
      overwrites: ch.permissionOverwrites.cache
        .filter((o) => o.type === OverwriteType.Role)
        .map((o) => ({
          roleId: o.id,
          allow: o.allow.bitfield.toString(),
          deny: o.deny.bitfield.toString(),
        })),
    });
  }
  const roles: BackupRole[] = guild.roles.cache
    .filter((r) => !r.managed && r.id !== guild.id)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.colors.primaryColor,
      hoist: r.hoist,
      mentionable: r.mentionable,
      permissions: r.permissions.bitfield.toString(),
      position: r.position,
    }));
  const collections: BackupData['settings']['collections'] = {};
  BACKUP_COLLECTIONS.forEach((c, i) => {
    collections[c] = rows[i]!.map((r) => pickFields(r, COLLECTIONS[c].fields));
  });
  return {
    version: 1,
    roles: roles.sort((a, b) => a.position - b.position),
    channels: channels.sort((a, b) => a.position - b.position),
    settings: { enabled: settings.enabled, configs: settings.configs, collections },
  };
}

async function notifyDashboard(ctx: BotContext, guildId: string, backupId: string): Promise<void> {
  const ev: DashboardEvent = { type: 'backup.updated', guildId, backupId };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev)).catch(() => undefined);
}

export function createBackup(
  ctx: BotContext,
  guild: Guild,
  opts: { actorId: string; name: string; automatic?: boolean },
): Promise<string> {
  return queue.run(guild.id, async () => {
    const rt = await ctx.settings.get(guild.id);
    if (!rt.settings.enabled.backups) throw new UserError(t('Das Modul „Server-Backup“ ist ausgeschaltet.'));
    const count = await ctx.prisma.guildBackup.count({ where: { guildId: guild.id } });
    let evict: string[] = [];
    if (opts.automatic) {
      const limit = getLimit(rt.entitlements, 'backups.count');
      const excess = limit < 0 ? 0 : count + 1 - limit;
      if (excess > 0) {
        // Platz machen: nur automatische, nie von Hand angelegte Backups
        const old = await ctx.prisma.guildBackup.findMany({
          where: { guildId: guild.id, automatic: true },
          orderBy: { createdAt: 'asc' },
          take: excess,
          select: { id: true },
        });
        if (old.length < excess) throw new UserError(t('Kein Platz für ein automatisches Backup.'));
        evict = old.map((b) => b.id);
      }
    } else assertWithinLimit(rt.entitlements, 'backups.count', count);
    // Als reines JSON, damit Zeitpunkte beim Wiederherstellen sicher als Text ankommen
    const data = JSON.parse(JSON.stringify(await snapshot(ctx, guild))) as BackupData;
    const create = ctx.prisma.guildBackup.create({
      data: {
        guildId: guild.id,
        name: opts.name,
        createdBy: opts.actorId,
        automatic: opts.automatic ?? false,
        data: data as object,
        roleCount: data.roles.length,
        channelCount: data.channels.length,
      },
    });
    // Das alte Backup verschwindet erst, wenn das neue sicher gespeichert ist
    const [row] = await ctx.prisma.$transaction([
      create,
      ctx.prisma.guildBackup.deleteMany({ where: { id: { in: evict } } }),
    ]);
    await notifyDashboard(ctx, guild.id, row.id);
    return row.id;
  });
}

/* ------------------------------------------------------------------ Wiederherstellen */

/**
 * Wiederherstellen legt Rollen mit Rechten an. Wer nur das Dashboard oder „Server verwalten“ hat,
 * könnte sich so mehr Rechte verschaffen – deshalb nur Administratoren, frisch bei Discord geprüft.
 */
export async function assertAdministrator(guild: Guild, userId: string): Promise<void> {
  const member = await guild.members.fetch({ user: userId, force: true }).catch(() => null);
  if (!member?.permissions.has(P.Administrator))
    throw new UserError(t('Das dürfen nur Mitglieder mit dem Recht „Administrator“.'));
}

/** Rechte, die der Bot weitergeben darf: höchstens seine eigenen. */
function grantable(guild: Guild): { role: bigint; overwrite: bigint } {
  const own = guild.members.me?.permissions ?? new PermissionsBitField();
  if (own.has(P.Administrator)) return { role: PermissionsBitField.All, overwrite: PermissionsBitField.All };
  // „Berechtigungen verwalten“ in Kanälen erlaubt Discord nur Administratoren
  return { role: own.bitfield, overwrite: own.bitfield & ~P.ManageRoles };
}

export interface RestorePlan {
  map: IdMap;
  roles: BackupRole[];
  channels: BackupChannel[];
  reducedRoles: string[];
}

/** Was fehlt? Vorhandenes wird nie verändert; Gleichnamiges gilt als schon wieder angelegt. */
export function planRestore(guild: Guild, data: BackupData, saved: IdMap): RestorePlan {
  const map: IdMap = { [guild.id]: guild.id };
  const { role: allowed } = grantable(guild);
  const usedRoles = new Set(data.roles.map((r) => r.id));
  const roles = data.roles.filter((r) => {
    const known = [r.id, saved[r.id]].find((id) => id && guild.roles.cache.has(id));
    const twin =
      known ??
      guild.roles.cache.find(
        (x) => !x.managed && x.name === r.name && x.id !== guild.id && !usedRoles.has(x.id),
      )?.id;
    if (!twin) return true;
    usedRoles.add(twin);
    map[r.id] = twin;
    return false;
  });
  const usedChannels = new Set(data.channels.map((c) => c.id));
  // Kategorien zuerst, damit ihre Kanäle hineinfinden
  const ordered = [...data.channels].sort(
    (a, b) => Number(b.type === ChannelType.GuildCategory) - Number(a.type === ChannelType.GuildCategory),
  );
  const channels = ordered.filter((c) => {
    const known = [c.id, saved[c.id]].find((id) => id && guild.channels.cache.has(id));
    const twin =
      known ??
      guild.channels.cache.find(
        (x) =>
          !x.isThread() &&
          !usedChannels.has(x.id) &&
          x.name === c.name &&
          x.type === targetType(guild, c.type) &&
          x.parentId === (c.parentId ? (map[c.parentId] ?? null) : null),
      )?.id;
    if (!twin) return true;
    usedChannels.add(twin);
    map[c.id] = twin;
    return false;
  });
  return {
    map,
    roles,
    channels,
    reducedRoles: roles.filter((r) => (BigInt(r.permissions) & ~allowed) !== 0n).map((r) => r.name),
  };
}

/** Manche Kanalarten gibt es nur auf Community-Servern. */
function targetType(guild: Guild, type: number): number {
  if (guild.features.includes('COMMUNITY'))
    return type === ChannelType.GuildMedia ? ChannelType.GuildForum : type;
  if (type === ChannelType.GuildStageVoice) return ChannelType.GuildVoice;
  return [ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildMedia].includes(type)
    ? ChannelType.GuildText
    : type;
}

async function loadBackup(ctx: BotContext, guild: Guild, id: string) {
  const row = await ctx.prisma.guildBackup.findFirst({ where: { id, guildId: guild.id } });
  if (!row) throw new UserError(t('Dieses Backup gibt es nicht mehr.'));
  return { row, data: row.data as unknown as BackupData, saved: row.idMap as IdMap };
}

export async function previewRestore(
  ctx: BotContext,
  guild: Guild,
  actorId: string,
  id: string,
): Promise<BackupPreview> {
  await assertAdministrator(guild, actorId);
  const { data, saved } = await loadBackup(ctx, guild, id);
  const plan = planRestore(guild, data, saved);
  return {
    roles: plan.roles.map((r) => r.name),
    channels: plan.channels.map((c) => c.name),
    reducedRoles: plan.reducedRoles,
  };
}

/** Prüft und startet; die Arbeit läuft danach weiter und meldet ihren Stand am Backup. */
export async function startRestore(
  ctx: BotContext,
  guild: Guild,
  actorId: string,
  id: string,
  settings: boolean,
): Promise<void> {
  await assertAdministrator(guild, actorId);
  const rt = await ctx.settings.get(guild.id);
  if (!rt.settings.enabled.backups) throw new UserError(t('Das Modul „Server-Backup“ ist ausgeschaltet.'));
  const own = guild.members.me?.permissions;
  if (!own?.has([P.ManageRoles, P.ManageChannels]))
    throw new UserError(t('Mir fehlen die Rechte „Rollen verwalten“ und „Kanäle verwalten“.'));
  const { data, saved } = await loadBackup(ctx, guild, id);
  if (!(await ctx.redis.set(lockKey(guild.id), id, 'EX', LOCK_SECONDS, 'NX')))
    throw new UserError(t('Auf diesem Server läuft schon eine Wiederherstellung.'));
  void restore(ctx, guild, { id, data, saved, actorId, settings })
    .catch((err: unknown) =>
      ctx.logger.error({ err, guildId: guild.id, id }, 'Wiederherstellung fehlgeschlagen'),
    )
    .finally(() => ctx.redis.del(lockKey(guild.id)).catch(() => undefined));
}

class StopRestore extends Error {}

async function step<T>(what: string, notes: string[], fn: () => Promise<T>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new StopRestore(
                t(
                  'Discord bremst gerade. Starte die Wiederherstellung später noch einmal, sie macht dort weiter.',
                ),
              ),
            ),
          STEP_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (err) {
    if (err instanceof StopRestore) throw err;
    const code = errorCode(err);
    if (code === 30005 || code === 30013)
      throw new StopRestore(t('Der Server hat die Höchstzahl an Rollen oder Kanälen erreicht.'));
    notes.push(
      t('„{name}“ konnte nicht angelegt werden: {error}', {
        name: what,
        error: (err as Error).message.slice(0, 150),
      }),
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function restore(
  ctx: BotContext,
  guild: Guild,
  job: { id: string; data: BackupData; saved: IdMap; actorId: string; settings: boolean },
): Promise<BackupRestoreState> {
  const plan = planRestore(guild, job.data, job.saved);
  const map: IdMap = { ...plan.map };
  const state: BackupRestoreState = {
    state: 'running',
    done: 0,
    total: plan.roles.length + plan.channels.length,
    startedAt: new Date().toISOString(),
    roles: 0,
    channels: 0,
    notes: [],
  };
  const save = () =>
    ctx.prisma.guildBackup.updateMany({
      where: { id: job.id, guildId: guild.id },
      data: { idMap: map, restore: state as object },
    });
  // Nach jedem Schritt gesichert: Ein abgebrochener Lauf legt beim nächsten Mal nichts doppelt an
  const progress = async () => {
    state.done++;
    await save();
    if (state.done % 5 === 0) await notifyDashboard(ctx, guild.id, job.id);
  };
  const { notes } = state;
  const { role: rolePerms, overwrite: channelPerms } = grantable(guild);
  const reason = t('Backup wiederhergestellt');
  await save();
  await notifyDashboard(ctx, guild.id, job.id);
  try {
    for (const r of plan.roles) {
      const created = await step(r.name, notes, () =>
        guild.roles.create({
          name: r.name,
          colors: { primaryColor: r.color },
          hoist: r.hoist,
          mentionable: r.mentionable,
          permissions: BigInt(r.permissions) & rolePerms,
          reason,
        }),
      );
      if (created) {
        map[r.id] = created.id;
        state.roles++;
      }
      await progress();
    }
    if (plan.reducedRoles.length)
      notes.push(
        t('Ohne ihre höheren Rechte zurück, weil ich sie selbst nicht habe: {list}', {
          list: plan.reducedRoles.slice(0, 20).join(', '),
        }),
      );
    if (state.roles > 1) {
      const positions = plan.roles
        .filter((r) => map[r.id])
        .map((r, i) => ({ role: map[r.id]!, position: i + 1 }));
      await guild.roles.setPositions(positions).catch(() => undefined);
    }
    if (state.roles)
      notes.push(t('Neue Rollen stehen ganz unten in der Rollenliste und sind noch niemandem zugewiesen.'));

    const loosened: string[] = [];
    for (const c of plan.channels) {
      const built = overwritesFor(ctx, guild, c, map, channelPerms);
      const type = targetType(guild, c.type);
      if (built.exposed) {
        // Lieber fehlt ein Kanal, als dass ein privater für alle sichtbar wird
        notes.push(
          t('„{name}“ wurde ausgelassen, weil ich den Zugriff nicht einschränken könnte.', { name: c.name }),
        );
        await progress();
        continue;
      }
      if (built.lost) loosened.push(c.name);
      const created = await step(c.name, notes, () =>
        guild.channels.create({
          ...channelOptions(guild, c, type),
          parent: c.parentId ? (map[c.parentId] ?? null) : null,
          permissionOverwrites: built.list,
          reason,
        }),
      );
      if (created) {
        map[c.id] = created.id;
        state.channels++;
        if (type !== c.type)
          notes.push(
            t('„{name}“ ist jetzt ein anderer Kanaltyp, weil der Server keine Community ist.', {
              name: c.name,
            }),
          );
      }
      await progress();
    }
    if (loosened.length)
      notes.push(
        t('Prüfe hier die Kanalrechte, einige ließen sich nicht übernehmen: {list}', {
          list: loosened.slice(0, 20).join(', '),
        }),
      );

    await repointSettings(ctx, guild.id, map);
    if (job.settings) await restoreSettings(ctx, guild, job.data, map, job.actorId, notes);
    state.state = 'done';
  } catch (err) {
    state.state = 'failed';
    notes.push(
      err instanceof StopRestore
        ? err.message
        : t('Unerwarteter Fehler. Starte die Wiederherstellung noch einmal.'),
    );
    // Auch nach einem Abbruch sollen die Einstellungen zu den schon angelegten Kanälen passen
    await repointSettings(ctx, guild.id, map).catch((e: unknown) =>
      ctx.logger.warn({ err: e, guildId: guild.id }, 'Einstellungen nicht angepasst'),
    );
    if (!(err instanceof StopRestore)) throw err;
  } finally {
    state.finishedAt = new Date().toISOString();
    await save();
    ctx.settings.invalidate(guild.id);
    for (const scope of ['general', 'tickets', 'camOnly', 'statChannels'])
      await ctx.redis.publish(CHANNELS.configInvalidate, JSON.stringify({ guildId: guild.id, scope }));
    await notifyDashboard(ctx, guild.id, job.id);
  }
  return state;
}

function channelOptions(guild: Guild, c: BackupChannel, type: number): GuildChannelCreateOptions {
  const voice = type === ChannelType.GuildVoice || type === ChannelType.GuildStageVoice;
  const text = !voice && type !== ChannelType.GuildCategory;
  return {
    name: c.name,
    type: type as GuildChannelCreateOptions['type'],
    position: c.position,
    ...(text && c.topic && { topic: c.topic.slice(0, 1024) }),
    ...(text && c.nsfw && { nsfw: true }),
    ...(text && c.slowmode && { rateLimitPerUser: c.slowmode }),
    ...(voice && c.bitrate && { bitrate: Math.min(c.bitrate, guild.maximumBitrate) }),
    ...(voice && c.userLimit && { userLimit: c.userLimit }),
    ...(type === ChannelType.GuildForum && c.tags?.length && { availableTags: c.tags }),
  };
}

/**
 * Kanalrechte mit neuen Rollen-IDs und nur mit Rechten, die der Bot selbst hat.
 * `lost`: Ein Verbot ließ sich nicht übernehmen. `exposed`: Dadurch würde der Kanal sichtbar.
 */
function overwritesFor(ctx: BotContext, guild: Guild, c: BackupChannel, map: IdMap, allowed: bigint) {
  const list: OverwriteResolvable[] = [];
  let lost = false;
  let exposed = false;
  let hidden = false;
  for (const o of c.overwrites) {
    // Rollen von Bots und Integrationen stehen nicht im Backup, sind aber vielleicht noch da
    const id = map[o.roleId] ?? (guild.roles.cache.has(o.roleId) ? o.roleId : undefined);
    const deny = BigInt(o.deny);
    const missing = id ? deny & ~allowed : deny;
    if (missing) lost = true;
    if (missing & P.ViewChannel) exposed = true;
    if (!id) continue;
    if (deny & (P.ViewChannel | P.Connect)) hidden = true;
    list.push({ id, type: OverwriteType.Role, allow: BigInt(o.allow) & allowed, deny: deny & allowed });
  }
  // Sonst sperrt sich der Bot aus privaten Kanälen aus und könnte darin nichts mehr anlegen
  if (hidden && !guild.members.me?.permissions.has(P.Administrator))
    list.push({
      id: ctx.client.user!.id,
      type: OverwriteType.Member,
      allow: (P.ViewChannel | P.Connect | P.SendMessages | P.ManageChannels) & allowed,
    });
  return { list, lost, exposed };
}

/** Lenkt vorhandene Einstellungen von verschwundenen auf die neu angelegten Kanäle und Rollen um. */
async function repointSettings(ctx: BotContext, guildId: string, full: IdMap): Promise<void> {
  const map = Object.fromEntries(Object.entries(full).filter(([from, to]) => from !== to));
  if (Object.keys(map).length === 0) return;
  const where = { guildId };
  const { prisma } = ctx;
  for (const m of await prisma.guildModule.findMany({ where })) {
    const config = remapIds(m.config, map);
    if (JSON.stringify(config) !== JSON.stringify(m.config))
      await prisma.guildModule.update({
        where: { guildId_module: { guildId, module: m.module } },
        data: { config: config as object },
      });
  }
  for (const c of BACKUP_COLLECTIONS)
    for (const row of await table(prisma, c).findMany({ where })) {
      const before = withoutNull(
        pickFields(
          row,
          COLLECTIONS[c].fields.filter((f) => f !== 'runAt'),
        ),
      );
      const after = remapIds(before, map);
      if (JSON.stringify(after) === JSON.stringify(before)) continue;
      // Die alte Nachricht ist mit ihrem Kanal verschwunden
      const gone =
        before.channelId !== after.channelId
          ? c === 'reactionRole'
            ? { messageId: null }
            : c === 'stickyMessage'
              ? { lastMessageId: null }
              : {}
          : {};
      await table(prisma, c).update({ where: { id: row.id }, data: { ...after, ...gone } });
    }
  for (const p of await prisma.commandPermission.findMany({ where })) {
    const lists = {
      allowedRoleIds: p.allowedRoleIds,
      deniedRoleIds: p.deniedRoleIds,
      allowedChannelIds: p.allowedChannelIds,
      deniedChannelIds: p.deniedChannelIds,
    };
    const data = remapIds(lists, map);
    if (JSON.stringify(data) !== JSON.stringify(lists))
      await prisma.commandPermission.update({
        where: { guildId_command: { guildId, command: p.command } },
        data,
      });
  }
}

/** Setzt die Moduleinstellungen auf den Stand des Backups und ergänzt fehlende Einträge. */
async function restoreSettings(
  ctx: BotContext,
  guild: Guild,
  data: BackupData,
  map: IdMap,
  actorId: string,
  notes: string[],
): Promise<void> {
  const guildId = guild.id;
  const { prisma } = ctx;
  const { entitlements } = await ctx.settings.get(guildId);
  for (const { key, name } of MODULES) {
    // Das Backup-Modul selbst bleibt, wie es ist
    if (key === 'backups') continue;
    if (isConfigurableModule(key) && data.settings.configs[key]) {
      const parsed = MODULE_CONFIG_SCHEMAS[key].safeParse(remapIds(data.settings.configs[key], map));
      if (parsed.success) {
        try {
          // Das Backup kann aus einem höheren Tarif stammen
          assertModuleLimits(entitlements, key, parsed.data);
        } catch (err) {
          if (!(err instanceof EntitlementError)) throw err;
          notes.push(
            t('{module}: Einstellungen nicht übernommen, weil sie über dem Limit deines Tarifs liegen.', {
              module: t(name),
            }),
          );
          continue;
        }
        await saveModuleConfig(prisma, guildId, key, parsed.data as never, actorId);
      }
    }
    const enabled = data.settings.enabled[key];
    if (typeof enabled === 'boolean') await setModuleEnabled(prisma, guildId, key, enabled, actorId);
  }
  const regexMax = getLimit(entitlements, 'automod.regexRules');
  for (const c of BACKUP_COLLECTIONS) {
    const { key, limit, label } = COLLECTIONS[c];
    const present = (await table(prisma, c).findMany({ where: { guildId } })) as Record<string, unknown>[];
    const max = getLimit(entitlements, limit);
    let skipped = 0;
    let added = 0;
    for (const saved of data.settings.collections[c] ?? []) {
      const row = remapIds(saved, map);
      if (present.some((p) => key.every((k) => p[k] === row[k]))) continue;
      // Einmalige Nachricht, deren Zeitpunkt vorbei ist: würde sonst sofort verschickt
      if (c === 'scheduledMessage' && !row.cron && !(new Date(row.runAt as string).getTime() > Date.now()))
        continue;
      const regexFull =
        c === 'automodRule' &&
        row.type === 'regex' &&
        regexMax >= 0 &&
        present.filter((p) => p.type === 'regex').length >= regexMax;
      const tooManyRoles =
        c === 'reactionRole' &&
        (row.options as unknown[]).length > getLimit(entitlements, 'reactionRoles.rolesPerMessage');
      if (regexFull || tooManyRoles || (max >= 0 && present.length >= max)) {
        skipped++;
        continue;
      }
      const extra =
        c === 'customCommand'
          ? { createdBy: actorId }
          : c === 'scheduledMessage'
            ? {
                nextRunAt: row.cron
                  ? nextCronRun(row.cron as string, row.timezone as string)
                  : row.runAt && new Date(row.runAt as string),
              }
            : {};
      await table(prisma, c).create({ data: withoutNull({ ...row, ...extra, guildId }) });
      present.push(row);
      added++;
    }
    if (skipped)
      notes.push(
        t('{label}: {n} nicht übernommen, weil das Limit deines Tarifs erreicht ist.', {
          label: label(),
          n: skipped,
        }),
      );
    if (added && c === 'reactionRole')
      notes.push(t('Reaction Roles sind wieder angelegt. Veröffentliche sie im Dashboard neu.'));
  }
}

/* ------------------------------------------------------------------ Automatik */

export async function sweepBackups(ctx: BotContext): Promise<void> {
  const rows = await ctx.prisma.guildModule.findMany({
    where: {
      module: 'backups',
      guildId: { in: [...ctx.client.guilds.cache.keys()] },
      config: { path: ['interval'], not: 'off' },
    },
    select: { guildId: true },
  });
  for (const { guildId } of rows) {
    const guild = ctx.client.guilds.cache.get(guildId);
    if (!guild?.available) continue;
    try {
      const rt = await ctx.settings.get(guildId);
      const { interval } = rt.settings.configs.backups;
      if (!rt.settings.enabled.backups || interval === 'off') continue;
      if (!hasFeature(rt.entitlements, 'backups.auto')) continue;
      const last = await ctx.prisma.guildBackup.findFirst({
        where: { guildId, automatic: true },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      const days = interval === 'daily' ? 1 : 7;
      // Eine halbe Stunde Spielraum, damit der stündliche Takt sich nicht immer weiter verschiebt
      if (last && Date.now() - last.createdAt.getTime() < days * 86_400_000 - 1_800_000) continue;
      await withLocale(rt.settings.configs.general.language, () =>
        createBackup(ctx, guild, {
          actorId: ctx.client.user!.id,
          name: t('Automatisches Backup'),
          automatic: true,
        }),
      );
    } catch (err) {
      if (!(err instanceof UserError))
        ctx.logger.warn({ err, guildId }, 'Automatisches Backup fehlgeschlagen');
    }
  }
}

export async function startBackups(ctx: BotContext): Promise<void> {
  // Ein Neustart mitten in der Wiederherstellung: als abgebrochen melden und die Sperre lösen
  const stuck = await ctx.prisma.guildBackup.findMany({
    where: {
      guildId: { in: [...ctx.client.guilds.cache.keys()] },
      restore: { path: ['state'], equals: 'running' },
    },
    select: { id: true, guildId: true, restore: true },
  });
  for (const row of stuck) {
    const state = row.restore as unknown as BackupRestoreState;
    await withLocale(ctx.settings.localeOf(row.guildId), async () => {
      const note = t(
        'Der Bot wurde neu gestartet. Starte die Wiederherstellung noch einmal, sie macht dort weiter.',
      );
      await ctx.prisma.guildBackup.update({
        where: { id: row.id },
        data: {
          restore: {
            ...state,
            state: 'failed',
            finishedAt: new Date().toISOString(),
            notes: [...state.notes, note],
          },
        },
      });
    });
    await ctx.redis.del(lockKey(row.guildId));
  }
  const run = () =>
    void sweepBackups(ctx).catch((err: unknown) =>
      ctx.logger.warn({ err }, 'Durchlauf der Backups fehlgeschlagen'),
    );
  setInterval(run, SWEEP_MS).unref();
}
