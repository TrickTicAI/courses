import { scheduleLearner } from '../../release-rules';
import { emitEvent } from '../../webhooks';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import type { Transaction } from '../../../platform/db';
import { enrolments } from '../../../platform/db/schema';
import { grants, courseDetails } from '../db/schema';
import { lockCourse, siteSetting } from './common';
import { hasCourseAccess } from './access-filter';
import { notify } from './notices';
import type { Locale } from './content';
type Source = { userId: string; courseId: string; source: string };
async function changeAccess(
  tx: Transaction,
  input: Source & { expiresAt?: Date | null; locale?: Locale },
  revoked: boolean,
) {
  if (!input.source.trim() || input.source === 'courses:managed')
    throw Error('Invalid enrolment source');
  const { userId, courseId, source } = input;
  const course = await lockCourse(tx, courseId);
  const match = and(eq(enrolments.courseId, courseId), eq(enrolments.userId, userId));
  const [previous] = await tx.select().from(enrolments).where(match);
  const wasActive = await hasCourseAccess(userId, courseId, tx);
  if (previous && previous.source !== 'courses:managed') {
    await tx
      .insert(grants)
      .values({
        courseId,
        userId,
        source: previous.source,
        gainedAt: previous.createdAt,
        expiresAt: previous.expiresAt,
        revoked: previous.status === 'revoked',
      })
      .onConflictDoNothing();
  }
  if (revoked) {
    if (!previous) return;
    await tx
      .update(grants)
      .set({ revoked: true })
      .where(
        and(eq(grants.courseId, courseId), eq(grants.userId, userId), eq(grants.source, source)),
      );
  } else {
    const values = { revoked: false, expiresAt: input.expiresAt ?? null };
    await tx
      .insert(grants)
      .values({ courseId, userId, source, gainedAt: new Date(), ...values })
      .onConflictDoUpdate({
        target: [grants.courseId, grants.userId, grants.source],
        set: {
          ...values,
          gainedAt: sql`case when ${grants.revoked} or ${grants.expiresAt} <= now() then now() else ${grants.gainedAt} end`,
        },
      });
  }
  const remaining = await tx
    .select()
    .from(grants)
    .where(
      and(
        eq(grants.courseId, courseId),
        eq(grants.userId, userId),
        eq(grants.revoked, false),
        or(isNull(grants.expiresAt), gt(grants.expiresAt, sql`now()`)),
      ),
    );
  const status = remaining.length ? ('active' as const) : ('revoked' as const);
  const expiresAt =
    remaining.length && remaining.every((r) => r.expiresAt)
      ? new Date(Math.max(...remaining.map((r) => r.expiresAt!.getTime())))
      : null;
  const values = { source: 'courses:managed', status, expiresAt };
  await tx
    .insert(enrolments)
    .values({ courseId, userId, ...values })
    .onConflictDoUpdate({ target: [enrolments.userId, enrolments.courseId], set: values });
  if (remaining.length) await scheduleLearner(tx, courseId, userId);
  if (wasActive !== Boolean(remaining.length))
    await emitEvent(tx, remaining.length ? 'enrolment.granted' : 'enrolment.removed', {
      userId,
      courseId,
    });
  if (!wasActive && remaining.length) {
    const [details] = await tx
      .select()
      .from(courseDetails)
      .where(eq(courseDetails.courseId, courseId));
    await notify(tx, {
      userId,
      type: 'access',
      key: 'access:' + crypto.randomUUID(),
      reference: courseId,
      locale: input.locale ?? (await siteSetting(tx, 'site.locale')),
      titles: {
        en: details?.translations.en?.title ?? course.title,
        he: details?.translations.he?.title ?? course.title,
      },
    });
  }
}
export function grantCourseAccess(
  tx: Transaction,
  input: Source & { expiresAt?: Date | null; locale?: Locale },
) {
  return changeAccess(tx, input, false);
}
export function revokeCourseAccess(tx: Transaction, input: Source) {
  return changeAccess(tx, input, true);
}
