import { beforeAll, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import { courses, enrolments, user } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';

const password = crypto.randomUUID();
async function request(path: string, method: string, body?: unknown, cookie = '') {
  return apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      'x-courses-peer': '192.0.2.16',
      origin: 'http://localhost',
      'content-type': 'application/json',
      cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function json(path: string, method: string, body?: unknown, cookie = '') {
  const response = await request(path, method, body, cookie);
  const data = await response.json();
  expect(response.ok, JSON.stringify(data)).toBe(true);
  return data;
}
let cookie: string;
let courseId: string;
const courseSlug = 'source';
const lessonId = crypto.randomUUID();
beforeAll(async () => {
  for (const name of ['courses.notification-email', 'accounts.email'])
    await (await getBoss()).createQueue(name);
  const response = await request('auth/sign-up/email', 'POST', {
    email: 'admin@example.test',
    password,
    name: 'Admin',
  });
  expect(response.ok).toBe(true);
  const { user: actor } = await response.json();
  await db().update(user).set({ role: 'admin' }).where(eq(user.id, actor.id));
  cookie = response.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
  ({ id: courseId } = await json(
    'admin/courses',
    'POST',
    {
      slug: courseSlug,
      status: 'published',
      defaultLocale: 'en',
      coverId: null,
      translations: { en: { title: 'Fieldwork', description: 'Take notes' } },
      sections: [],
    },
    cookie,
  ));
});
it('reports all bad rows, previews without issuing links and grants a repeated import once', async () => {
  const input = {
    locale: 'he',
    delivery: 'link',
    dryRun: false,
    csv: 'email,course\nbad,missing\na@b.test,missing2',
  };
  const submit = (value: typeof input) =>
    json('admin/import-export/learners', 'POST', value, cookie);
  const invalid = await submit(input);
  expect(invalid.problems).toEqual([
    { row: 2, code: 'email' },
    { row: 2, code: 'course' },
    { row: 3, code: 'course' },
  ]);
  const email = 'guest@example.test';
  input.csv = 'email,course\r\n"' + email + '",source\r\n' + email + ',source';
  expect(await submit({ ...input, dryRun: true })).toMatchObject({
    count: 1,
    applied: false,
    problems: [],
    links: [],
  });
  const issued = await submit(input);
  expect(issued.links).toHaveLength(1);
  expect(await submit(input)).toMatchObject({ applied: true, links: [] });
  const code = new URL(issued.links[0].url).searchParams.get('code');
  await json('accounts/register', 'POST', { email, name: 'Guest', locale: 'he', password, code });
  await submit(input);
  expect(
    await db().select().from(enrolments).where(eq(enrolments.courseId, courseId)),
  ).toHaveLength(1);
});
it('maps sections, localized lessons, attachments and quizzes into a new draft and rolls back an invalid reference', async () => {
  const asset = await json(
    'admin/courses/media',
    'POST',
    {
      courseId,
      name: 'notes.txt',
      mimeType: 'text/plain',
      data: Buffer.from('course notes').toString('base64'),
    },
    cookie,
  );
  const original = await json('admin/courses/' + courseId, 'GET', undefined, cookie);
  await json(
    'admin/courses/' + courseId,
    'PUT',
    {
      ...original,
      sections: [
        {
          id: crypto.randomUUID(),
          status: 'published',
          titles: { en: 'Start' },
          lessons: [
            {
              id: lessonId,
              status: 'published',
              preview: false,
              translations: {
                en: {
                  title: 'Notes',
                  blocks: [{ type: 'attachment', assetId: asset.id, label: 'Download' }],
                },
                he: { title: 'הערות' },
              },
            },
          ],
        },
      ],
    },
    cookie,
  );
  await json(
    'admin/courses/quizzes',
    'POST',
    {
      courseId,
      lessonId,
      titles: { en: 'Check' },
      required: true,
      passMark: 100,
      attemptLimit: 3,
      questions: [
        { type: 'boolean', id: crypto.randomUUID(), prompt: { en: 'Ready?' }, correct: true },
      ],
    },
    cookie,
  );
  const path = 'admin/import-export/courses';
  const archive = await json(path + '/' + courseId, 'GET', undefined, cookie);
  expect((await request(path + '/' + courseId, 'GET')).status).toBe(401);
  const imported = await json(path, 'POST', { archive, slug: 'copy' }, cookie);
  const copy = await json(path + '/' + imported.id, 'GET', undefined, cookie);
  const lesson = copy.course.sections[0].lessons[0];
  expect(lesson.id).not.toBe(lessonId);
  expect(lesson.translations.he.title).toBe('הערות');
  expect(copy.course.status).toBe('draft');
  expect(copy.quizzes[0]).toMatchObject({
    lessonId: lesson.id,
    questions: archive.quizzes[0].questions,
  });
  expect(copy.media[0].id).not.toBe(asset.id);
  expect(copy.media[0].id).toBe(lesson.translations.en.blocks[0].assetId);
  expect(copy.media[0].data).toBe(archive.media[0].data);
  archive.quizzes[0].lessonId = crypto.randomUUID();
  expect((await request(path, 'POST', { archive, slug: 'broken' }, cookie)).status).toBe(400);
  expect(await db().select().from(courses).where(eq(courses.slug, 'broken'))).toHaveLength(0);
});
