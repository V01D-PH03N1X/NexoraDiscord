import { botEnvSchema, createLogger, loadEnv } from '@nexora/config';
import { REST, Routes } from 'discord.js';
import { COMMANDS } from './commands/index.js';
import { localizeCommands } from './commands/localize.js';
import './lib/i18n.js';

/** Registriert alle Slash Commands global (oder in DEV_GUILD_ID für sofortige Tests). */
const env = loadEnv(botEnvSchema);
const logger = createLogger('deploy-commands', env.LOG_LEVEL);
const rest = new REST({ version: '10' }).setToken(env.DISCORD_BOT_TOKEN);
const body = localizeCommands(COMMANDS.map((c) => c.data.toJSON()));
const route = env.DEV_GUILD_ID
  ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DEV_GUILD_ID)
  : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
await rest.put(route, { body });
logger.info(
  { count: body.length, scope: env.DEV_GUILD_ID ? `guild ${env.DEV_GUILD_ID}` : 'global' },
  'Slash Commands registriert',
);
