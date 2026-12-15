import '@nexora/config'; // setzt den AsyncLocalStorage-Resolver für t()
import { registerCatalog } from '@nexora/shared';
import { EN_API } from '@nexora/shared/i18n/en/api';
import { EN_COMMON } from '@nexora/shared/i18n/en/common';

registerCatalog('en', { ...EN_COMMON, ...EN_API });
