import { beforeAll, expect, it } from 'vitest';
import { eq, and, sql } from 'drizzle-orm';
import { PDFDocument } from 'pdf-lib';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import { user, enrolments } from '../../../platform/db/schema';
import { mediaViewer, issueTicket } from '../../storage';
import { getBoss } from '../../../platform/jobs';
import { setSetting } from '../../../platform/settings';
import { jobs } from '../jobs';
import { grants, certificates, notifications } from '../db/schema';
import {
  grantCourseAccess,
  revokeCourseAccess,
  hasCourseAccess,
  getCourseProgress,
  getLearningMetrics,
} from '../index';
import { readCurriculum } from '../server/curriculum';
import { runReminder } from '../server/events';
import type { CourseInput } from '../server/content';

const uuid = () => crypto.randomUUID();
const paid = uuid(),
  preview = uuid(),
  draft = uuid(),
  section = uuid(),
  video = uuid();
const fixture = (): CourseInput => ({
  slug: 'learning-' + uuid(),
  status: 'published',
  defaultLocale: 'he',
  coverId: null,
  translations: {
    he: { title: 'קורס React', description: 'תיאור בעברית' },
    en: { title: 'React course' },
  },
  sections: [
    {
      id: section,
      status: 'published',
      titles: { he: 'יחידה' },
      lessons: [
        {
          id: paid,
          status: 'published',
          preview: false,
          translations: {
            he: {
              title: 'שיעור',
              blocks: [{ type: 'video', id: video, src: 'https://vimeo.com/123' }],
            },
          },
        },
        {
          id: preview,
          status: 'published',
          preview: true,
          translations: { he: { title: 'מבוא', blocks: [] }, en: { title: 'Introduction' } },
        },
        {
          id: draft,
          status: 'draft',
          preview: true,
          translations: { he: { title: 'טיוטה', blocks: [] } },
        },
      ],
    },
  ],
});
function call(path: string, method = 'GET', body?: unknown, cookie = '') {
  return apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-courses-peer': '192.0.2.6',
      origin: 'http://localhost',
      cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function ok(path: string, method = 'GET', body?: unknown, cookie = '') {
  const r = await call(path, method, body, cookie);
  const value = await r.json();
  expect(r.status, JSON.stringify(value)).toBe(200);
  return value;
}
async function account(name: string) {
  const r = await call('auth/sign-up/email', 'POST', {
    name,
    email: uuid() + '@example.test',
    password: uuid(),
  });
  const data = await r.json();
  expect(r.status, JSON.stringify(data)).toBe(200);
  return {
    id: String(data.user.id),
    cookie: r.headers
      .getSetCookie()
      .map((s) => s.split(';')[0])
      .join('; '),
  };
}
let learner: Awaited<ReturnType<typeof account>>,
  admin: typeof learner,
  outsider: typeof learner,
  courseId: string,
  slug: string;
beforeAll(async () => {
  const boss = await getBoss();
  for (const job of jobs) await boss.createQueue(job.name);
  admin = await account('School');
  learner = await account('נועה Cohen');
  outsider = await account('Visitor');
  await db().update(user).set({ role: 'admin' }).where(eq(user.id, admin.id));
  const input = fixture();
  slug = input.slug;
  const result = await ok('admin/courses', 'POST', input, admin.cookie);
  courseId = result.id;
  expect(result.unpublishedLessons).toEqual([draft]);
});
it('routes real sessions, the editable syllabus, nested validation, free previews and referenced media', async () => {
  expect((await call('admin/courses', 'GET', undefined, learner.cookie)).status).toBe(403);
  const tree = await ok('courses/catalogue/' + slug + '?locale=en');
  expect(tree.sections[0].lessons.map((l: { id: string }) => l.id)).toEqual([paid, preview]);
  expect(tree.title).toBe('React course');
  expect(tree.description).toBe('תיאור בעברית');
  expect((await call('courses/lessons/' + paid)).status).toBe(401);
  expect((await call('courses/lessons/' + paid, 'GET', undefined, outsider.cookie)).status).toBe(
    403,
  );
  expect((await call('courses/lessons/' + draft)).status).toBe(404);
  expect(await ok('courses/lessons/' + preview + '?locale=en')).toMatchObject({
    title: 'Introduction', titleLocale: 'en', blocksLocale: 'he', blocks: [],
  });
  const file = await ok(
    'admin/courses/media',
    'POST',
    {
      courseId,
      name: 'notes.txt',
      mimeType: 'text/plain',
      data: Buffer.from('lesson notes').toString('base64'),
    },
    admin.cookie,
  );
  const edit = await readCurriculum(db(), courseId);
  edit.sections[0].lessons[0].translations.he!.blocks!.push({
    type: 'attachment',
    assetId: file.id,
    label: 'Notes',
  });
  const saved = await ok('admin/courses/' + courseId, 'PUT', edit, admin.cookie);
  expect((await call('admin/courses/' + courseId, 'PUT', edit, admin.cookie)).status).toBe(409);
  expect((await call('courses/media/' + file.id)).status).toBe(404);
  await db().transaction((tx) =>
    grantCourseAccess(tx, { userId: learner.id, courseId, source: 'order:1', locale: 'he' }),
  );
  const minePath = 'courses/mine/' + courseId + '?locale=en';
  expect((await call(minePath)).status).toBe(401);
  expect(await ok(minePath, 'GET', undefined, outsider.cookie)).toBeNull();
  const entry = await ok(minePath, 'GET', undefined, learner.cookie);
  expect(entry).toMatchObject({ id: courseId, totalLessons: 2, completedLessons: 0, title: 'React course',
    lastStudiedAt: null, next: { kind: 'lesson', id: paid, title: 'שיעור' } });
  expect(await ok('courses/mine?locale=en', 'GET', undefined, learner.cookie)).toEqual([entry]);
  await ok('courses/lessons/' + preview + '/progress', 'POST', {}, learner.cookie);
  expect(await ok(minePath, 'GET', undefined, learner.cookie)).toMatchObject({
    completedLessons: 0, lastStudiedAt: expect.any(String), next: { kind: 'lesson', id: preview },
  });
  const address = await call('courses/media/' + file.id, 'GET', undefined, learner.cookie);
  expect(address.status).toBe(307);
  const signedPath = address.headers.get('location')!.replace('/api/','');
  expect((await call(signedPath,'GET',undefined,outsider.cookie)).status).toBe(404);
  const session = await mediaViewer(new Headers({cookie:learner.cookie}));
  const expired = issueTicket('attachments/'+file.id,session!.binding,0);
  expect((await call('courses/media/'+file.id+'?ticket='+expired,'GET',undefined,learner.cookie)).status).toBe(403);
  const media = await call(signedPath, 'GET', undefined, learner.cookie);
  expect(media.status).toBe(200);
  expect(await media.text()).toBe('lesson notes');
  expect(media.headers.get('content-disposition')).toContain('attachment');
  edit.revision = saved.revision;
  edit.sections[0].lessons.reverse();
  await ok('admin/courses/' + courseId, 'PUT', edit, admin.cookie);
  const reordered = await ok('courses/catalogue/' + slug);
  expect(reordered.sections[0].lessons[0].id).toBe(preview);
});
it('preserves independent legacy and purchase grants, expiry, rollback and access checks', async () => {
  const input = { userId: outsider.id, courseId };
  await db()
    .insert(enrolments)
    .values({ ...input, source: 'invite:legacy' });
  await db().transaction((tx) => grantCourseAccess(tx, { ...input, source: 'order:paid' }));
  await db().transaction((tx) => revokeCourseAccess(tx, { ...input, source: 'order:paid' }));
  expect(await hasCourseAccess(outsider.id, courseId)).toBe(true);
  await db().transaction((tx) => revokeCourseAccess(tx, { ...input, source: 'invite:legacy' }));
  expect(await hasCourseAccess(outsider.id, courseId)).toBe(false);
  expect(await ok('courses/mine/' + courseId, 'GET', undefined, outsider.cookie)).toBeNull();
  await expect(
    db().transaction(async (tx) => {
      await grantCourseAccess(tx, { ...input, source: 'rolled-back' });
      throw Error('rollback');
    }),
  ).rejects.toThrow('rollback');
  expect(await db().select().from(grants).where(eq(grants.source, 'rolled-back'))).toHaveLength(0);
  await db().transaction((tx) =>
    grantCourseAccess(tx, { ...input, source: 'expired', expiresAt: new Date(0) }),
  );
  expect(await ok('courses/mine', 'GET', undefined, outsider.cookie)).toEqual([]);
  expect(
    (
      await call(
        'courses/lessons/' + paid + '/progress',
        'POST',
        { complete: true },
        outsider.cookie,
      )
    ).status,
  ).toBe(403);
});
it('enforces quiz and video gates, serializes concurrent attempts and issues one bilingual branded certificate', async () => {
  await setSetting('site.name', 'בית הספר');
  await db().transaction((tx) =>
    grantCourseAccess(tx, { userId: learner.id, courseId, source: 'order:1', locale: 'he' }),
  );
  const key = uuid(),
    choice = uuid(),
    multiple = uuid(),
    short = uuid(),
    a = uuid(),
    b = uuid();
  const prompt = { he: 'שאלה' },
    options = [
      { id: a, label: { he: 'א' } },
      { id: b, label: { he: 'ב' } },
    ];
  const quiz = await ok(
    'admin/courses/quizzes',
    'POST',
    {
      courseId,
      lessonId: paid,
      titles: { he: 'בוחן' },
      required: true,
      passMark: 100,
      attemptLimit: 2,
      questions: [
        { id: key, type: 'boolean', prompt, correct: true },
        { id: choice, type: 'choice', prompt, options, correct: a },
        { id: multiple, type: 'multiple', prompt, options, correct: [a, b] },
        { id: short, type: 'short', prompt, accepted: ['Tel Aviv'] },
      ],
    },
    admin.cookie,
  );
  const quizPath = 'courses/quizzes/' + quiz.id + '/attempts?locale=he',
    progressPath = 'courses/lessons/' + paid + '/progress?locale=he';
  const submit = (answer: boolean) => ({
    version: quiz.version,
    requestId: uuid(),
    answers: { [key]: answer, [choice]: a, [multiple]: [b, a], [short]: 'tel   aviv' },
  });
  const view = await ok(
    'courses/' + courseId + '/quizzes?locale=he',
    'GET',
    undefined,
    learner.cookie,
  );
  expect(view[0].questions[0]).not.toHaveProperty('correct');
  expect(await ok(quizPath, 'POST', submit(false), learner.cookie)).toMatchObject({
    passed: false,
    score: 75,
    correct: 3,
    total: 4,
  });
  await ok(progressPath, 'POST', { video: { id: video, percent: 91 } }, learner.cookie);
  expect((await call(progressPath, 'POST', { complete: true }, learner.cookie)).status).toBe(409);
  const pass = submit(true),
    results = await Promise.all([
      ok(quizPath, 'POST', pass, learner.cookie),
      ok(quizPath, 'POST', pass, learner.cookie),
    ]);
  expect(results[0]).toEqual(results[1]);
  expect(results[0].score).toBe(100);
  expect((await call(quizPath, 'POST', submit(true), learner.cookie)).status).toBe(409);
  const first = await ok(progressPath, 'POST', { complete: true }, learner.cookie);
  const lower = await ok(
    progressPath,
    'POST',
    { video: { id: video, percent: 10 } },
    learner.cookie,
  );
  expect(lower.completed).toBe(true);
  expect(lower.watched[video]).toBe(91);
  expect(await ok('courses/' + courseId + '/progress', 'GET', undefined, learner.cookie)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ lessonId: paid, completed: true, watched: { [video]: 91 } }),
    ]),
  );
  expect(first.course.resumeLessonId).toBe(preview);
  const exam = await ok(
    'admin/courses/quizzes',
    'POST',
    {
      courseId,
      lessonId: null,
      titles: { en: 'Final exam' },
      required: true,
      passMark: 100,
      attemptLimit: 1,
      questions: [{ id: key, type: 'boolean', prompt, correct: true }],
    },
    admin.cookie,
  );
  const finish = 'courses/lessons/' + preview + '/progress?locale=he';
  await Promise.all([
    ok(finish, 'POST', { complete: true }, learner.cookie),
    ok(finish, 'POST', { complete: true }, learner.cookie),
  ]);
  expect(await getCourseProgress(learner.id, courseId)).toMatchObject({
    percent: 100,
    completed: false,
  });
  const libraryEntry = () => ok('courses/mine/' + courseId, 'GET', undefined, learner.cookie);
  expect(await libraryEntry()).toMatchObject({ next: { kind: 'finalQuiz' }, completed: false, percent: 100 });
  expect(await ok('courses/certificates', 'GET', undefined, learner.cookie)).toEqual([]);
  await ok(
    'courses/quizzes/' + exam.id + '/attempts?locale=he',
    'POST',
    { requestId: uuid(), version: exam.version, answers: { [key]: true } },
    learner.cookie,
  );
  expect((await getCourseProgress(learner.id, courseId)).completed).toBe(true);
  expect(await libraryEntry()).toMatchObject({ next: { kind: 'overview' }, completed: true });
  const certs = await ok('courses/certificates', 'GET', undefined, learner.cookie);
  expect(certs).toHaveLength(1);
  const cert = certs[0];
  expect(await ok('courses/certificates/' + cert.id + '/verify')).toMatchObject({
    school: 'בית הספר',
    learner: 'נועה Cohen',
    locale: 'he',
  });
  const url = 'courses/certificates/' + cert.id + '/pdf';
  expect((await call(url, 'GET', undefined, outsider.cookie)).status).toBe(404);
  const address = await call(url,'GET',undefined,learner.cookie);
  expect(address.status).toBe(307);
  const pdf = await call(address.headers.get('location')!.replace('/api/',''), 'GET', undefined, learner.cookie);
  expect(pdf.headers.get('content-type')).toBe('application/pdf');
  const doc = await PDFDocument.load(await pdf.arrayBuffer());
  expect(doc.getPageCount()).toBe(1);
  expect(doc.getTitle()).toContain('תעודת סיום');
  const now = new Date(Date.now() + 60000),
    from = new Date(0),
    metrics = await getLearningMetrics({ courseId, from, to: now });
  expect(metrics.completions).toBe(1);
  expect(metrics.courses[0].cohortCompleted).toBe(1);
  expect(metrics.lessons.find((l) => l.lessonId === paid)?.cohortCompleted).toBe(1);
  expect(metrics.activeLearners).toBe(1);
  expect(metrics.lessons.find((l) => l.lessonId === paid)?.completed).toBe(1);
  expect((await getLearningMetrics({ from, to: new Date(1) })).completions).toBe(0);
  expect(
    await db().select().from(certificates).where(eq(certificates.courseId, courseId)),
  ).toHaveLength(1);
  // A new quiz version reopens the gate on its already completed lesson.
  const [editable] = (await ok('admin/courses/' + courseId + '/quizzes', 'GET', undefined, admin.cookie))
    .filter((q: { id: string }) => q.id === quiz.id);
  await ok('admin/courses/quizzes/' + quiz.id, 'PUT', editable, admin.cookie);
  expect(await libraryEntry()).toMatchObject({ next: { kind: 'lessonQuiz', id: paid }, percent: 100, completed: false });

});
it('schedules recurring reminders transactionally, filters visibility, and delivers each occurrence once', async () => {
  await db().transaction((tx) =>
    grantCourseAccess(tx, { userId: learner.id, courseId, source: 'order:1', locale: 'he' }),
  );
  const startsAt = new Date(Date.now() + 3600000),
    now = new Date(+startsAt - 60000);
  const body = {
    courseId,
    titles: { he: 'מפגש' },
    url: 'https://example.test/meet',
    startsAt: startsAt.toISOString(),
    durationMinutes: 60,
    intervalDays: 7,
    occurrences: 2,
    reminderMinutes: 15,
  };
  const event = await ok('admin/courses/events', 'POST', body, admin.cookie);
  const { rows } = await db().execute<{ n: number }>(sqlJobs(event.id));
  expect(rows[0].n).toBe(2);
  const q =
    '?from=' +
    encodeURIComponent(new Date(+startsAt - 3600000).toISOString()) +
    '&to=' +
    encodeURIComponent(new Date(+startsAt + 8 * 86400000).toISOString()) +
    '&locale=he';
  expect(await ok('courses/events' + q)).toHaveLength(0);
  expect(await ok('courses/events' + q, 'GET', undefined, learner.cookie)).toHaveLength(2);
  const ics = 'courses/events/' + event.id + '/calendar?locale=he';
  expect((await call(ics)).status).toBe(404);
  expect(await (await call(ics, 'GET', undefined, learner.cookie)).text()).toContain(
    'RRULE:FREQ=DAILY;INTERVAL=7;COUNT=2\r\n',
  );
  await runReminder({ ...event, n: 0 }, new Date(+startsAt - 3600000));
  expect(
    await db().select().from(notifications).where(eq(notifications.type, 'reminder')),
  ).toHaveLength(0);
  await Promise.all([runReminder({ ...event, n: 0 }, now), runReminder({ ...event, n: 0 }, now)]);
  const notices = await db().select().from(notifications).where(eq(notifications.type, 'reminder'));
  expect(notices).toHaveLength(1);
  expect(notices[0].userId).toBe(learner.id);
  const edit = await ok(
    'admin/courses/events/' + event.id,
    'PUT',
    { ...body, version: event.version, courseId: null },
    admin.cookie,
  );
  await runReminder({ ...event, n: 1 }, new Date(+now + 7 * 86400000));
  expect(
    await db().select().from(notifications).where(eq(notifications.type, 'reminder')),
  ).toHaveLength(1);
  expect(edit.version).toBe(2);
  expect(await ok('courses/events' + q)).toHaveLength(2);
  const target = notices[0].id;
  await jobs.find((j) => j.name === 'courses.notification-email')!.run({ id: target });
  expect(
    (await db().select().from(notifications).where(eq(notifications.id, target)))[0].mailStatus,
  ).toBe('not_configured');
  const n = await ok('courses/notifications', 'GET', undefined, learner.cookie);
  // The header bell's count agrees with the list's, and drops when one is read.
  expect((await ok('courses/notifications/unread', 'GET', undefined, learner.cookie)).count).toBe(
    n.unread,
  );
  expect((await call('courses/notifications/unread', 'GET')).status).toBe(401);
  // The bell's pop-up: the same newest notices as ready sentences with where each leads.
  const latest = await ok('courses/notifications/latest?locale=en', 'GET', undefined, learner.cookie);
  expect(latest.unread).toBe(n.unread);
  expect(latest.items.map((i: { id: string }) => i.id)).toEqual(n.items.slice(0, 5).map((i: { id: string }) => i.id));
  const reminder = latest.items.find((i: { id: string }) => i.id === target);
  expect(reminder).toMatchObject({ kind: 'Live session', href: '/en/events', read: false, markRead: '/api/courses/notifications/' + target });
  expect(reminder.text).toContain(n.items.find((i: { id: string }) => i.id === target).title);
  expect((await call('courses/notifications/latest', 'GET')).status).toBe(401);
  // Opening it from the pop-up sends its markRead.
  await ok(reminder.markRead.replace(/^\/api\//, ''), 'PATCH', { action: 'read' }, learner.cookie);
  expect((await ok('courses/notifications', 'GET', undefined, learner.cookie)).unread).toBe(
    n.unread - 1,
  );
  expect((await ok('courses/notifications/unread', 'GET', undefined, learner.cookie)).count).toBe(
    n.unread - 1,
  );
  expect(
    (await call('courses/notifications/' + target, 'PATCH', { action: 'dismiss' }, outsider.cookie))
      .status,
  ).toBe(404);
  await ok('courses/notifications/' + target, 'PATCH', { action: 'dismiss' }, learner.cookie);
  expect(
    (await ok('courses/notifications', 'GET', undefined, learner.cookie)).items.map(
      (i: { id: string }) => i.id,
    ),
  ).not.toContain(target);
  const announcement = { id: uuid(), titles: { en: 'Private update' }, userId: outsider.id };
  await ok('admin/courses/announcements', 'POST', announcement, admin.cookie);
  await ok('admin/courses/announcements', 'POST', announcement, admin.cookie);
  expect(
    await db()
      .select()
      .from(notifications)
      .where(and(eq(notifications.type, 'announcement'), eq(notifications.userId, outsider.id))),
  ).toHaveLength(1);
});
const sqlJobs = (id: string) =>
  sql`select count(*)::int as n from pgboss.job where name='courses.event-reminder' and data->>'id'=${id}`;
it('publishes every learning route in the real OpenAPI document', async () => {
  const spec = await ok('openapi.json');
  expect(spec.paths['/api/admin/courses/{id}'].put.requestBody.required).toBe(true);
  expect(
    spec.paths['/api/courses/certificates/{id}/pdf'].get.responses['200'].content,
  ).toHaveProperty('application/pdf');
  expect(
    Object.keys(spec.paths).filter(
      (path) => path.startsWith('/api/courses') || path.startsWith('/api/admin/courses'),
    ).length,
  ).toBeGreaterThan(20);
});
it('finds one announcement recipient by name or email for administrators only', async () => {
  expect((await call('admin/courses/people?q=noa', 'GET', undefined, learner.cookie)).status).toBe(403);
  const found = await ok('admin/courses/people?q=' + encodeURIComponent('נועה'), 'GET', undefined, admin.cookie);
  expect(found.map((p: { id: string }) => p.id)).toEqual([learner.id]);
  // LIKE wildcards in the query are literal text, not patterns.
  expect(await ok('admin/courses/people?q=%25', 'GET', undefined, admin.cookie)).toEqual([]);
  expect((await call('admin/courses/people?q=', 'GET', undefined, admin.cookie)).status).toBe(400);
});

it('reads multiple enrolments together and excludes an expired active grant', async () => {
  const create = () => ok('admin/courses', 'POST', {
    ...fixture(), sections: [], slug: 'library-' + uuid(),
  }, admin.cookie);
  const first = await create(), second = await create();
  await db().insert(enrolments).values([first, second].map(({ id }) => ({
    userId: outsider.id, courseId: id, source: 'library-test',
  })));
  const list = () => ok('courses/mine', 'GET', undefined, outsider.cookie);
  expect((await list()).map((entry: { id: string }) => entry.id).sort()).toEqual([first.id, second.id].sort());
  await db().update(enrolments).set({ expiresAt: new Date(0) })
    .where(and(eq(enrolments.courseId, first.id), eq(enrolments.userId, outsider.id)));
  expect(await list()).toMatchObject([{ id: second.id, next: { kind: 'overview' }, completed: false }]);
  expect(await ok('courses/mine/' + first.id, 'GET', undefined, outsider.cookie)).toBeNull();
});
