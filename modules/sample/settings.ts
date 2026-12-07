import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const settings = { 'sample.enabled': setting(z.boolean(), true) };
