/* eslint-disable no-console -- CLI-Werkzeug: Ausgabe auf stdout ist gewollt */
import { botEnvSchema, loadEnv } from '@nexora/config';
import { disconnectPrisma, getPrisma, loadGuildSettings } from '@nexora/database';
import { cacheKeys, MODULE_COMMANDS, type ModuleKey } from '@nexora/shared';
import {
  REST,
  Routes,
  type APIApplication,
  type APIGuildMember,
  type APIRole,
  type APIUser,
  type RESTGetAPIGatewayBotResult,
  type RESTGetAPICurrentUserGuildsResult,
} from 'discord.js';
import { Redis } from 'ioredis';
import { COMMANDS } from './commands/index.js';
import {
  highestRolePosition,
  memberPermissions,
  missingPermissions,
  privilegedIntents,
} from './lib/diagnostics.js';

/**
 * Diagnose gegen den echten Betrieb: Discord-Token, privilegierte Intents, Slash-Commands,
 * Rechte und Rollenposition pro Server, Datenbank, Migrationen, Redis und Shard-Heartbeats.
 *
 *   docker compose run --rm bot node apps/bot/dist/doctor.js [--guild <id>] [--send-test <kanal-id>]
 *
 * Ändert nichts – außer mit --send-test (sendet und löscht eine Testnachricht).
 */
const args = process.argv.slice(2);
const argValue = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const onlyGuild = argValue('--guild');
const sendTest = argValue('--send-test');

let errors = 0;
let warnings = 0;
const ok = (msg: string) => console.log(`  ✔ ${msg}`);
const warn = (msg: string) => {
  warnings++;
  console.log(`  ! ${msg}`);
};
const fail = (msg: string) => {
  errors++;
  console.log(`  ✖ ${msg}`);
};
const section = (title: string) => console.log(`\n${title}`);

section('Konfiguration');
const env = (() => {
  try {
    const e = loadEnv(botEnvSchema);
    ok('Umgebungsvariablen gültig');
    return e;
  } catch (err) {
    fail((err as Error).message);
    process.exit(1);
  }
})();

const rest = new REST({ version: '10' }).setToken(env.DISCORD_BOT_TOKEN);
const prisma = getPrisma(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });

/* --------------------------------------------------------------- Discord */
section('Discord');
let botId = '';
try {
  const me = (await rest.get(Routes.user('@me'))) as APIUser;
  botId = me.id;
  ok(`Token gültig – angemeldet als ${me.username} (${me.id})`);
  if (me.id !== env.DISCORD_CLIENT_ID)
    fail(`DISCORD_CLIENT_ID (${env.DISCORD_CLIENT_ID}) passt nicht zur Bot-ID ${me.id}`);
} catch (err) {
  fail(`Token ungültig oder Discord nicht erreichbar: ${(err as Error).message}`);
}

if (botId) {
  try {
    const app = (await rest.get(Routes.currentApplication())) as APIApplication;
    const intents = privilegedIntents(app.flags ?? 0);
    if (intents.members) ok('Privilegierter Intent „Server Members“ aktiv');
    else
      fail(
        'Intent „Server Members“ ist im Developer Portal (Bot → Privileged Gateway Intents) NICHT aktiviert – der Bot kann sich so nicht verbinden',
      );
    if (intents.messageContent) ok('Privilegierter Intent „Message Content“ aktiv');
    else
      fail(
        'Intent „Message Content“ ist im Developer Portal NICHT aktiviert – der Bot kann sich so nicht verbinden',
      );
  } catch (err) {
    warn(`Anwendungsdaten nicht lesbar: ${(err as Error).message}`);
  }

  try {
    const gw = (await rest.get(Routes.gatewayBot())) as RESTGetAPIGatewayBotResult;
    ok(
      `Gateway: empfohlen ${gw.shards} Shard(s), Identify-Parallelität ${gw.session_start_limit.max_concurrency}, verbleibende Sessions ${gw.session_start_limit.remaining}/${gw.session_start_limit.total}`,
    );
    if (typeof env.SHARD_COUNT === 'number' && env.SHARD_COUNT < gw.shards)
      fail(`SHARD_COUNT=${env.SHARD_COUNT} ist kleiner als die von Discord geforderten ${gw.shards}`);
    if (gw.session_start_limit.remaining < 10)
      warn('Kaum noch Session-Starts übrig – häufige Neustarts vermeiden (Limit wird täglich zurückgesetzt)');
  } catch (err) {
    warn(`Gateway-Informationen nicht lesbar: ${(err as Error).message}`);
  }

  try {
    const route = env.DEV_GUILD_ID
      ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID)
      : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
    const registered = new Set(((await rest.get(route)) as { name: string }[]).map((c) => c.name));
    const missing = COMMANDS.map((c) => c.data.name).filter((n) => !registered.has(n));
    if (missing.length === 0)
      ok(`Alle ${COMMANDS.length} Slash-Commands registriert${env.DEV_GUILD_ID ? ' (Dev-Server)' : ''}`);
    else
      fail(
        `Nicht registriert: ${missing.map((n) => `/${n}`).join(', ')} → node apps/bot/dist/deploy-commands.js ausführen`,
      );
  } catch (err) {
    warn(`Slash-Commands nicht lesbar: ${(err as Error).message}`);
  }
}

