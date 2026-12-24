import { adminCommands } from './admin.js';
import { communityCommands } from './community.js';
import { funCommands } from './fun.js';
import { infoCommands } from './info.js';
import { moderationCommands } from './moderation.js';
import type { SlashCommand } from './types.js';
import { birthdayCommands } from './birthday.js';
import { ticketCommands } from './ticket.js';
import { voiceCommands } from './voice.js';

export const COMMANDS: SlashCommand[] = [
  ...moderationCommands,
  ...infoCommands,
  ...funCommands,
  ...communityCommands,
  ...adminCommands,
  ...voiceCommands,
  ...birthdayCommands,
  ...ticketCommands,
];
export const COMMAND_MAP = new Map(COMMANDS.map((c) => [c.data.name, c]));
