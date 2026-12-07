import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { generateKeyPairSync, verify } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { db } from '../../../platform/db';
import { courses, lessons, sections } from '../../../platform/db/schema';
import { getSetting, setSetting } from '../../../platform/settings';
import { getBoss } from '../../../platform/jobs';
import { openObject, issueTicket, checkTicket } from '../../storage';
import { convert } from '../server/conversion';
import { asset, appendChunk, uploadPath } from '../server/uploads';
import { importIdentifier, hostedAddress } from '../server/providers';
import { videos } from '../db/schema';
const root = await mkdtemp(path.join(tmpdir(), 'courses-video-'));
let lessonId: string;
beforeAll(async () => {
  vi.stubEnv('COURSES_MEDIA_DIR', root);
  const [course] = await db().insert(courses).values({ slug: 'clips', title: 'Clips' }).returning();
  const [section] = await db()
    .insert(sections)
    .values({ courseId: course.id, title: 'One', position: 0 })
    .returning();
  const [lesson] = await db()
    .insert(lessons)
    .values({ sectionId: section.id, title: 'Clip', position: 0 })
    .returning();
  lessonId = lesson.id;
  await (await getBoss()).createQueue('video.convert');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});
it('resumes at the committed offset after a request dies, then queues once', async () => {
  const [v] = await db()
    .insert(videos)
    .values({ lessonId, provider: 'local', size: 6, name: 'clip', status: 'uploading' })
    .returning();
  const stream = (s: string) => new Blob([s]).stream();
  await appendChunk(v.id, 0, stream('abc'));
  await writeFile(uploadPath(v.id), 'xx', { flag: 'a' });
  await expect(appendChunk(v.id, 0, stream('def'))).rejects.toMatchObject({ status: 409 });
  await appendChunk(v.id, 3, stream('def'));
  expect(await asset(v.id)).toMatchObject({ offset: 6, status: 'queued' });
});
it('rebuilds interrupted renditions and issues a session-bound address with a hard expiry', async () => {
  const [v] = await db()
    .insert(videos)
    .values({
      lessonId,
      provider: 'local',
      size: 42,
      offset: 42,
      name: 'clip.mp4',
      status: 'converting',
    })
    .returning();
  await mkdir(path.dirname(uploadPath(v.id)), { recursive: true });
  await copyFile('tests/browser/fixtures/lesson.mp4', uploadPath(v.id));
  const interrupted = path.join(root, 'conversion', v.id);
  await mkdir(interrupted, { recursive: true });
  await writeFile(path.join(interrupted, 'v0.m3u8'), 'partial');
  await convert(v.id);
  expect(await asset(v.id)).toMatchObject({ status: 'ready', progress: 100 });
  expect(await text(await openObject('video/' + v.id + '/master.m3u8'))).toContain('v1.m3u8');
  expect(await text(await openObject('video/' + v.id + '/v0.m3u8'))).toContain('#EXT-X-ENDLIST');
  const token = issueTicket(v.id, 'session-a', 100000);
  expect(() => checkTicket(token, v.id, 'session-a', 339999)).not.toThrow();
  expect(() => checkTicket(token, v.id, 'session-b', 100001)).toThrow();
  expect(() => checkTicket(token, v.id, 'session-a', 340000)).toThrow();
  await convert(v.id);
});
it('imports private provider identifiers and signs with encrypted test credentials', async () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const mux = {
    provider: 'mux' as const,
    tokenId: 'fixture',
    apiKey: 'fixture',
    keyId: 'test-kid',
    signingKey: keys.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString().trim(),
  };
  const bunny = {
    provider: 'bunny' as const,
    library: '123',
    hostname: 'sample.b-cdn.net',
    apiKey: 'fixture',
    signingKey: 'test-secret',
  };
  const cf = {
    provider: 'cloudflare' as const,
    account: 'a'.repeat(32),
    hostname: 'customer-example.cloudflarestream.com',
    apiKey: 'fixture',
  };
  const exp = Math.floor(Date.now() / 1000) + 240;
  const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const u = new URL(String(url));
    if (u.host === 'api.mux.com')
      return Response.json({
        data: { status: 'ready', playback_ids: [{ policy: 'signed', id: 'playback' }] },
      });
    if (u.host === 'video.bunnycdn.com') return Response.json({ guid: 'asset', status: 4 });
    if (u.pathname.endsWith('/token')) {
      expect(JSON.parse(String(init?.body)).downloadable).toBe(false);
      return Response.json({ result: { token: 'signed.fixture.token' } });
    }
    if (u.host === 'api.cloudflare.com')
      return Response.json({ result: { requireSignedURLs: true, readyToStream: true } });
    if (
      u.host === 'player.mediadelivery.net' ||
      (u.host === bunny.hostname && !u.pathname.includes('bcdn_token='))
    )
      return new Response(null, { status: 403 });
    return new Response('#EXTM3U\n');
  });
  try {
    for (const c of [mux, bunny, cf]) {
      await setSetting(`video.${c.provider}`, c);
      expect(JSON.stringify(await getSetting(`video.${c.provider}`)) === JSON.stringify(c)).toBe(
        true,
      );
      const id = await importIdentifier(c, 'asset');
      const url = new URL(await hostedAddress(c, id, exp));
      if (c.provider === 'mux') {
        const [header, body, sig] = url.searchParams.get('token')!.split('.');
        expect(JSON.parse(Buffer.from(body, 'base64url').toString())).toEqual({
          sub: 'playback',
          aud: 'v',
          exp,
        });
        expect(
          verify(
            'RSA-SHA256',
            Buffer.from(header + '.' + body),
            keys.publicKey,
            Buffer.from(sig, 'base64url'),
          ),
        ).toBe(true);
      } else if (c.provider === 'bunny') {
        expect(url.pathname).toContain('bcdn_token=HS256-');
        expect(url.pathname).toContain('expires=' + exp);
      } else expect(url.pathname).toBe('/signed.fixture.token/manifest/video.m3u8');
    }
  } finally {
    fetcher.mockRestore();
  }
});
