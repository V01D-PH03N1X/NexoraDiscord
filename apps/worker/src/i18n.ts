import '@nexora/config'; // setzt den AsyncLocalStorage-Resolver für t()
import { registerCatalog } from '@nexora/shared';
import { EN_BOT } from '@nexora/shared/i18n/en/bot';
import { EN_COMMON } from '@nexora/shared/i18n/en/common';

// Der Worker sendet dieselben Texte wie der Bot (Erinnerungen, Feeds, Geburtstage …)
registerCatalog('en', { ...EN_COMMON, ...EN_BOT });
