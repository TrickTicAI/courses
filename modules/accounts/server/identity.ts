import { emitEvent } from '../../webhooks';
import { hashPassword } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { appSession } from '../../../platform/auth/admin-session';
import { getAuth } from '../../../platform/auth';
import { db, type Transaction } from '../../../platform/db';
import { account, auditLog, user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { preferences } from '../db/schema';
import { locale, type Locale, type Role } from './model';
import { getSetting } from '../../../platform/settings';

export async function currentUser(headers: Headers) {
  const auth = await (await getAuth()).api.getSession({ headers });
  if (!auth || auth.user.banned) throw new ApiProblem(401, 'unauthenticated');
  return auth.user.id;
}
export function audit(tx: Transaction, actorId: string | null, action: string, subject: string) {
  return tx.insert(auditLog).values({ actorId, action, subject });
}
// Serialize administrative changes across requests; re-read roles after acquiring the lock.
export async function adminActor(tx: Transaction, id: string, ownerOnly = false) {
  await tx.execute(sql`select pg_advisory_xact_lock(53480501)`);
  const [actor] = await tx.select().from(user).where(eq(user.id, id));
  if (
    !actor ||
    actor.banned ||
    (actor.role !== 'owner' && actor.role !== 'admin') ||
    (ownerOnly && actor.role !== 'owner')
  )
    throw new ApiProblem(403, 'forbidden');
  return actor;
}
export function administrative<T>(
  headers: Headers | { actorId: string },
  ownerOnly: boolean,
  run: (tx: Transaction, actor: typeof user.$inferSelect) => Promise<T>,
) {
  if (!(headers instanceof Headers)) return db().transaction(async tx => run(tx, await adminActor(tx, headers.actorId, ownerOnly)));
  return appSession(headers).then(signed => {
    if (!signed) throw new ApiProblem(401,'unauthenticated');
    if (signed.needsSecondStep) throw new ApiProblem(403,'second_step_required');
    return db().transaction(async tx => run(tx, await adminActor(tx,signed.user.id,ownerOnly)));
  });
}
export async function createCredentialUser(
  tx: Transaction,
  input: { name: string; email: string; password: string },
  role: Role,
  verified: boolean,
  locale: Locale,
) {
  const password = await hashPassword(input.password);
  const [created] = await tx
    .insert(user)
    .values({
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      emailVerified: verified,
      role,
    })
    .onConflictDoNothing({ target: user.email })
    .returning();
  if (!created) throw new ApiProblem(409, 'email_taken');
  await tx.insert(account).values({
    id: crypto.randomUUID(),
    providerId: 'credential',
    userId: created.id,
    accountId: created.id,
    password,
  });
  await tx.insert(preferences).values({ userId: created.id, locale });
  await emitEvent(tx, 'user.registered', { userId: created.id });
  return created;
}

export async function getAccountLocale(
  userId: string,
  database: ReturnType<typeof db> | Transaction = db(),
): Promise<Locale> {
  const [row] = await database
    .select({ locale: preferences.locale })
    .from(preferences)
    .where(eq(preferences.userId, userId));
  return row ? locale.parse(row.locale) : getSetting('site.locale', database);
}
