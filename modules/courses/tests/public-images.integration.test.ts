import { beforeAll, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { jobs } from '../jobs';
import { readCurriculum } from '../server/curriculum';
import type { CourseInput } from '../server/content';

// Published covers and page pictures are public: no redirect, cacheable, resized on request.
// Unpublished covers and lesson pictures keep the viewer check and the session-bound ticket.

const uuid = () => crypto.randomUUID();
const lesson = uuid();
const fixture = (): CourseInput => ({
  slug: 'pictures-' + uuid(),
  status: 'draft',
  defaultLocale: 'en',
  coverId: null,
  translations: { en: { title: 'Pictures course', description: 'Covers and diagrams' } },
  sections: [
    {
      id: uuid(),
      status: 'published',
      titles: { en: 'Unit' },
      lessons: [
        {
          id: lesson,
          status: 'published',
          preview: false,
          translations: { en: { title: 'Paid lesson', blocks: [] } },
        },
      ],
    },
  ],
});
function call(path: string, cookie = '', headers: Record<string, string> = {}) {
  return apiApp.request('http://localhost/api/' + path, {
    headers: { 'x-courses-peer': '192.0.2.7', origin: 'http://localhost', cookie, ...headers },
  });
}
async function send(path: string, method: string, body: unknown, cookie: string) {
  const r = await apiApp.request('http://localhost/api/' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-courses-peer': '192.0.2.7',
      origin: 'http://localhost',
      cookie,
    },
    body: JSON.stringify(body),
  });
  const value = await r.json();
  expect(r.status, JSON.stringify(value)).toBe(200);
  return value;
}
async function account(name: string) {
  const r = await apiApp.request('http://localhost/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-courses-peer': '192.0.2.7', origin: 'http://localhost' },
    body: JSON.stringify({ name, email: uuid() + '@example.test', password: uuid() }),
  });
  expect(r.status).toBe(200);
  return { id: String((await r.json()).user.id), cookie: r.headers.getSetCookie().map((s) => s.split(';')[0]).join('; ') };
}
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 60 } } }).png().toBuffer();
const upload = async (courseId: string, name: string, data: Buffer, cookie: string) =>
  (await send('admin/courses/media', 'POST', { courseId, name, mimeType: 'image/png', data: data.toString('base64') }, cookie)) as { id: string };
const widthOf = async (r: Response) => (await sharp(Buffer.from(await r.arrayBuffer())).metadata()).width;

let admin: Awaited<ReturnType<typeof account>>, courseId: string, cover: string, lessonPicture: string;
beforeAll(async () => {
  const boss = await getBoss();
  for (const job of jobs) await boss.createQueue(job.name);
  admin = await account('School');
  await db().update(user).set({ role: 'owner' }).where(eq(user.id, admin.id));
  courseId = (await send('admin/courses', 'POST', fixture(), admin.cookie)).id;
  cover = (await upload(courseId, 'cover.png', await picture(2400, 1000), admin.cookie)).id;
  lessonPicture = (await upload(courseId, 'diagram.png', await picture(800, 600), admin.cookie)).id;
  const edit = await readCurriculum(db(), courseId);
  edit.coverId = cover;
  edit.sections[0]!.lessons[0]!.translations.en!.blocks!.push({ type: 'image', assetId: lessonPicture, alt: 'Diagram' });
  await send('admin/courses/' + courseId, 'PUT', edit, admin.cookie);
});
async function publish(status: 'draft' | 'published') {
  const edit = await readCurriculum(db(), courseId);
  edit.status = status;
  await send('admin/courses/' + courseId, 'PUT', edit, admin.cookie);
}

it('keeps an unpublished course cover and lesson pictures behind the viewer check and ticket', async () => {
  expect((await call('courses/media/' + cover)).status).toBe(404);
  expect((await call('courses/media/' + cover + '?w=640')).status).toBe(404);
  const owner = await call('courses/media/' + cover + '?w=640', admin.cookie);
  expect(owner.status).toBe(307);
  expect(owner.headers.get('location')).toMatch(/\?w=640&ticket=/);
  const signed = await call(owner.headers.get('location')!.replace('/api/', ''), admin.cookie);
  expect(signed.status).toBe(200);
  expect(signed.headers.get('cache-control')).toBe('private, no-store');
  expect(signed.headers.get('content-type')).toBe('image/webp');
  expect(await widthOf(signed)).toBe(640);
  // Someone else's session cannot use the owner's ticket.
  const visitor = await account('Visitor');
  expect((await call(owner.headers.get('location')!.replace('/api/', ''), visitor.cookie)).status).toBe(404);
});

it('serves a published cover directly, cacheable, at the stored width that fits', async () => {
  await publish('published');
  const original = await call('courses/media/' + cover);
  expect(original.status).toBe(200);
  expect(original.headers.get('content-type')).toBe('image/png');
  expect(original.headers.get('cache-control')).toMatch(/^public, max-age=\d+/);
  expect(await widthOf(original)).toBe(2400);

  const resized = await call('courses/media/' + cover + '?w=500');
  expect(resized.status).toBe(200);
  expect(resized.headers.get('content-type')).toBe('image/webp');
  expect(resized.headers.get('content-disposition')).toContain("inline; filename*=UTF-8''cover.webp");
  expect(await widthOf(resized)).toBe(640);
  const etag = resized.headers.get('etag')!;
  expect(etag).toBe(`"${cover}-w640"`);
  // The stored copy answers the next request; a cached copy is confirmed without a body.
  expect(await widthOf(await call('courses/media/' + cover + '?w=640'))).toBe(640);
  const again = await call('courses/media/' + cover + '?w=640', '', { 'if-none-match': etag });
  expect(again.status).toBe(304);
  expect(await widthOf(await call('courses/media/' + cover + '?w=8000'))).toBe(1920);

  // The lesson's own picture stays private although its course is published.
  expect((await call('courses/media/' + lessonPicture)).status).toBe(404);
  expect((await call('courses/media/' + lessonPicture, admin.cookie)).status).toBe(307);
});

it('serves a picture on a published page directly and never enlarges it', async () => {
  const url = '/api/courses/media/' + lessonPicture;
  const section = { id: uuid(), kind: 'image' as const, heading: '', text: '', label: 'Diagram', url };
  const document = { title: 'Gallery', searchTitle: '', description: '', sections: [section] };
  const page = { slug: 'gallery', locale: 'en', revision: 0, publish: false, document };
  await send('admin/pages/draft', 'PUT', page, admin.cookie);
  expect((await call('courses/media/' + lessonPicture)).status).toBe(404);
  await send('admin/pages/draft', 'PUT', { ...page, revision: 1, publish: true }, admin.cookie);
  const shown = await call('courses/media/' + lessonPicture + '?w=1920');
  expect(shown.status).toBe(200);
  expect(shown.headers.get('cache-control')).toMatch(/^public/);
  expect(await widthOf(shown)).toBe(800);
});

it('protects the cover again once its course is unpublished', async () => {
  await publish('draft');
  expect((await call('courses/media/' + cover)).status).toBe(404);
  expect((await call('courses/media/' + cover + '?w=640')).status).toBe(404);
});
