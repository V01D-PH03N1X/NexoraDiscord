import type { ModuleKey } from '@nexora/shared';
import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';

export interface SlashCommand {
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  /** Modul, das aktiviert sein muss (sonst wird der Befehl abgelehnt). */
  module?: ModuleKey;
  execute(ctx: BotContext, interaction: ChatInputCommandInteraction<'cached'>): Promise<unknown>;
  autocomplete?(ctx: BotContext, interaction: AutocompleteInteraction<'cached'>): Promise<unknown>;
}
