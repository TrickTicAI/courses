import { emitEvent } from '../../webhooks';
import { createHash, randomBytes } from 'node:crypto';
import { or, and, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import { createEmailVerificationToken } from 'better-auth/api';
import type { z } from 'zod';
import { db, type Transaction } from '../../../platform/db';
import { user, enrolments, orders, courses } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { orderCourseIds } from '../../billing';
import { invitations } from '../db/schema';
import { pageUrl, queueMail } from '../emails';
import { audit, createCredentialUser, administrative } from './identity';
import type { registerInput, inviteInput, Locale } from './model';
import { grantCourseAccess } from '../../courses';
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
function makeLink(locale: Locale) {
  const code = randomBytes(32).toString('base64url');
  const url = pageUrl(locale, '/register');
  url.searchParams.set('code', code);
  return { code, url: url.href };
}
export async function issueBuyerClaim(tx: Transaction, orderId: string, locale: Locale) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
  if (!order || order.status !== 'paid' || order.userId) throw new ApiProblem(409, 'conflict');
  const link = makeLink(locale);
  await tx.insert(invitations).values({
    digest: digest(link.code),
    email: order.email.toLowerCase(),
    orderId,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  return link;
}
export function createInvite(
  headers: Headers | { actorId: string },
  input: z.infer<typeof inviteInput>,
) {
  return administrative(headers, input.role !== 'learner', async (tx, actor) => {
    if (input.sendEmail && !input.email) throw new ApiProblem(400, 'invalid_input');
    if (
      input.courseId &&
      !(await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId)))
        .length
    )
      throw new ApiProblem(404, 'not_found');
    const link = makeLink(input.locale);
    const [row] = await tx
      .insert(invitations)
      .values({
        issuerId: actor.id,
        digest: digest(link.code),
        email: input.email,
        role: input.role,
        courseId: input.courseId,
        expiresAt: new Date(Date.now() + input.days * 86400000),
      })
      .returning({ id: invitations.id });
    const delivery =
      input.sendEmail && input.email
        ? await queueMail(tx, {
            to: input.email,
            template: 'invitation',
            url: link.url,
            locale: input.locale,
          })
        : 'link_only';
    await audit(tx, actor.id, 'accounts.invite', row.id);
    return { ...row, ...link, delivery } as const;
  });
}
/** One pending invitation can grant every course from a learner import. Keep the raw link one-time. */
export async function inviteImportedLearner(
  tx: Transaction, issuerId: string, email: string, courseIds: string[], locale: Locale, sendEmail: boolean,
) {
  const [pending] = await tx.select().from(invitations).where(and(
    eq(invitations.email, email), eq(invitations.issuerId, issuerId), isNotNull(invitations.importedCourses),
    isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date()),
  )).for('update');
  if (pending) {
    const previous = pending.importedCourses ?? [];
    const merged = [...new Set([...previous, ...courseIds])];
    if (merged.length !== previous.length)
      await tx.update(invitations).set({ importedCourses: merged }).where(eq(invitations.id, pending.id));
    return null;
  }
  const link = makeLink(locale);
  const [row] = await tx.insert(invitations).values({
    email, issuerId, role: 'learner', importedCourses: courseIds, digest: digest(link.code),
    expiresAt: new Date(Date.now() + 7 * 86400000),
  }).returning({ id: invitations.id });
  if (sendEmail) await queueMail(tx, { to: email, template: 'invitation', locale, url: link.url });
  await audit(tx, issuerId, 'accounts.import-invite', row.id);
  return sendEmail ? null : link.url;
}
async function acceptCode(tx: Transaction, code: string, email: string) {
  const [row] = await tx
    .select()
    .from(invitations)
    .where(eq(invitations.digest, digest(code)))
    .for('update');
  if (
    !row ||
    row.revokedAt ||
    row.usedAt ||
    row.expiresAt <= new Date() ||
    (row.email && row.email !== email)
  )
    throw new ApiProblem(403, 'invalid_code');
  if (row.orderId) {
    const [order] = await tx.select().from(orders).where(eq(orders.id, row.orderId)).for('update');
    if (!order || order.userId || order.status !== 'paid' || order.email.toLowerCase() !== email)
      throw new ApiProblem(403, 'invalid_code');
    return { ...row, courseId: order.courseId };
  }
  const [issuer] = row.issuerId
    ? await tx.select().from(user).where(eq(user.id, row.issuerId)).for('share')
    : [];
  if (
    !issuer ||
    issuer.banned ||
    (issuer.role !== 'owner' && issuer.role !== 'admin') ||
    (row.role !== 'learner' && issuer.role !== 'owner')
  )
    throw new ApiProblem(403, 'invalid_code');
  return row;
}
export async function removePersonalInvitations(tx:Transaction, person:{id:string;email:string;emailVerified:boolean}, orderIds:string[]) {
  await tx.delete(invitations).where(or(inArray(invitations.orderId,orderIds),
    person.emailVerified ? eq(invitations.email,person.email) : undefined));
}

