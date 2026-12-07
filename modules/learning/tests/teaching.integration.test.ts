import { beforeAll, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, type Transaction } from '../../../platform/db';
import { auditLog } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { apiApp } from '../../../platform/http/app';
import { createCredentialUser } from '../../accounts';
import { createGroup, setGroupCourse, setMembership } from '../../groups';
import { grantCourseAccess, hasCourseAccess, type CourseInput } from '../../courses';
import { deliverUnlocks, releaseStatuses, saveRule } from '../../release-rules';
import { reviewSubmission, saveAssignment, submit, downloadSubmission } from '../../assignments';
import { changeComment, postComment, thread, toggleDiscussion } from '../../discussions';
import { hideReview, publicRatings, rate, setReviewsPublic } from '../../reviews';
import { setChoice } from '../../notifications';
import { setInstructor } from '../server/access';

const uuid = () => crypto.randomUUID(),
  password = uuid();
const intro = uuid(),
  studio = uuid(),
  first = uuid(),
  second = uuid();
const lesson = (id: string, title: string) => ({
  id,
  status: 'published' as const,
  preview: true,
  translations: {
    en: { title, blocks: [{ type: 'paragraph' as const, text: 'Course material' }] },
  },
});
const input: CourseInput = {
  slug: 'studio-' + uuid(),
  status: 'published',
  defaultLocale: 'en',
  translations: { en: { title: 'Studio', description: '' } },
  coverId: null,
  sections: [
    {
      id: first,
      status: 'published',
      titles: { en: 'Introduction' },
      lessons: [lesson(intro, 'Setup')],
    },
    {
      id: second,
      status: 'published',
      titles: { en: 'Practice' },
      lessons: [lesson(studio, 'Project')],
    },
  ],
};
type Person = { id: string; cookie: string; email: string };
async function api(path: string, person?: Person, body?: unknown, method = body ? 'POST' : 'GET') {
  return apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      cookie: person?.cookie ?? '',
      origin: 'http://localhost',
      'content-type': 'application/json',
      'x-courses-peer': '192.0.2.43',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function ok(path: string, person?: Person, body?: unknown) {
  const r = await api(path, person, body);
  const value = await r.json();
  expect(r.status, JSON.stringify(value)).toBe(200);
  return value;
}
async function person(role: 'owner' | 'learner' | 'instructor', signIn = true) {
  const email = uuid() + '@example.test';
  const p = await db().transaction((tx) =>
    createCredentialUser(tx, { name: role, email, password }, role, true, 'he'),
  );
  if (!signIn) return { id: p.id, email, cookie: '' };
  const r = await api('accounts/sign-in', undefined, { email, password, locale: 'he' });
  expect(r.ok).toBe(true);
  return {
    id: p.id,
    email,
    cookie: r.headers
      .getSetCookie()
      .map((s) => s.split(';')[0])
      .join('; '),
  };
}
let owner: Person,
  teacher: Person,
  learner: Person,
  other: Person,
  courseId: string,
  otherId: string,
  groupId: string;
const rule = {
  opensAt: null,
  afterDays: null,
  requiredLessons: [] as string[],
  requiredQuiz: null,
};
const run = <T>(fn: (tx: Transaction) => Promise<T>) => db().transaction(fn);
beforeAll(async () => {
  const boss = await getBoss();
  for (const name of ['courses.notification-email', 'release-rules.evaluate'])
    await boss.createQueue(name);
  owner = await person('owner');
  teacher = await person('instructor');
  learner = await person('learner');
  other = await person('learner', false);
  courseId = (await ok('admin/courses', owner, input)).id;
  otherId = (await ok('admin/courses', owner, { ...input, slug: 'other-' + uuid(), sections: [] }))
    .id;
  await run((tx) => setInstructor(tx, owner.id, courseId, teacher.id, true));
  groupId = (await run((tx) => createGroup(tx, owner.id, 'Studio group'))).id;
  await run((tx) => setMembership(tx, owner.id, groupId, learner.id, true));
  await run((tx) =>
    setGroupCourse(tx, owner.id, groupId, courseId, new Date('2038-01-01T00:00:00Z'), true),
  );
});
it('enforces inherited dates, group starts and versioned quiz prerequisites on reads, media, attempts and progress', async () => {
  const file = await ok('admin/courses/media', owner, {
    courseId,
    name: 'studio.txt',
    mimeType: 'text/plain',
    data: Buffer.from('Course material').toString('base64'),
  });
  const tree = await ok('admin/courses/' + courseId, owner);
  tree.sections[1].lessons[0].translations.en.blocks.push({
    type: 'attachment',
    assetId: file.id,
    label: 'Handout',
  });
  expect((await api('admin/courses/' + courseId, owner, tree, 'PUT')).ok).toBe(true);
  const quiz = await ok('admin/courses/quizzes', owner, {
    courseId,
    lessonId: intro,
    titles: { en: 'Setup quiz' },
    required: false,
    passMark: 100,
    attemptLimit: 3,
    questions: [{ id: first, type: 'boolean', prompt: { en: 'Ready?' }, correct: true }],
  });
  const hiddenQuiz = await ok('admin/courses/quizzes', owner, {
    courseId,
    lessonId: studio,
    titles: { en: 'Project quiz' },
    required: false,
    passMark: 100,
    attemptLimit: 3,
    questions: [{ id: second, type: 'boolean', prompt: { en: 'Done?' }, correct: true }],
  });
  await run((tx) =>
    saveRule(tx, teacher.id, courseId, {
      ...rule,
      target: 'section',
      targetId: second,
      afterDays: 2,
    }),
  );
  await run((tx) =>
    saveRule(tx, teacher.id, courseId, {
      ...rule,
      target: 'lesson',
      targetId: studio,
      opensAt: '2037-12-01T00:00:00.000Z',
      requiredLessons: [intro],
      requiredQuiz: quiz.id,
    }),
  );
  const at = await releaseStatuses(db(), tree, learner.id, new Date('2038-01-02T23:59:00Z'));
  expect(at.get(studio)).toMatchObject({
    locked: true,
    opensAt: new Date('2038-01-03T00:00:00Z'),
    lessons: [intro],
    quizzes: [quiz.id],
  });
  expect((await api('courses/lessons/' + studio, learner)).status).toBe(403);
  expect((await api('courses/lessons/' + studio)).status).toBe(403);
  expect((await api('courses/lessons/' + studio, owner)).status).toBe(200);
  expect((await api('courses/media/' + file.id, learner)).status).toBe(404);
  const media = await api('courses/media/' + file.id, owner);
  expect(media.status).toBe(307);
  const ticket = new URL(media.headers.get('location')!, 'http://localhost');
  expect((await apiApp.request(ticket.href, { headers: { cookie: owner.cookie } })).status).toBe(200);
  expect(
    (await ok('courses/' + courseId + '/quizzes', learner)).map((q: { id: string }) => q.id),
  ).not.toContain(hiddenQuiz.id);
  expect(
    (
      await api('courses/quizzes/' + hiddenQuiz.id + '/attempts', learner, {
        version: 1,
        requestId: uuid(),
        answers: {},
      })
    ).status,
  ).toBe(403);
  expect(
    (await api('courses/lessons/' + studio + '/progress', learner, { complete: true })).status,
  ).toBe(403);
  await run((tx) =>
    setGroupCourse(tx, owner.id, groupId, courseId, new Date('2020-01-01T00:00:00Z'), true),
  );
  await run((tx) =>
    saveRule(tx, teacher.id, courseId, {
      ...rule,
      target: 'lesson',
      targetId: studio,
      opensAt: '2020-01-01T00:00:00.000Z',
      requiredLessons: [intro],
      requiredQuiz: quiz.id,
    }),
  );
  await ok('courses/lessons/' + intro + '/progress', learner, { complete: true });
  expect((await api('courses/lessons/' + studio, learner)).status).toBe(403);
  await ok('courses/quizzes/' + quiz.id + '/attempts', learner, {
    version: 1,
    requestId: uuid(),
    answers: { [first]: true },
  });
  expect((await ok('courses/lessons/' + studio, learner)).title).toBe('Project');
  await deliverUnlocks({ courseId, userId: learner.id });
  await deliverUnlocks({ courseId, userId: learner.id });
  const notices = await ok('courses/notifications', learner);
  expect(notices.items.filter((n: { type: string }) => n.type === 'unlock')).toHaveLength(1);
});
it('restricts instructors to their courses and audits assignment and removal', async () => {
  for (const path of ['admin/accounts/users', 'admin/billing/settings', 'admin/status'])
    expect((await api(path, teacher)).status).toBe(403);
  expect(
    (await api('discussions/course', teacher, { courseId: otherId, enabled: false })).status,
  ).toBe(403);
  const change = { revision: 1, title: 'New title', locale: 'en', description: 'Updated summary' };
  expect((await api('learning/details', teacher, { courseId: otherId, ...change })).status).toBe(
    403,
  );
  const tree = await ok('admin/courses/' + courseId, owner);
  await ok('learning/details', teacher, { ...change, courseId, revision: tree.revision });
  expect((await ok('courses/catalogue/' + tree.slug)).title).toBe('New title');
  expect(
    (
      await api('admin/learning/instructor', teacher, {
        courseId,
        userId: other.id,
        assigned: true,
      })
    ).status,
  ).toBe(403);
  await run((tx) => setInstructor(tx, owner.id, courseId, teacher.id, false));
  expect((await api('discussions/course', teacher, { courseId, enabled: true })).status).toBe(403);
  await run((tx) => setInstructor(tx, owner.id, courseId, teacher.id, true));
  expect(
    (
      await db()
        .select()
        .from(auditLog)
        .where(eq(auditLog.subject, courseId + '/' + teacher.id))
    ).map((r) => r.action),
  ).toContain('learning.instructor.remove');
});
it('keeps submissions private, accepts resubmission, deduplicates review and issues a certificate after the required pass', async () => {
  await run((tx) =>
    saveAssignment(tx, teacher.id, studio, { prompt: 'Attach your work', required: true }),
  );
  await ok('courses/lessons/' + studio + '/progress', learner, { complete: true });
  expect(await ok('courses/certificates', learner)).toHaveLength(0);
  const send = () =>
    run((tx) =>
      submit(tx, learner.id, studio, {
        body: 'Draft',
        link: 'https://example.test/work',
        files: [{ name: 'work.txt', data: 'd29yaw==' }],
      }),
    );
  const a = await send();
  const grade = (id: string, passed: boolean) =>
    run((tx) =>
      reviewSubmission(tx, teacher.id, id, {
        passed,
        score: passed ? 90 : 30,
        feedback: passed ? 'Complete' : 'Revise',
      }),
    );
  await grade(a, false);
  const b = await send();
  const results = await Promise.allSettled([grade(b, true), grade(b, true)]);
  expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(await ok('courses/certificates', learner)).toHaveLength(1);
  await expect(send()).rejects.toThrow();
  const { submissionsFor } = await import('../../assignments');
  const [entry] = await submissionsFor(db(), [studio], learner.id);
  expect((await downloadSubmission(teacher.id, entry.files[0].id)).data.toString()).toBe('work');
  await expect(downloadSubmission(other.id, entry.files[0].id)).rejects.toThrow();
  expect(
    (await ok('courses/notifications', learner)).items.filter(
      (n: { type: string }) => n.type === 'reviewed',
    ),
  ).toHaveLength(2);
});
it('moderates a one-level discussion, respects switches and isolates private reviews', async () => {
  const comment = await run((tx) => postComment(tx, learner.id, studio, 'Question', null));
  const reply = await run((tx) => postComment(tx, teacher.id, studio, 'Answer', comment));
  await expect(run((tx) => postComment(tx, learner.id, studio, 'Nested', reply))).rejects.toThrow();
  await run((tx) => changeComment(tx, learner.id, studio, comment, 'edit', 'Edited'));
  await expect(
    run((tx) => changeComment(tx, learner.id, studio, reply, 'edit', 'Edited')),
  ).rejects.toThrow();
  await run((tx) => changeComment(tx, learner.id, studio, reply, 'report'));
  expect(
    (await run((tx) => thread(tx, teacher.id, studio))).find((r) => r.id === reply),
  ).toMatchObject({ reported: true, instructor: true });
  await run((tx) => changeComment(tx, teacher.id, studio, reply, 'hide'));
  expect(
    (await run((tx) => thread(tx, learner.id, studio))).find((r) => r.id === reply)?.body,
  ).toBeNull();
  await run((tx) => setChoice(tx, learner.id, 'reply', false));
  await run((tx) => postComment(tx, teacher.id, studio, 'Another answer', comment));
  expect(
    (await ok('courses/notifications', learner)).items.filter(
      (n: { type: string }) => n.type === 'reply',
    ),
  ).toHaveLength(1);
  await run((tx) => changeComment(tx, learner.id, studio, comment, 'delete'));
  await run((tx) => toggleDiscussion(tx, teacher.id, courseId, false));
  await expect(run((tx) => thread(tx, learner.id, studio))).rejects.toThrow();
  await run((tx) => toggleDiscussion(tx, teacher.id, courseId, true));
  await run((tx) => toggleDiscussion(tx, owner.id, null, false));
  await expect(run((tx) => thread(tx, learner.id, studio))).rejects.toThrow();
  await run((tx) => rate(tx, learner.id, courseId, { rating: 4, body: 'Clear lessons' }));
  expect((await publicRatings()).has(courseId)).toBe(false);
  await run((tx) => setReviewsPublic(tx, owner.id, true));
  expect((await publicRatings()).get(courseId)).toBe(4);
  await run((tx) => hideReview(tx, owner.id, courseId, learner.id, true));
  expect((await publicRatings()).has(courseId)).toBe(false);
});
it('revokes group access without disturbing another source and filters group announcements and directory', async () => {
  await run((tx) => setMembership(tx, owner.id, groupId, other.id, true));
  await run((tx) => grantCourseAccess(tx, { courseId, userId: other.id, source: 'order:fixture' }));
  expect((await ok('admin/accounts/users?groupId=' + groupId, owner)).total).toBe(2);
  const empty = (await run((tx) => createGroup(tx, owner.id, 'Empty'))).id;
  const metrics = await ok(
    'admin/analytics/overview?courseId=' + courseId + '&groupId=' + groupId,
    owner,
  );
  expect(metrics.enrolments).toBe(2);
  expect(
    (await ok('admin/analytics/overview?courseId=' + courseId + '&groupId=' + empty, owner))
      .enrolments,
  ).toBe(0);
  expect(
    (
      await ok('admin/courses/announcements', owner, {
        id: uuid(),
        groupId,
        titles: { en: 'Studio opens' },
      })
    ).recipients,
  ).toBe(2);
  await run((tx) => setGroupCourse(tx, owner.id, groupId, courseId, null, false));
  expect(await hasCourseAccess(other.id, courseId)).toBe(true);
  expect(await hasCourseAccess(learner.id, courseId)).toBe(false);
});
