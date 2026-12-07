import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
import { language, siteLinks } from './model';
export const settings = {
  'pages.links': setting(z.record(language, siteLinks), {}),
};
