import { createHmac, createPrivateKey, sign } from 'node:crypto';
import { z } from 'zod';
import { ApiProblem } from '../../../platform/http/router';
import { getSetting } from '../../../platform/settings';
import type { Credentials, Provider } from '../settings';
export const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export async function connection(name: Provider) {
  const c = await getSetting(`video.${name}`);
  if (c?.provider !== name) throw new ApiProblem(409, 'provider_unconfigured');
  return c;
}
function api(c: Credentials) {
  switch (c.provider) {
    case 'bunny':
      return {
        base: 'https://video.bunnycdn.com/library/' + c.library + '/videos',
        headers: { AccessKey: c.apiKey } as HeadersInit,
      };
    case 'mux':
      return {
        base: 'https://api.mux.com/video/v1/assets',
        headers: {
          Authorization: 'Basic ' + Buffer.from(c.tokenId + ':' + c.apiKey).toString('base64'),
        } as HeadersInit,
      };
    case 'cloudflare':
      return {
        base: 'https://api.cloudflare.com/client/v4/accounts/' + c.account + '/stream',
        headers: { Authorization: 'Bearer ' + c.apiKey } as HeadersInit,
      };
  }
}
async function query(c: Credentials, path: string, body?: object) {
  const { base, headers } = api(c);
  const res = await fetch(base + path, {
    headers: { ...headers, 'content-type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new ApiProblem(422, 'provider_refused');
  return res.json();
}
function key(c: Extract<Credentials, { provider: 'mux' }>) {
  return createPrivateKey(
    c.signingKey.includes('-----BEGIN') ? c.signingKey : Buffer.from(c.signingKey, 'base64'),
  );
}
export async function verifyProvider(c: Credentials) {
  if (c.provider === 'mux') key(c);
  await query(
    c,
    c.provider === 'bunny' ? '?itemsPerPage=1' : c.provider === 'mux' ? '?limit=1' : '?per_page=1',
  );
}
export async function hostedAddress(c: Credentials, id: string, exp: number, poster = false) {
  identifier.parse(id);
  switch (c.provider) {
    case 'mux': {
      const part = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
      const message =
        part({ alg: 'RS256', typ: 'JWT', kid: c.keyId }) +
        '.' +
        part({ sub: id, aud: poster ? 't' : 'v', exp });
      return (
        (poster
          ? 'https://image.mux.com/' + id + '/thumbnail.jpg'
          : 'https://stream.mux.com/' + id + '.m3u8') +
        '?token=' +
        message +
        '.' +
        sign('RSA-SHA256', Buffer.from(message), key(c)).toString('base64url')
      );
    }
    case 'bunny': {
      const path = '/' + id + '/';
      const digest = createHmac('sha256', c.signingKey)
        .update(path + exp + 'token_path=' + path)
        .digest('base64url');
      return (
        'https://' +
        c.hostname +
        '/bcdn_token=HS256-' +
        digest +
        '&expires=' +
        exp +
        '&token_path=' +
        encodeURIComponent(path) +
        path +
        (poster ? 'thumbnail.jpg' : 'playlist.m3u8')
      );
    }
    case 'cloudflare': {
      const data = await query(c, '/' + id + '/token', { exp, downloadable: false });
      const token = z
        .string()
        .regex(/^[a-zA-Z0-9._-]+$/)
        .parse(data.result?.token);
      return (
        'https://' +
        c.hostname +
        '/' +
        token +
        (poster ? '/thumbnails/thumbnail.jpg' : '/manifest/video.m3u8')
      );
    }
  }
}
// Require an already private asset. Import never disables an owner's public playback IDs.
export async function importIdentifier(c: Credentials, id: string) {
  identifier.parse(id);
  const data = await query(c, '/' + id);
  let playback = id;
  if (c.provider === 'mux') {
    const ids = z
      .array(z.object({ id: identifier, policy: z.string() }))
      .parse(data.data?.playback_ids);
    if (!ids.length || ids.some((x) => x.policy !== 'signed') || data.data.status !== 'ready')
      throw new ApiProblem(422, 'private_video_required');
    playback = ids[0].id;
  } else if (c.provider === 'cloudflare') {
    if (data.result?.requireSignedURLs !== true || data.result?.readyToStream !== true)
      throw new ApiProblem(422, 'private_video_required');
  } else {
    if (data.guid !== id || data.status !== 4) throw new ApiProblem(422, 'private_video_required');
    const paths = [
      'https://' + c.hostname + '/' + id + '/playlist.m3u8',
      'https://player.mediadelivery.net/embed/' + c.library + '/' + id,
    ];
    for (const path of paths) {
      const unsigned = await fetch(path, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      await unsigned.body?.cancel();
      if (![401, 403].includes(unsigned.status))
        throw new ApiProblem(422, 'private_video_required');
    }
  }
  const signed = await fetch(
    await hostedAddress(c, playback, Math.floor(Date.now() / 1000) + 240),
    { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000) },
  );
  try {
    if (!signed.ok || !(await signed.text()).trimStart().startsWith('#EXTM3U'))
      throw new ApiProblem(422, 'provider_refused');
  } finally {
    await signed.body?.cancel().catch(() => undefined);
  }
  return playback;
}
