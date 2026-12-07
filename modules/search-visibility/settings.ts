import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const settings = { 'search-visibility.hidden': setting(z.boolean(), false) };
