import { and, avg, eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Transaction } from '../../../platform/db';
import { user, courses } from '../../../platform/db/schema';
import { adminActor } from '../../accounts';
import { requireLearning } from '../../courses';
import { getSetting, setSetting } from '../../../platform/settings';
import { reviews } from '../db/schema';
export const ratingInput = z.object({
  rating: z.int().min(1).max(5),
  body: z.string().trim().max(4000),
});
export async function rate(
  tx: Transaction,
  actor: string,
  courseId: string,
  input: z.infer<typeof ratingInput>,
) {
  await requireLearning(tx, actor, courseId);
  const values = ratingInput.parse(input);
  await tx
    .insert(reviews)
    .values({ courseId, userId: actor, ...values })
    .onConflictDoUpdate({ target: [reviews.courseId, reviews.userId], set: values });
}
export async function setReviewsPublic(tx: Transaction, actor: string, value: boolean) {
  await adminActor(tx, actor, true);
  await setSetting('reviews.public', value, tx);
}
export async function hideReview(
  tx: Transaction,
  actor: string,
  courseId: string,
  userId: string,
  hidden: boolean,
) {
  await adminActor(tx, actor, true);
  await tx
    .update(reviews)
    .set({ hidden })
    .where(and(eq(reviews.courseId, courseId), eq(reviews.userId, userId)));
}
export async function publicRatings() {
  if (!(await getSetting('reviews.public'))) return new Map<string, number>();
  const rows = await db()
    .select({ courseId: reviews.courseId, average: avg(reviews.rating) })
    .from(reviews)
    .innerJoin(courses, eq(courses.id, reviews.courseId))
    .where(and(eq(courses.status, 'published'), eq(reviews.hidden, false)))
    .groupBy(reviews.courseId);
  return new Map(rows.map((r) => [r.courseId, Number(r.average)]));
}
export async function reviewList(courseId: string, ownerId?: string) {
  if (ownerId) await db().transaction((tx) => adminActor(tx, ownerId, true));
  else if (!(await getSetting('reviews.public'))) return [];
  return db()
    .select({
      userId: reviews.userId,
      name: user.name,
      rating: reviews.rating,
      body: reviews.body,
      hidden: reviews.hidden,
    })
    .from(reviews)
    .innerJoin(user, eq(user.id, reviews.userId))
    .innerJoin(courses, eq(courses.id, reviews.courseId))
    .where(
      and(
        eq(reviews.courseId, courseId),
        ownerId ? undefined : and(eq(reviews.hidden, false), eq(courses.status, 'published')),
      ),
    )
    .orderBy(desc(reviews.rating), reviews.userId);
}
export async function myReview(courseId: string, userId: string) {
  const [row] = await db()
    .select()
    .from(reviews)
    .where(and(eq(reviews.courseId, courseId), eq(reviews.userId, userId)));
  return row;
}
