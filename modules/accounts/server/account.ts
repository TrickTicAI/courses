import { groupMembers } from '../../groups';
import { eq, inArray, and, ilike, or, desc, asc, ne, count, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import { db, type Transaction } from '../../../platform/db';
import { auditLog, orders, session, user, verification } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting } from '../../../platform/settings';
import { transactionalAuth } from '../../../platform/auth';
import { preferences, invitations } from '../db/schema';
import { pageUrl, queueMail } from '../emails';
import { administrative, audit, currentUser } from './identity';
import { profile, person, type Locale, type Role, type theme } from './model';

async function personById(tx: Transaction, id: string) {
  const [target] = await tx.select().from(user).where(eq(user.id, id)).for('update');
  if (!target) throw new ApiProblem(404, 'not_found');
  return target;
}
function canManage(actor: typeof user.$inferSelect, target: typeof user.$inferSelect) {
  if (actor.role !== 'owner' && target.role !== 'learner') throw new ApiProblem(403, 'forbidden');
}
export function userList(
  headers: Headers,
  search: string | undefined,
  limit: number,
  offset: number,
  groupId?: string,
) {
  return administrative(headers, false, async (tx) => {
    const term = search && '%' + search.replace(/[\\%_]/g, '\\$&') + '%';
    const where = and(
      term ? or(ilike(user.name, term), ilike(user.email, term)) : undefined,
      groupId
        ? inArray(
            user.id,
            tx
              .select({ id: groupMembers.userId })
              .from(groupMembers)
              .where(eq(groupMembers.groupId, groupId)),
          )
        : undefined,
    );
    const items = await tx
      .select()
      .from(user)
      .where(where)
      .orderBy(asc(user.email))
      .limit(limit)
      .offset(offset);
    const [total] = await tx.select({ n: count() }).from(user).where(where);
    return { items: items.map((row) => person.parse(row)), total: total.n };
  });
}
export function auditList(headers: Headers, limit: number, offset: number) {
  return administrative(headers, false, async (tx) => {
    const rows = await tx
      .select()
      .from(auditLog)
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(limit)
      .offset(offset);
    return { items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
  });
}
type Change = { role: Role } | { banned: boolean } | { remove: true };
export function changeUser(headers: Headers, id: string, change: Change) {
  return administrative(headers, false, async (tx, actor) => {
    const target = await personById(tx, id);
    canManage(actor, target);
    if ('role' in change && change.role !== 'learner' && actor.role !== 'owner')
      throw new ApiProblem(403, 'forbidden');
    const losesOwner =
      'remove' in change ||
      ('role' in change && change.role !== 'owner') ||
      ('banned' in change && change.banned);
    if (target.role === 'owner' && !target.banned && losesOwner) {
      const [other] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.role, 'owner'), eq(user.banned, false), ne(user.id, id)))
        .limit(1);
      if (!other) throw new ApiProblem(409, 'last_owner');
    }
    if ('remove' in change) {
      if (
        (await tx.select({ id: orders.id }).from(orders).where(eq(orders.userId, id)).limit(1))
          .length
      )
        throw new ApiProblem(409, 'user_has_orders');
      await audit(tx, actor.id, 'accounts.delete', id);
      // Better Auth reset values live independently of the user's foreign keys.
      await tx.delete(verification).where(eq(verification.value, id));
      await tx.delete(user).where(eq(user.id, id));
    } else {
      await tx.update(user).set(change).where(eq(user.id, id));
      if (
        ('banned' in change && change.banned) ||
        ('role' in change && change.role !== target.role)
      ) {
        await tx.delete(session).where(eq(session.userId, id));
        // A reset link issued to a learner cannot confer access after promotion.
        await tx.delete(verification).where(eq(verification.value, id));
      }
      await audit(
        tx,
        actor.id,
        'role' in change
          ? 'accounts.role.' + change.role
          : change.banned
            ? 'accounts.deactivate'
            : 'accounts.activate',
        id,
      );
    }
    return { ok: true } as const;
  });
}
export function listInvites(headers: Headers | { actorId: string }, limit: number, offset: number) {
  return administrative(headers, false, async (tx) => {
    const rows = await tx
      .select()
      .from(invitations)
      .where(isNull(invitations.orderId))
      .orderBy(desc(invitations.createdAt), desc(invitations.id))
      .limit(limit)
      .offset(offset);
    return {
      items: rows.map((r) => ({
        id: r.id,
        email: r.email,
        role: r.role,
        courseId: r.courseId,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        usedAt: r.usedAt?.toISOString() ?? null,
        revokedAt: r.revokedAt?.toISOString() ?? null,
      })),
    };
  });
}
export function revokeInvite(headers: Headers | { actorId: string }, id: string) {
  return administrative(headers, false, async (tx, actor) => {
    const [r] = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.id, id), isNull(invitations.orderId)))
      .for('update');
    if (!r) throw new ApiProblem(404, 'not_found');
    if (r.role !== 'learner' && actor.role !== 'owner') throw new ApiProblem(403, 'forbidden');
    if (r.usedAt || r.revokedAt) throw new ApiProblem(409, 'conflict');
    await tx.update(invitations).set({ revokedAt: new Date() }).where(eq(invitations.id, id));
    await audit(tx, actor.id, 'accounts.revoke_invitation', id);
    return { ok: true } as const;
  });
}
async function createReset(tx: Transaction, userId: string, locale: Locale) {
  const code = randomBytes(32).toString('base64url');
  const { auth } = await transactionalAuth(tx);
  await (
    await auth.$context
  ).internalAdapter.createVerificationValue({
    identifier: 'reset-password:' + code,
    value: userId,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const url = pageUrl(locale, '/reset-password');
  url.searchParams.set('token', code);
  return { url: url.href };
}
export function adminReset(headers: Headers, id: string, locale: Locale) {
  return administrative(headers, false, async (tx, actor) => {
    const target = await personById(tx, id);
    canManage(actor, target);
    const link = await createReset(tx, id, locale);
    await audit(tx, actor.id, 'accounts.reset_link', id);
    return link;
  });
}
export function requestReset(email: string, locale: Locale) {
  return db().transaction(async (tx) => {
    if (!(await getSetting('email.smtp', tx))) throw new ApiProblem(503, 'email_not_configured');
    const [target] = await tx
      .select()
      .from(user)
      .where(and(eq(user.email, email), eq(user.banned, false)));
    if (target) {
      const { url } = await createReset(tx, target.id, locale);
      await queueMail(tx, { template: 'reset', locale, to: target.email, url });
    }
    return { ok: true } as const;
  });
}
export async function readProfile(headers: Headers) {
  const id = await currentUser(headers);
  const [row] = await db()
    .select({ person: user, preferences })
    .from(user)
    .leftJoin(preferences, eq(preferences.userId, user.id))
    .where(eq(user.id, id));
  if (!row) throw new ApiProblem(401, 'unauthenticated');
  return profile.parse({
    ...row.person,
    locale: row.preferences?.locale ?? (await getSetting('site.locale')),
    theme: row.preferences?.theme ?? 'system',
  });
}
export async function writeProfile(
  headers: Headers,
  input: { name: string; locale: Locale; theme: z.infer<typeof theme> },
) {
  const id = await currentUser(headers);
  return db().transaction(async (tx) => {
    const u = await personById(tx, id);
    if (u.banned) throw new ApiProblem(403, 'forbidden');
    await tx.update(user).set({ name: input.name }).where(eq(user.id, id));
    const pref = { locale: input.locale, theme: input.theme };
    await tx
      .insert(preferences)
      .values({ userId: id, ...pref })
      .onConflictDoUpdate({ target: preferences.userId, set: pref });
    await audit(tx, id, 'accounts.profile', id);
    return { ok: true } as const;
  });
}