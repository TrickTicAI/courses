import { z } from 'zod';
import { localeCodes } from './locales.gen';

export const interfaceLanguage = z.enum(localeCodes);
