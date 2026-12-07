import { setting } from '../../platform/settings/definition';
import { providerConfig } from './model';
export const settings = { 'ai-writing.provider': setting(providerConfig.nullable(), null, true) };
