import { eq } from 'drizzle-orm';
import { getAuth } from './index';
import { db } from '../db';
import { session } from '../db/schema';
import { getSetting } from '../settings';
export async function appSession(headers: Headers) {
  const signed = await (await getAuth()).api.getSession({ headers });
  if (!signed || signed.user.banned) return null;
  const privileged = ['owner', 'admin'].includes(signed.user.role ?? '');
  let needsSecondStep = false;
  if (privileged && (await getSetting('accounts.adminTwoStep'))) {
    const [proof] = await db()
      .select({ verified: session.secondStepVerified })
      .from(session)
      .where(eq(session.id, signed.session.id));
    needsSecondStep = !signed.user.twoFactorEnabled || !proof?.verified;
  }
  return { ...signed, needsSecondStep };
}
