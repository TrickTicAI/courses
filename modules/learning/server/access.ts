import { and, asc, eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { courses, enrolments, user, verification, session } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { adminActor, audit } from '../../accounts';
import { activeGrant, lockCourse } from '../../courses';
import { instructors } from '../db/schema';

export type Reader = Transaction | ReturnType<typeof db>;
export function deny(): never {
  throw new ApiProblem(403, 'forbidden');
}
export async function teachingRole(reader: Reader, actorId: string, courseId: string) {
  const [actor] = await reader
    .select({ role: user.role, banned: user.banned, assigned: instructors.userId })
    .from(user)
    .leftJoin(instructors, and(eq(instructors.userId, user.id), eq(instructors.courseId, courseId)))
    .where(eq(user.id, actorId));
  return actor &&
    !actor.banned &&
    (actor.role === 'owner' ||
      actor.role === 'admin' ||
      (actor.role === 'instructor' && actor.assigned))
    ? actor.role
    : null;
}
export async function requireTeacher(tx: Transaction, actorId: string, courseId: string) {
  await lockCourse(tx, courseId);
  return (await teachingRole(tx, actorId, courseId)) ?? deny();
}
export async function teachingCourses(actorId: string) {
  const [actor] = await db().select().from(user).where(eq(user.id, actorId));
  if (!actor || actor.banned || actor.role === 'learner') return [];
  return db()
    .select({ id: courses.id, title: courses.title, slug: courses.slug })
    .from(courses)
    .leftJoin(
      instructors,
      and(eq(instructors.courseId, courses.id), eq(instructors.userId, actorId)),
    )
    .where(actor.role === 'instructor' ? eq(instructors.userId, actorId) : undefined)
    .orderBy(asc(courses.title));
}
export async function setInstructor(
  tx: Transaction,
  actorId: string,
  courseId: string,
  userId: string,
  assigned: boolean,
) {
  await adminActor(tx, actorId);
  await lockCourse(tx, courseId);
  const [person] = await tx.select().from(user).where(eq(user.id, userId)).for('update');
  if (
    !person ||
    person.banned ||
    (assigned && person.role !== 'learner' && person.role !== 'instructor')
  )
    deny();
  if (assigned && person.role === 'learner') {
    await tx.update(user).set({ role: 'instructor' }).where(eq(user.id, userId));
    await tx.delete(verification).where(eq(verification.value, userId));
    await tx.delete(session).where(eq(session.userId, userId));
    await audit(tx, actorId, 'accounts.role.instructor', userId);
  }
  const changed = assigned
    ? await tx.insert(instructors).values({ courseId, userId }).onConflictDoNothing().returning()
    : await tx
        .delete(instructors)
        .where(and(eq(instructors.courseId, courseId), eq(instructors.userId, userId)))
        .returning();
  if (changed.length)
    await audit(
      tx,
      actorId,
      assigned ? 'learning.instructor.assign' : 'learning.instructor.remove',
      courseId + '/' + userId,
    );
}
export async function coursePeople(reader: Reader, courseId: string) {
  return reader
    .select({ id: user.id, name: user.name })
    .from(enrolments)
    .innerJoin(user, eq(user.id, enrolments.userId))
    .where(and(eq(enrolments.courseId, courseId), activeGrant()))
    .orderBy(user.name);
}
export function assignedInstructors(reader: Reader, courseId: string) {
  return reader
    .select({ id: user.id, name: user.name })
    .from(instructors)
    .innerJoin(user, eq(user.id, instructors.userId))
    .where(eq(instructors.courseId, courseId))
    .orderBy(user.name);
}
