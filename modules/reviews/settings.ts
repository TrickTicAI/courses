import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const settings = { 'reviews.public': setting(z.boolean(), false) };
