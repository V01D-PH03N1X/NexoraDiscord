import { adminCommands } from './admin.js';
import { communityCommands } from './community.js';
import { infoCommands } from './info.js';
import { moderationCommands } from './moderation.js';
import type { SlashCommand } from './types.js';

export const COMMANDS: SlashCommand[] = [...moderationCommands, ...infoCommands, ...communityCommands, ...adminCommands];
export const COMMAND_MAP = new Map(COMMANDS.map((c) => [c.data.name, c]));
