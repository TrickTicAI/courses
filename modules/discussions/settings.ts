import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const settings = { 'discussions.enabled': setting(z.boolean(), true) };
