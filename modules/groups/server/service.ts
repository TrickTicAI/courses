import { and, eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { user, courses } from '../../../platform/db/schema';
import { adminActor } from '../../accounts';
import { grantCourseAccess, revokeCourseAccess } from '../../courses';
import { ApiProblem } from '../../../platform/http/router';
import { groups, groupCourses, members } from '../db/schema';
export { members as groupMembers } from '../db/schema';
type Reader = Transaction | ReturnType<typeof db>;
export const listGroups = (reader: Reader = db()) =>
  reader.select().from(groups).orderBy(groups.name, groups.id);
export const groupRoster = (reader: Reader, id: string) =>
  reader
    .select({ id: user.id, name: user.name })
    .from(members)
    .innerJoin(user, eq(user.id, members.userId))
    .where(eq(members.groupId, id))
    .orderBy(user.name);
export const groupGrants = (reader: Reader, id: string) =>
  reader
    .select({ id: courses.id, title: courses.title, startsAt: groupCourses.startsAt })
    .from(groupCourses)
    .innerJoin(courses, eq(courses.id, groupCourses.courseId))
    .where(eq(groupCourses.groupId, id))
    .orderBy(courses.title);
export async function createGroup(tx: Transaction, actor: string, name: string) {
  await adminActor(tx, actor);
  const [group] = await tx.insert(groups).values({ name }).returning();
  return group;
}
async function lockGroup(tx: Transaction, actor: string, id: string) {
  await adminActor(tx, actor);
  const [group] = await tx.select().from(groups).where(eq(groups.id, id)).for('update');
  if (!group) throw new ApiProblem(404, 'not_found');
}
export async function setMembership(
  tx: Transaction,
  actor: string,
  groupId: string,
  userId: string,
  add: boolean,
) {
  await lockGroup(tx, actor, groupId);
  const match = and(eq(members.groupId, groupId), eq(members.userId, userId));
  const changed = add
    ? await tx.insert(members).values({ groupId, userId }).onConflictDoNothing().returning()
    : await tx.delete(members).where(match).returning();
  if (!changed.length) return;
  for (const { id: courseId } of await groupGrants(tx, groupId))
    await (add ? grantCourseAccess : revokeCourseAccess)(tx, {
      userId,
      courseId,
      source: 'group:' + groupId,
    });
}
export async function setGroupCourse(
  tx: Transaction,
  actor: string,
  groupId: string,
  courseId: string,
  startsAt: Date | null,
  add: boolean,
) {
  await lockGroup(tx, actor, groupId);
  if (add)
    await tx
      .insert(groupCourses)
      .values({ groupId, courseId, startsAt })
      .onConflictDoUpdate({
        target: [groupCourses.groupId, groupCourses.courseId],
        set: { startsAt },
      });
  else
    await tx
      .delete(groupCourses)
      .where(and(eq(groupCourses.groupId, groupId), eq(groupCourses.courseId, courseId)));
  for (const { id: userId } of await groupRoster(tx, groupId))
    await (add ? grantCourseAccess : revokeCourseAccess)(tx, {
      userId,
      courseId,
      source: 'group:' + groupId,
    });
}
export async function cohortStarts(reader: Reader, userId: string, courseId: string) {
  return reader
    .select({ groupId: groupCourses.groupId, startsAt: groupCourses.startsAt })
    .from(groupCourses)
    .innerJoin(members, eq(members.groupId, groupCourses.groupId))
    .where(and(eq(members.userId, userId), eq(groupCourses.courseId, courseId)));
}
