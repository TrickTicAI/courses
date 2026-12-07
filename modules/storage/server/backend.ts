import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AwsClient } from 'aws4fetch';
import type { z } from 'zod';
import type { Backend } from '../db/schema';
import type { s3Settings } from '../settings';
import { getSetting } from '../../../platform/settings';
import { ApiProblem } from '../../../platform/http/router';

export const mediaRoot = () => path.resolve(process.env.COURSES_MEDIA_DIR || '.local/media');
type S3 = z.infer<typeof s3Settings>;
async function request(
  key: string,
  method: string,
  headers: Record<string, string> = {},
  body?: Readable,
  config?: S3,
) {
  const s = config ?? (await getSetting('storage.s3'));
  if (!s) throw new ApiProblem(409, 'storage_unconfigured');
  const client = new AwsClient({ ...s, service: 's3', retries: 0 });
  const url = s.endpoint.replace(/\/$/, '') + '/' + s.bucket + '/' + key;
  // Sign headers independently so a PUT streams from disk without making a Request clone.
  const signed = await client.sign(url, { method, headers });
  const result = await fetch(url, {
    method,
    headers: signed.headers,
    redirect: 'error',
    ...(body ? { body: Readable.toWeb(body) as BodyInit, duplex: 'half' as const } : {}),
  });
  if (!result.ok && !(method === 'DELETE' && result.status === 404)) {
    await result.body?.cancel();
    throw new ApiProblem(502, 'storage_unavailable');
  }
  return result;
}
export function verifyBucket(config: S3) {
  return request('', 'HEAD', {}, undefined, config);
}
function location(key: string) {
  if (
    !/^[a-z0-9_-]+(?:\/[a-z0-9_.-]+)*$/.test(key) ||
    key.split('/').some((p) => p === '.' || p === '..')
  )
    throw Error('Invalid storage key');
  return path.join(mediaRoot(), 'objects', key);
}
export async function digestOf(stream: Readable) {
  const hash = createHash('sha256');
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest('hex');
}
export async function readBytes(key: string, backend: Backend) {
  const file = location(key);
  if (backend === 'local') return (await open(file, 'r')).createReadStream();
  const result = await request(key, 'GET');
  return Readable.from(result.body!);
}
export async function writeBytes(key: string, backend: Backend, source: string, digest: string) {
  const dest = location(key);
  if (backend === 's3') {
    await request(
      key,
      'PUT',
      { 'x-amz-content-sha256': digest, 'content-length': String((await stat(source)).size) },
      createReadStream(source),
    );
    return;
  }
  await mkdir(path.dirname(dest), { recursive: true });
  const temp = dest + '.' + crypto.randomUUID();
  try {
    await pipeline(createReadStream(source), createWriteStream(temp, { mode: 0o600 }));
    await rename(temp, dest);
  } finally {
    await rm(temp, { force: true });
  }
}
export async function removeBytes(key: string, backend: Backend) {
  const file = location(key);
  if (backend === 's3') await request(key, 'DELETE');
  else await rm(file, { force: true });
}