export function register(input: z.infer<typeof registerInput>) {
  return db().transaction(async (tx) => {
    const grant = input.code ? await acceptCode(tx, input.code, input.email) : null;
    const mode = await getSetting('settings.signupMode', tx);
    const allowed =
      mode === 'buyers'
        ? Boolean(grant?.orderId || grant?.importedCourses)
        : mode === 'invitation'
          ? Boolean(grant && !grant.orderId)
          : Boolean(grant) || (await getSetting('auth.signup', tx));
    if (!allowed) throw new ApiProblem(403, 'registration_closed');
    const requiresConfirmation = await getSetting('auth.confirmEmail', tx);
    if (requiresConfirmation && !(await getSetting('email.smtp', tx)))
      throw new ApiProblem(503, 'email_not_configured');
    const created = await createCredentialUser(
      tx,
      input,
      grant?.role ?? 'learner',
      false,
      input.locale,
    );
    if (grant) {
      await tx.update(invitations).set({ usedAt: new Date() }).where(eq(invitations.id, grant.id));
      if (grant.orderId)
        await tx.update(orders).set({ userId: created.id }).where(eq(orders.id, grant.orderId));
      if (grant.importedCourses?.length) {
        const available = await tx.select({ id: courses.id }).from(courses)
          .where(inArray(courses.id, grant.importedCourses)).orderBy(courses.id);
        for (const course of available)
          await grantCourseAccess(tx, { userId: created.id, courseId: course.id, source: 'csv-import', locale: input.locale });
      }
      if (grant.courseId) {
        const ids = grant.orderId
          ? await orderCourseIds(tx, grant.orderId, grant.courseId)
          : [grant.courseId];
        await tx.insert(enrolments).values(
          ids.map((courseId) => ({
            userId: created.id,
            courseId,
            source: grant.orderId ? 'order:' + grant.orderId : 'invite:' + grant.id,
          })),
        );
        for (const courseId of ids) {
          await (await import('../../release-rules')).scheduleLearner(tx, courseId, created.id);
          await emitEvent(tx, 'enrolment.granted', { userId: created.id, courseId });
        }
      }
    }
    const signin = pageUrl(input.locale, '/sign-in');
    if (requiresConfirmation) {
      const token = await createEmailVerificationToken(
        bootstrap().SECRET_KEY,
        input.email,
        undefined,
        3600,
        { userId: created.id },
      );
      const url = new URL('/api/auth/verify-email', signin);
      url.searchParams.set('token', token);
      url.searchParams.set('callbackURL', signin.href);
      await queueMail(tx, {
        template: 'verify',
        to: input.email,
        locale: input.locale,
        url: url.href,
      });
    }
    await queueMail(tx, {
      template: 'welcome',
      to: input.email,
      locale: input.locale,
      url: signin.href,
    });
    await audit(
      tx,
      created.id,
      grant ? 'accounts.redeem' : 'accounts.register',
      grant?.id ?? created.id,
    );
    return { next: requiresConfirmation ? 'confirm_email' : 'sign_in' } as const;
  });
}
