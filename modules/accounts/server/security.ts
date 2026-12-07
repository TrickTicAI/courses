import { eq } from 'drizzle-orm';
import { z } from '@hono/zod-openapi';
import { session, twoFactor, user, verification } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { oidcConfig, providerId } from '../../../platform/auth/oidc';
import { getSetting, setSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { administrative, audit } from './identity';

export const policyInput = z.object({
  required: z.boolean(),
  provider: oidcConfig.extend({ clientSecret: z.string().max(2048) }).nullable(),
});
export async function securityPolicy(headers: Headers) {
  return administrative(headers, true, async (tx) => {
    const saved = await getSetting('accounts.oidc', tx);
    return {
      required: await getSetting('accounts.adminTwoStep', tx),
      provider: saved
        ? {
            name: saved.name,
            issuer: saved.issuer,
            clientId: saved.clientId,
            callback: new URL('/api/auth/callback/' + providerId(saved.issuer), bootstrap().APP_URL)
              .href,
          }
        : null,
    };
  });
}
export function savePolicy(headers: Headers, input: z.infer<typeof policyInput>) {
  return administrative(headers, true, async (tx, actor) => {
    const previous = await getSetting('accounts.oidc', tx),
      p = input.provider;
    const secret =
      p?.clientSecret ||
      (p && p.issuer === previous?.issuer && p.clientId === previous.clientId
        ? previous.clientSecret
        : '');
    if (p && !secret) throw new ApiProblem(400, 'invalid_input');
    await setSetting('accounts.oidc', p ? { ...p, clientSecret: secret } : null, tx);
    await setSetting('accounts.adminTwoStep', input.required, tx);
    await audit(tx, actor.id, 'accounts.sign-in-policy', 'school');
    return { ok: true } as const;
  });
}
export function resetFactor(headers: Headers, id: string) {
  return administrative(headers, false, async (tx, actor) => {
    const [target] = await tx.select().from(user).where(eq(user.id, id)).for('update');
    if (!target) throw new ApiProblem(404, 'not_found');
    if (actor.role !== 'owner' && target.role !== 'learner') throw new ApiProblem(403, 'forbidden');
    await tx.delete(twoFactor).where(eq(twoFactor.userId, id));
    await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, id));
    await tx.delete(session).where(eq(session.userId, id));
    await tx.delete(verification).where(eq(verification.value, id));
    await audit(tx, actor.id, 'accounts.reset-second-step', id);
    return { ok: true } as const;
  });
}