/* --------------------------------------------------------------- Datenbank & Redis */
section('Datenbank & Redis');
let dbOk = false;
try {
  await prisma.$queryRaw`SELECT 1`;
  dbOk = true;
  ok('PostgreSQL erreichbar');
  const rows = await prisma.$queryRaw<
    { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]
  >`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at`;
  const failed = rows.filter((r) => !r.finished_at && !r.rolled_back_at);
  if (failed.length) fail(`Fehlgeschlagene Migration(en): ${failed.map((r) => r.migration_name).join(', ')}`);
  else ok(`${rows.length} Migrationen angewendet (zuletzt ${rows.at(-1)?.migration_name ?? '–'})`);
} catch (err) {
  fail(`PostgreSQL: ${(err as Error).message.split('\n')[0]}`);
}
try {
  await redis.connect();
  if ((await redis.ping()) === 'PONG') ok('Redis erreichbar');
  const raw = await redis.hgetall(cacheKeys.shardStatus);
  const shards = Object.entries(raw).map(([id, v]) => ({
    id,
    ...(JSON.parse(v) as { status: string; updatedAt: number; guilds: number }),
  }));
  if (shards.length === 0) warn('Keine Shard-Heartbeats – läuft der Bot-Container?');
  for (const s of shards) {
    const age = Math.round((Date.now() - s.updatedAt) / 1000);
    if (s.status === 'ready' && age < 120)
      ok(`Shard ${s.id}: verbunden, ${s.guilds} Server, Heartbeat vor ${age} s`);
    else fail(`Shard ${s.id}: Status „${s.status}“, letzter Heartbeat vor ${age} s – Bot-Logs prüfen`);
  }
} catch (err) {
  fail(`Redis: ${(err as Error).message}`);
}

/* --------------------------------------------------------------- Server */
if (botId) {
  section('Server');
  try {
    let guilds = (await rest.get(Routes.userGuilds(), {
      query: new URLSearchParams({ limit: '200' }),
    })) as RESTGetAPICurrentUserGuildsResult;
    if (onlyGuild) guilds = guilds.filter((g) => g.id === onlyGuild);
    if (guilds.length === 0)
      warn(
        onlyGuild
          ? `Der Bot ist nicht auf Server ${onlyGuild}`
          : 'Der Bot ist auf keinem Server – über den Einladungslink im Dashboard hinzufügen',
      );
    const limited = guilds.slice(0, onlyGuild ? 1 : 25);
    if (guilds.length > limited.length)
      warn(
        `Prüfe nur die ersten ${limited.length} von ${guilds.length} Servern (mit --guild <id> gezielt prüfen)`,
      );
    for (const g of limited) {
      const [member, roles, full] = await Promise.all([
        rest.get(Routes.guildMember(g.id, botId)) as Promise<APIGuildMember>,
        rest.get(Routes.guildRoles(g.id)) as Promise<APIRole[]>,
        rest.get(Routes.guild(g.id)) as Promise<{ owner_id: string }>,
      ]);
      const perms = memberPermissions(g.id, full.owner_id, botId, member.roles, roles);
      const missing = missingPermissions(perms);
      if (missing.length === 0) ok(`${g.name}: alle benötigten Rechte vorhanden`);
      else fail(`${g.name}: fehlende Rechte: ${missing.join(', ')}`);

      if (dbOk) {
        const row = await prisma.guild.findUnique({ where: { id: g.id }, select: { botPresent: true } });
        if (!row?.botPresent)
          warn(
            `${g.name}: in der Datenbank nicht als „Bot vorhanden“ markiert – wird beim nächsten Bot-Start bzw. Beitritt korrigiert`,
          );
        // Konfigurierte Rollen, die über der Bot-Rolle liegen, kann der Bot nicht vergeben
        const s = await loadGuildSettings(prisma, g.id);
        const top = highestRolePosition(member.roles, roles);
        const configured = [
          ...s.configs.autoroles.roles.map((r) => r.roleId),
          ...s.configs.levels.roleRewards.map((r) => r.roleId),
          ...(s.configs.birthdays.roleId ? [s.configs.birthdays.roleId] : []),
        ];
        const tooHigh = roles.filter((r) => configured.includes(r.id) && r.position >= top);
        if (tooHigh.length)
          fail(
            `${g.name}: Rolle(n) ${tooHigh.map((r) => `„${r.name}“`).join(', ')} liegen über der Bot-Rolle – in den Servereinstellungen die Bot-Rolle nach oben ziehen`,
          );
        if (s.enabled.tempChannels && s.configs.tempChannels.generators.length === 0)
          warn(`${g.name}: Temp Voice ist aktiv, aber ohne Generator`);
        const off = (Object.keys(MODULE_COMMANDS) as ModuleKey[]).filter((m) => !s.enabled[m]);
        if (off.length)
          warn(
            `${g.name}: ausgeschaltete Module und ihre Befehle: ${off
              .map((m) => `${m} (${MODULE_COMMANDS[m]!.map((c) => `/${c}`).join(' ')})`)
              .join(', ')}`,
          );
        if (s.platformDisabled.length)
          warn(`${g.name}: per Notschalter abgeschaltet: ${s.platformDisabled.join(', ')}`);
      }
    }
  } catch (err) {
    fail(`Server nicht lesbar: ${(err as Error).message}`);
  }
}

/* --------------------------------------------------------------- Schreibtest */
if (sendTest && botId) {
  section('Schreibtest');
  try {
    const msg = (await rest.post(Routes.channelMessages(sendTest), {
      body: { content: '🔧 Yukora-Diagnose: Testnachricht (wird sofort gelöscht).' },
    })) as { id: string };
    await rest.delete(Routes.channelMessage(sendTest, msg.id));
    ok(`Nachricht in Kanal ${sendTest} gesendet und gelöscht`);
  } catch (err) {
    fail(`Schreibtest fehlgeschlagen: ${(err as Error).message}`);
  }
}

console.log(`\n${errors === 0 ? '✔' : '✖'} ${errors} Fehler, ${warnings} Warnung(en)`);
await disconnectPrisma().catch(() => undefined);
redis.disconnect();
process.exit(errors === 0 ? 0 : 1);
