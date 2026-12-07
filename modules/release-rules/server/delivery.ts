import { sql, eq } from 'drizzle-orm';
import { fromDrizzle } from 'pg-boss';
import { db, type Transaction } from '../../../platform/db';
import { courses } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import {
  activeEnrolments,
  hasCourseAccess,
  lessonText,
  notify,
  readCurriculum,
  publicSections,
} from '../../courses';
import { courseRules, releaseStatuses } from './service';

export async function scheduleLearner(tx: Transaction, courseId: string, userId: string) {
  if (!(await courseRules(tx, courseId)).length) return;
  await (
    await getBoss()
  ).send('release-rules.evaluate', { courseId, userId }, { db: fromDrizzle(tx, sql) });
}
export async function scheduleCourse(tx: Transaction, courseId: string) {
  if (!(await courseRules(tx, courseId)).length) return;
  const boss = await getBoss();
  for (const userId of await activeEnrolments(tx, courseId))
    await boss.send('release-rules.evaluate', { courseId, userId }, { db: fromDrizzle(tx, sql) });
}
export async function deliverUnlocks({ courseId, userId }: { courseId: string; userId: string }) {
  await db().transaction(async (tx) => {
    const [course] = await tx
      .select()
      .from(courses)
      .where(eq(courses.id, courseId))
      .for('no key update');
    if (course?.status !== 'published' || !(await hasCourseAccess(userId, courseId, tx))) return;
    const tree = await readCurriculum(tx, courseId);
    const now = new Date();
    const states = await releaseStatuses(tx, tree, userId, now);
    let next: Date | undefined;
    for (const section of publicSections(tree))
      for (const lesson of section.lessons) {
        const state = states.get(lesson.id);
        if (!state) continue;
        if (state.locked) {
          if (state.opensAt && state.opensAt > now && (!next || state.opensAt < next))
            next = state.opensAt;
          continue;
        }
        await notify(tx, {
          userId,
          type: 'unlock',
          key: 'unlock:' + lesson.id,
          reference: lesson.id,
          locale: tree.defaultLocale,
          titles: {
            en: lessonText(lesson.translations, 'en', tree.defaultLocale).title,
            he: lessonText(lesson.translations, 'he', tree.defaultLocale).title,
          },
        });
      }
    if (next)
      await (
        await getBoss()
      ).send(
        'release-rules.evaluate',
        { courseId, userId },
        { startAfter: next, db: fromDrizzle(tx, sql) },
      );
  });
}
