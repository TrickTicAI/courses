import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type Transaction } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting, setSetting } from '../../../platform/settings';
import { adminActor } from '../../accounts';
import {
  courseForLesson,
  notify,
  readPublished,
  requireLearning,
  visibleLesson,
} from '../../courses';
import { teachingRole, requireTeacher, type Reader } from '../../learning';
import { assertReleased } from '../../release-rules';
import { comments, discussionSettings, reports } from '../db/schema';
export async function courseDiscussionEnabled(reader: Reader, courseId: string) {
  const [row] = await reader
    .select()
    .from(discussionSettings)
    .where(eq(discussionSettings.courseId, courseId));
  return row?.enabled ?? true;
}
export async function discussionEnabled(reader: Reader, courseId: string) {
  return (
    (await courseDiscussionEnabled(reader, courseId)) &&
    (await getSetting('discussions.enabled', reader))
  );
}
export async function toggleDiscussion(
  tx: Transaction,
  actor: string,
  courseId: string | null,
  enabled: boolean,
) {
  if (!courseId) {
    await adminActor(tx, actor);
    await setSetting('discussions.enabled', enabled, tx);
    return;
  }
  await requireTeacher(tx, actor, courseId);
  await tx
    .insert(discussionSettings)
    .values({ courseId, enabled })
    .onConflictDoUpdate({ target: discussionSettings.courseId, set: { enabled } });
}
async function access(tx: Transaction, actor: string, lessonId: string) {
  const courseId = await courseForLesson(tx, lessonId);
  const staff = await teachingRole(tx, actor, courseId);
  const tree = staff
    ? (await requireTeacher(tx, actor, courseId), await readPublished(courseId, tx))
    : await requireLearning(tx, actor, courseId);
  visibleLesson(tree, lessonId);
  if (!staff) await assertReleased(tx, tree, lessonId, actor);
  if (!(await discussionEnabled(tx, courseId))) throw new ApiProblem(403, 'forbidden');
  return { staff, tree };
}
const message = z.string().trim().min(1).max(8000);
export async function thread(tx: Transaction, actor: string, lessonId: string) {
  const { staff } = await access(tx, actor, lessonId);
  const rows = await tx
    .select({
      comment: comments,
      name: user.name,
      reported: sql<boolean>`exists(select 1 from ${reports} where ${reports.commentId}=${comments.id})`,
    })
    .from(comments)
    .innerJoin(user, eq(user.id, comments.userId))
    .where(eq(comments.lessonId, lessonId))
    .orderBy(asc(comments.createdAt), asc(comments.id));
  return rows.map(({ comment: c, name, reported }) => ({
    id: c.id,
    parentId: c.parentId,
    body: c.removed || (!staff && c.hidden) ? null : c.body,
    name: c.removed || (!staff && c.hidden) ? null : name,
    instructor: c.instructor,
    mine: c.userId === actor,
    hidden: c.hidden,
    reported: !!staff && reported,
    moderator: !!staff,
  }));
}
export async function postComment(
  tx: Transaction,
  actor: string,
  lessonId: string,
  body: string,
  parentId: string | null,
) {
  const { staff, tree } = await access(tx, actor, lessonId);
  const parent = parentId
    ? (
        await tx
          .select()
          .from(comments)
          .where(and(eq(comments.id, parentId), eq(comments.lessonId, lessonId)))
      )[0]
    : undefined;
  if (parentId && (!parent || parent.parentId || parent.hidden || parent.removed))
    throw new ApiProblem(400, 'invalid_input');
  const [comment] = await tx
    .insert(comments)
    .values({ lessonId, parentId, userId: actor, body: message.parse(body), instructor: !!staff })
    .returning();
  if (parent && parent.userId !== actor)
    await notify(tx, {
      userId: parent.userId,
      type: 'reply',
      key: 'reply:' + comment.id,
      reference: lessonId,
      titles: { [tree.defaultLocale]: comment.body.slice(0, 200) },
      locale: tree.defaultLocale,
    });
  return comment.id;
}
export async function changeComment(
  tx: Transaction,
  actor: string,
  lessonId: string,
  id: string,
  action: 'edit' | 'delete' | 'report' | 'hide' | 'restore',
  body?: string,
) {
  const { staff } = await access(tx, actor, lessonId);
  const match = and(eq(comments.id, id), eq(comments.lessonId, lessonId));
  const [row] = await tx.select().from(comments).where(match);
  if (!row || row.removed) throw new ApiProblem(404, 'not_found');
  if (action === 'hide' || action === 'restore') {
    if (!staff) throw new ApiProblem(403, 'forbidden');
    await tx
      .update(comments)
      .set({ hidden: action === 'hide' })
      .where(match);
    await tx.delete(reports).where(eq(reports.commentId, id));
  } else if (action === 'report') {
    if (row.hidden) throw new ApiProblem(404, 'not_found');
    await tx.insert(reports).values({ commentId: id, userId: actor }).onConflictDoNothing();
  } else {
    if (row.userId !== actor) throw new ApiProblem(403, 'forbidden');
    await tx
      .update(comments)
      .set(action === 'delete' ? { body: '', removed: true } : { body: message.parse(body) })
      .where(match);
  }
}
