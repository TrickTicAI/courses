import { createHash, timingSafeEqual } from 'node:crypto';
import { isNull, eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting, setSetting } from '../../../platform/settings';
import { administrative, audit, createCredentialUser, type Locale } from '../../accounts';
import { installation } from '../db/schema';
export async function setupStatus() {
  const [row] = await db().select().from(installation).limit(1);
  const state = row?.completedAt ? 'completed' : row ? 'claimed' : 'unclaimed';
  return {
    state,
    codeConfigured: Boolean(process.env.SETUP_CODE),
    ownerEmailLocked: Boolean(process.env.SETUP_OWNER_EMAIL?.trim()),
  } as const;
}
const digest = (value: string) => createHash('sha256').update(value).digest();
export async function claim(
  input: { code: string; email: string; name: string; password: string },
  locale: Locale,
) {
  const code = process.env.SETUP_CODE;
  const locked = process.env.SETUP_OWNER_EMAIL?.trim().toLowerCase();
  if (
    !code ||
    !timingSafeEqual(digest(input.code), digest(code)) ||
    (locked && locked !== input.email)
  )
    throw new ApiProblem(403, 'setup_denied');
  return db().transaction(async (tx) => {
    const [row] = await tx.insert(installation).values({ id: 1 }).onConflictDoNothing().returning();
    if (
      !row ||
      (await tx.select({ id: user.id }).from(user).where(eq(user.role, 'owner')).limit(1)).length
    )
      throw new ApiProblem(403, 'setup_denied');
    const owner = await createCredentialUser(tx, input, 'owner', true, locale);
    await audit(tx, owner.id, 'setup.claim', owner.id);
    return { id: owner.id };
  });
}
export function complete(headers: Headers) {
  return administrative(headers, true, async (tx, actor) => {
    const [row] = await tx
      .update(installation)
      .set({ completedAt: new Date() })
      .where(isNull(installation.completedAt))
      .returning();
    if (!row) throw new ApiProblem(409, 'setup_locked');
    await setSetting('auth.signup', (await getSetting('settings.signupMode', tx)) === 'open', tx);
    await audit(tx, actor.id, 'setup.complete', 'installation');
    return { ok: true } as const;
  });
}
