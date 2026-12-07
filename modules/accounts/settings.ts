import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
import { oidcConfig } from '../../platform/auth/oidc';
export const settings = {
  'accounts.oidc': setting(oidcConfig.nullable(), null, true),
  'accounts.adminTwoStep': setting(z.boolean(),false),
};
