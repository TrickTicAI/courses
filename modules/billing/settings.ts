import { z } from 'zod';
import { setting } from '../../platform/settings/definition';
export const sellingSettings = z.object({
  taxMode: z.enum(['manual', 'stripe']),
  taxBehavior: z.enum(['inclusive', 'exclusive']),
  rateBps: z.int().min(0).max(10000),
  sellerName: z.string().trim().max(180),
  sellerAddress: z.string().trim().max(400),
  sellerTaxId: z.string().trim().max(80),
  recoveryEnabled: z.boolean(),
  affiliateEnabled: z.boolean(),
  affiliateDays: z.int().min(1).max(365),
  commissionBps: z.int().min(0).max(10000),
});
export const growKeys = z.object({
  userId: z.string().trim().min(1).max(128),
  pageCode: z.string().trim().min(1).max(128),
  sandbox: z.boolean(),
});
export const settings = {
  'billing.grow': setting(growKeys.nullable(), null, true),
  'billing.selling': setting(sellingSettings, {
    taxMode: 'manual',
    taxBehavior: 'inclusive',
    rateBps: 0,
    sellerName: '',
    sellerAddress: '',
    sellerTaxId: '',
    recoveryEnabled: false,
    affiliateEnabled: false,
    affiliateDays: 30,
    commissionBps: 1000,
  }),
};
