import { beforeAll, afterAll, expect, it, vi } from 'vitest';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { apiApp } from '../../../platform/http/app';
import { db } from '../../../platform/db';
import { auditLog, rateLimit, settings, user } from '../../../platform/db/schema';
import { getBoss } from '../../../platform/jobs';
import { operations } from '../server/operations';

async function listen(handler: (req: IncomingMessage, res: ServerResponse) => void) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    origin: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}
async function bytes(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}
let http: Awaited<ReturnType<typeof listen>>,
  cookie = '',
  ownerId = '',
  secret = '',
  readToken = '',
  tokenId = '';
const all = ['read', 'content', 'people', 'selling', 'settings'];
async function send(
  path: string,
  method = 'GET',
  input?: unknown,
  token?: string,
  browser = false,
) {
  return fetch(http.origin + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(browser ? { cookie } : {}),
    },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }),
  });
}
async function json(res: Promise<Response>, status = 200) {
  const response = await res,
    value = await response.json();
  expect(response.status, value.error?.code).toBe(status);
  return value;
}
async function issue(permissions: string[], name = 'School assistant') {
  return json(
    send('/api/admin/access-tokens', 'POST', { name, permissions }, undefined, true),
    201,
  );
}
let rpcId = 0;
async function rpc(method: string, params: object = {}, token = secret) {
  return (
    await json(send('/api/mcp', 'POST', { jsonrpc: '2.0', id: ++rpcId, method, params }, token))
  ).result;
}
async function tool(name: string, args: object, token = secret) {
  const r = await rpc('tools/call', { name, arguments: args }, token);
  expect(r.isError, r.content[0].text).not.toBe(true);
  return JSON.parse(r.content[0].text);
}
beforeAll(async () => {
  process.env.SETUP_CODE = randomUUID();
  http = await listen(async (req, res) => {
    const body = await bytes(req);
    const h = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') h.set(k, v);
    h.set('x-courses-peer', '127.0.0.1');
    const r = await apiApp.request('http://localhost' + req.url, {
      method: req.method,
      headers: h,
      ...(body.length ? { body: body.toString() } : {}),
    });
    res.writeHead(r.status, {
      ...Object.fromEntries(r.headers),
      'set-cookie': r.headers.getSetCookie(),
    });
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  const owner = { name: 'School owner', email: 'owner@agent.test', password: randomUUID() };
  ownerId = (
    await json(send('/api/setup/claim', 'POST', { ...owner, code: process.env.SETUP_CODE }), 201)
  ).id;
  const login = await send('/api/accounts/sign-in', 'POST', {
    email: owner.email,
    password: owner.password,
    locale: 'en',
  });
  expect(login.status).toBe(200);
  cookie = login.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
  await json(send('/api/setup/complete', 'POST', {}, undefined, true));
  const full = await issue(all);
  secret = full.secret;
  tokenId = full.id;
  readToken = (await issue(['read'], 'Reporter')).secret;
});
afterAll(async () => {
  await http?.close();
});
it('rejects bearer credentials on every browser/public route, including with a valid cookie, and enforces every declared scope', async () => {
  const browser = await json(send('/api/openapi.json')),
    api = await json(send('/api/v1/openapi.json'));
  for (const [path, methods] of Object.entries(
    browser.paths as Record<string, Record<string, Record<string, unknown>>>,
  )) {
    for (const [method, op] of Object.entries(methods)) {
      expect(op['x-token-permission']).toBe('unavailable');
      const res = await send(
        path.replace(/\{[^}]+\}/g, randomUUID()),
        method.toUpperCase(),
        undefined,
        secret,
        true,
      );
      expect(res.status, method + ' ' + path).toBe(403);
    }
  }
  for (const path of [
    '/api/auth/get-session',
    '/api/missing',
    '/api/v1/openapi.json',
    '/api/openapi.json',
  ])
    expect((await send(path, 'GET', undefined, secret, true)).status).toBe(403);
  for (const { method, path } of apiApp.routes) {
    if (method === 'ALL' || path.includes('*') || path.includes('/v1/') || path === '/api/mcp')
      continue;
    const actual = path.replace(/:[^/]+/g, randomUUID());
    expect(
      (await send(actual, method, undefined, secret, true)).status,
      method + ' ' + actual,
    ).toBe(403);
  }
  const scopeTokens = new Map<string, string>();
  for (const scope of all) scopeTokens.set(scope, (await issue([scope], scope)).secret);
  expect(Object.keys(api.paths).sort()).toEqual(operations.map((o) => '/api/v1/' + o.name).sort());
  for (const op of operations) {
    const path = '/api/v1/' + op.name;
    expect(api.paths[path].post['x-token-permission']).toBe(op.permission);
    expect((await send(path, 'POST', {}, undefined, true)).status).toBe(401);
    for (const [scope, token] of scopeTokens)
      if (scope !== op.permission) {
        expect((await send(path, 'POST', {}, token)).status, path + ' ' + scope).toBe(403);
      }
  }
  await json(send('/api/v1/list_courses', 'POST', {}, secret));
  const digest = createHash('sha256').update(secret).digest('hex');
  const { rows } = await (
    await import('../../../platform/db')
  )
    .getPool()
    .query('select digest,last_used_at from access_tokens where id=$1', [tokenId]);
  expect(rows[0].digest).toBe(digest);
  expect(rows[0].last_used_at).toBeTruthy();
  const listed = await json(send('/api/admin/access-tokens', 'GET', undefined, undefined, true));
  expect(JSON.stringify(listed)).not.toContain(secret);
  expect(listed[0]).not.toHaveProperty('digest');
});
it('checks expiry, revocation, owner role and per-token limits independently of browser sessions', async () => {
  const auth = '/api/v1/list_courses';
  const expired = await issue(['read'], 'Short lived');
  const pool = (await import('../../../platform/db')).getPool();
  await pool.query("update access_tokens set expires_at=now()-interval '1 minute' where id=$1", [
    expired.id,
  ]);
  expect((await send(auth, 'POST', {}, expired.secret)).status).toBe(401);
  const revoked = await issue(['read'], 'Revoked');
  await json(send('/api/admin/access-tokens/' + revoked.id, 'DELETE', undefined, undefined, true));
  expect((await send(auth, 'POST', {}, revoked.secret)).status).toBe(401);
  await db().update(user).set({ role: 'admin' }).where(eq(user.id, ownerId));
  expect((await send('/api/v1/rename_school', 'POST', { name: 'Changed' }, secret)).status).toBe(
    403,
  );
  await db().update(user).set({ role: 'learner' }).where(eq(user.id, ownerId));
  expect((await send(auth, 'POST', {}, secret)).status).toBe(401);
  await db().update(user).set({ role: 'owner' }).where(eq(user.id, ownerId));
  const limited = await issue(['read'], 'Busy client');
  await json(send(auth, 'POST', {}, limited.secret));
  await db()
    .update(rateLimit)
    .set({ count: 120, lastRequest: Date.now() })
    .where(eq(rateLimit.id, 'agent-token:' + limited.id));
  expect((await send(auth, 'POST', {}, limited.secret)).status).toBe(429);
  expect((await send('/api/admin/access-tokens', 'GET', undefined, undefined, true)).status).toBe(
    200,
  );
  expect((await send(auth, 'POST', {}, readToken)).status).toBe(200);
});
it('runs a school through streamable HTTP, audits a refused destructive call, and delivers a signed event with retry and replay', async () => {
  const init = await rpc('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'integration-client', version: '1' },
  });
  expect(init.capabilities.tools).toBeDefined();
  expect(
    (
      await send(
        '/api/mcp',
        'POST',
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        secret,
      )
    ).status,
  ).toBe(202);
  const tools = await rpc('tools/list', {}, readToken);
  expect(tools.tools.map((o: { name: string }) => o.name)).not.toContain('publish_course');
  const course = await tool('create_course', { slug: 'school-agent', title: 'Studio basics' });
  const section = await tool('save_section', {
    courseId: course.id,
    revision: course.revision,
    title: 'Getting started',
  });
  const lesson = await tool('save_lesson', {
    courseId: course.id,
    revision: section.revision,
    sectionId: section.sectionId,
    title: 'Brushes',
    blocks: [],
  });
  const edit = await tool('edit_course', {
    courseId: course.id,
    revision: lesson.revision,
    title: 'Studio practice',
    description: 'Tools and materials.',
  });
  const published = await tool('publish_course', {
    courseId: course.id,
    revision: edit.revision,
    publishLessons: true,
  });
  expect((await tool('read_course', { courseId: course.id })).status).toBe('published');
  expect(await tool('read_analytics', {})).toHaveProperty('orders');
  const refused = await rpc('tools/call', {
    name: 'delete_course',
    arguments: { courseId: course.id, revision: published.revision },
  });
  expect(refused).toMatchObject({ isError: true, content: [{ text: 'confirmation_required' }] });
  expect(
    (await db().select().from(auditLog).where(eq(auditLog.action, 'mcp.error'))).some((r) =>
      r.subject.includes('School assistant / delete_course confirmation_required'),
    ),
  ).toBe(true);
  let signingSecret = '';
  const received: { id: string; valid: boolean; body: string }[] = [];
  const receiver = await listen(async (req, res) => {
    const body = (await bytes(req)).toString(),
      sig = createHmac('sha256', signingSecret)
        .update(req.headers['x-courses-timestamp'] + '.' + body)
        .digest('hex');
    received.push({
      id: String(req.headers['x-courses-delivery']),
      valid: req.headers['x-courses-signature'] === 'v1=' + sig,
      body,
    });
    res.writeHead(received.length === 1 ? 503 : 200);
    res.end(received.length === 1 ? 'try again' : 'accepted');
  });
  process.env.COURSES_WEBHOOK_HTTP_ORIGIN = receiver.origin;
  try {
    const boss = await getBoss();
    await boss.createQueue('webhooks.deliver', {
      retryLimit: 4,
      retryDelay: 1,
      retryBackoff: true,
    });
    const endpoint = await json(
      send(
        '/api/admin/webhooks',
        'POST',
        { events: ['enrolment.granted'], url: receiver.origin },
        undefined,
        true,
      ),
      201,
    );
    signingSecret = endpoint.secret;
    const { createCredentialUser } = await import('../../accounts');
    await db().transaction((tx) =>
      createCredentialUser(
        tx,
        { email: 'new@agent.test', name: 'Learner', password: randomUUID() },
        'learner',
        true,
        'en',
      ),
    );
    await boss.createQueue('courses.notification-email');
    expect(
      await tool('grant_enrolment', { email: 'new@agent.test', courseId: course.id }),
    ).toMatchObject({ changed: true });
    const { moduleJobs } = await import('../../../platform/jobs/jobs.gen');
    const handler = moduleJobs.find((j) => j.name === 'webhooks.deliver')!;
    const processNext = async (success: boolean) => {
      const [job] = await boss.fetch<{ id: string }>('webhooks.deliver');
      expect(job).toBeDefined();
      if (success) {
        await handler.run(job.data);
        await boss.complete('webhooks.deliver', job.id);
      } else {
        await expect(handler.run(job.data)).rejects.toThrow();
        await boss.fail('webhooks.deliver', job.id, {});
      }
      return job.id;
    };
    const jobId = await processNext(false);
    // Advance the scheduled retry in this disposable queue, without waiting on wall time.
    const pool = (await import('../../../platform/db')).getPool();
    const retry = await pool.query(
      "update pgboss.job set start_after=now() where id=$1 and state='retry' and start_after>created_on returning retry_backoff",
      [jobId],
    );
    expect(retry.rows).toEqual([{ retry_backoff: true }]);
    await processNext(true);
    const log = await json(send('/api/admin/webhooks', 'GET', undefined, undefined, true));
    expect(log.deliveries[0].attempts.map((a: { httpStatus: number }) => a.httpStatus)).toEqual([
      200, 503,
    ]);
    await json(
      send(
        '/api/admin/webhooks/deliveries/' + received[0].id + '/resend',
        'POST',
        undefined,
        undefined,
        true,
      ),
      201,
    );
    await processNext(true);
    expect(received).toHaveLength(3);
    expect(JSON.parse(received[0].body)).toMatchObject({
      type: 'enrolment.granted',
      data: { courseId: course.id },
    });
    expect(received.every((d) => d.valid && d.body === received[0].body)).toBe(true);
    expect(received[2].id).not.toBe(received[0].id);
    await json(
      send('/api/admin/webhooks/' + endpoint.id, 'PATCH', { enabled: false }, undefined, true),
    );
    expect(
      (
        await send(
          '/api/admin/webhooks/deliveries/' + received[0].id + '/resend',
          'POST',
          {},
          undefined,
          true,
        )
      ).status,
    ).toBe(409);
  } finally {
    delete process.env.COURSES_WEBHOOK_HTTP_ORIGIN;
    await receiver.close();
  }
});
it('uses a local provider and requires a separate review before changing a draft', async () => {
  const c = await tool('create_course', { slug: 'writing-lab', title: 'Writing lab' });
  const root = '/api/admin/ai-writing';
  expect(
    (await send(root + '/generate', 'POST', { courseId: c.id, task: 'outline' }, undefined, true))
      .status,
  ).toBe(409);
  let calls = 0;
  const fixture = await listen(async (req, res) => {
    const request = JSON.parse((await bytes(req)).toString());
    expect(req.url).toBe('/v1/chat/completions');
    expect(request.model).toBe('local-draft');
    calls++;
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Sketches',
                entries: [{ heading: 'Tools', body: 'Pencils' }],
              }),
            },
          },
        ],
        usage: { total_tokens: 12 },
      }),
    );
  });
  try {
    const config = {
      provider: 'compatible',
      address: fixture.origin + '/v1',
      model: 'local-draft',
      key: randomUUID(),
    };
    await json(send(root + '/provider', 'PUT', config, undefined, true));
    const [stored] = await db()
      .select()
      .from(settings)
      .where(eq(settings.key, 'ai-writing.provider'));
    expect(JSON.stringify(stored.value)).not.toContain(config.key);
    await json(send(root + '/verify', 'POST', undefined, undefined, true));
    const draft = await json(
      send(
        root + '/generate',
        'POST',
        { courseId: c.id, task: 'outline', notes: 'A drawing course' },
        undefined,
        true,
      ),
    );
    expect((await tool('read_course', { courseId: c.id })).sections).toEqual([]);
    draft.draft.entries[0].heading = 'Materials';
    await json(
      send(root + '/apply', 'POST', { courseId: c.id, task: 'outline', ...draft }, undefined, true),
    );
    let tree = await tool('read_course', { courseId: c.id });
    const lessonId = tree.sections[0].lessons[0].id;
    expect(tree.sections[0].titles.en).toBe('Materials');
    for (const task of ['lesson', 'quiz', 'translate']) {
      const input = { courseId: c.id, task, ...(task === 'translate' ? {} : { lessonId }) };
      const suggestion = await json(send(root + '/generate', 'POST', input, undefined, true));
      await json(send(root + '/apply', 'POST', { ...input, ...suggestion }, undefined, true));
    }
    tree = await tool('read_course', { courseId: c.id });
    expect(tree.status).toBe('draft');
    expect(tree.translations.he.title).toBe('Sketches');
    expect(tree.quizzes.length).toBe(1);
    for (const targetLocale of ['he', 'en']) {
      const input = { courseId: c.id, task: 'translate', lessonId, targetLocale };
      const suggestion = await json(send(root + '/generate', 'POST', input, undefined, true));
      suggestion.draft.entries[0].body = targetLocale === 'he' ? 'צללים' : 'Shadows';
      await json(send(root + '/apply', 'POST', { ...input, ...suggestion }, undefined, true));
    }
    tree = await tool('read_course', { courseId: c.id });
    expect(tree.sections[0].lessons[0].translations.he.blocks).toEqual([
      { type: 'paragraph', text: 'צללים' },
    ]);
    expect(tree.sections[0].lessons[0].translations.en.blocks).toEqual([
      { type: 'paragraph', text: 'Shadows' },
    ]);
    expect(calls).toBe(7);
    const usage = await json(send(root + '/provider', 'GET', undefined, undefined, true));
    expect(usage.requests).toBe(7);
    expect(usage.tokens).toBe(84);
    expect(usage).not.toHaveProperty('key');
  } finally {
    await fixture.close();
  }
});

it.each(['openai', 'anthropic'] as const)(
  'verifies the %s wire format against a local HTTP provider',
  async (provider) => {
    const key = randomUUID();
    const observed: {
      url: string | undefined;
      headers: IncomingMessage['headers'];
      body: { model: string; max_tokens?: number };
    }[] = [];
    const fixture = await listen(async (req, res) => {
      observed.push({
        url: req.url,
        headers: req.headers,
        body: JSON.parse((await bytes(req)).toString()),
      });
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify(
          provider === 'anthropic'
            ? {
                content: [{ type: 'text', text: 'OK' }],
                usage: { input_tokens: 2, output_tokens: 1 },
              }
            : { choices: [{ message: { content: 'OK' } }], usage: { total_tokens: 3 } },
        ),
      );
    });
    const network = globalThis.fetch;
    const origin =
      provider === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com';
    const intercept = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.origin === origin) return network(fixture.origin + url.pathname, init);
      if (url.origin !== http.origin) throw Error('Unexpected network destination');
      return network(input, init);
    });
    try {
      await json(
        send(
          '/api/admin/ai-writing/provider',
          'PUT',
          { provider, model: 'local-fixture', key },
          undefined,
          true,
        ),
      );
      await json(send('/api/admin/ai-writing/verify', 'POST', undefined, undefined, true));
      expect(observed).toHaveLength(1);
      const call = observed[0];
      expect(call.url).toBe(provider === 'anthropic' ? '/v1/messages' : '/v1/chat/completions');
      expect(call.body.model).toBe('local-fixture');
      if (provider === 'anthropic') {
        expect(call.headers['x-api-key'] === key).toBe(true);
        expect(call.headers['anthropic-version']).toBe('2023-06-01');
        expect(call.body.max_tokens).toBeGreaterThan(0);
      } else expect(call.headers.authorization === 'Bearer ' + key).toBe(true);
    } finally {
      intercept.mockRestore();
      await fixture.close();
    }
  },
);

// A 1×1 PNG; the upload check reads the signature, so padding after it keeps the type.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const picture = (data = png, mimeType = 'image/png') => ({
  name: 'cover.png',
  mimeType,
  data: data.toString('base64'),
});
async function call(name: string, input: object, token: string, status = 200) {
  return json(send('/api/v1/' + name, 'POST', input, token), status);
}
it('refuses a cover or a price without the permission, for an unknown course and for invalid input', async () => {
  const content = (await issue(['content', 'read'], 'Cover editor')).secret,
    selling = (await issue(['selling'], 'Price setter')).secret;
  const course = await call(
    'create_course',
    { slug: 'cover-rules', title: 'Cover rules' },
    content,
  );
  const at = { courseId: course.id, revision: course.revision };
  expect(
    (await call('set_course_cover', { ...at, image: picture() }, selling, 403)).error.code,
  ).toBe('forbidden');
  expect(
    (await call('set_course_price', { courseId: course.id, amount: '10' }, content, 403)).error
      .code,
  ).toBe('forbidden');
  const unknown = randomUUID();
  expect(
    (
      await call(
        'set_course_cover',
        { courseId: unknown, revision: 1, image: picture() },
        content,
        404,
      )
    ).error.code,
  ).toBe('not_found');
  expect(
    (await call('set_course_price', { courseId: unknown, amount: '10' }, selling, 404)).error.code,
  ).toBe('course_not_found');
  for (const [input, status, code] of [
    [{ ...at, image: picture(png, 'application/pdf') }, 400, 'invalid_input'],
    [{ ...at, image: { ...picture(), data: 'not base64!' } }, 400, 'invalid_input'],
    [
      { ...at, image: picture(Buffer.from('%PDF-1.7 not a picture'), 'image/png') },
      400,
      'invalid_file',
    ],
    [{ ...at, image: picture(png, 'image/jpeg') }, 400, 'invalid_file'],
    [
      {
        ...at,
        image: picture(Buffer.concat([png, Buffer.alloc(4 * 1024 * 1024 + 1 - png.length)])),
      },
      413,
      'file_too_large',
    ],
    [{ ...at, revision: at.revision + 1, image: picture() }, 409, 'stale_revision'],
    [{ courseId: course.id, image: picture() }, 400, 'invalid_input'],
  ] as const)
    expect((await call('set_course_cover', input, content, status)).error.code).toBe(code);
  for (const [input, code] of [
    [{ amount: '1.234', currency: 'USD' }, 'invalid_amount'],
    [{ amount: '12.5', currency: 'JPY' }, 'invalid_amount'],
    [{ amount: '-3' }, 'invalid_input'],
    [{ amount: 10 }, 'invalid_input'],
    [{ amount: '10', currency: 'XYZ' }, 'invalid_input'],
    [{ amount: '10', currency: 'usd' }, 'invalid_input'],
  ] as const)
    expect(
      (await call('set_course_price', { courseId: course.id, ...input }, selling, 400)).error.code,
    ).toBe(code);
  const tree = await call('read_course', { courseId: course.id }, content);
  expect(tree).toMatchObject({
    coverId: null,
    revision: course.revision,
    price: { amountMinor: 0 },
  });
});
it('builds, prices and publishes a course with a cover using only access tokens', async () => {
  const content = (await issue(['content', 'read'], 'Course builder')).secret,
    selling = (await issue(['selling'], 'Course seller')).secret;
  const tools = await rpc('tools/list', {}, content);
  expect(tools.tools.map((t: { name: string }) => t.name)).toContain('set_course_cover');
  expect(tools.tools.map((t: { name: string }) => t.name)).not.toContain('set_course_price');
  const course = await call(
    'create_course',
    { slug: 'priced-cover', title: 'Watercolour', description: 'Washes and glazes.' },
    content,
  );
  const section = await call(
    'save_section',
    { courseId: course.id, revision: course.revision, title: 'Washes' },
    content,
  );
  const lesson = await call(
    'save_lesson',
    {
      courseId: course.id,
      revision: section.revision,
      sectionId: section.sectionId,
      title: 'Flat wash',
      blocks: [{ type: 'paragraph', text: 'Load the brush.' }],
    },
    content,
  );
  // Larger than the 1 MiB limit on other API requests, as real cover pictures are.
  const large = Buffer.concat([png, Buffer.alloc(1536 * 1024)]);
  const first = await call(
    'set_course_cover',
    { courseId: course.id, revision: lesson.revision, image: picture(large) },
    content,
  );
  const removed = await call(
    'set_course_cover',
    { courseId: course.id, revision: first.revision, image: null },
    content,
  );
  expect(removed.coverId).toBeNull();
  const cover = await tool(
    'set_course_cover',
    { courseId: course.id, revision: removed.revision, image: picture() },
    content,
  );
  expect(cover.coverId).toMatch(/^[0-9a-f-]{36}$/);
  expect(
    await call('set_course_price', { courseId: course.id, amount: '0', currency: 'ILS' }, selling),
  ).toEqual({ courseId: course.id, amountMinor: 0, currency: 'ILS' });
  expect(await tool('set_course_price', { courseId: course.id, amount: '49.90' }, selling)).toEqual(
    { courseId: course.id, amountMinor: 4990, currency: 'ILS' },
  );
  const published = await call(
    'publish_course',
    { courseId: course.id, revision: cover.revision, publishLessons: true },
    content,
  );
  // Once published, the cover can still change, at the current revision.
  const recovered = await call(
    'set_course_cover',
    { courseId: course.id, revision: published.revision, image: picture() },
    content,
  );
  const tree = await call('read_course', { courseId: course.id }, content);
  expect(tree).toMatchObject({
    status: 'published',
    coverId: recovered.coverId,
    revision: recovered.revision,
    price: { amountMinor: 4990, currency: 'ILS' },
  });
  // A visitor sees the course, its cover and its price.
  const catalogue = await json(send('/api/courses/catalogue?locale=en'));
  expect(catalogue.find((c: { id: string }) => c.id === course.id)).toMatchObject({
    coverId: recovered.coverId,
    title: 'Watercolour',
  });
  const image = await send('/api/courses/media/' + recovered.coverId);
  expect(image.status).toBe(200);
  expect(image.headers.get('content-type')).toBe('image/png');
  expect(Buffer.from(await image.arrayBuffer()).equals(png)).toBe(true);
  expect(await json(send('/api/billing/courses/' + course.id + '/offer'))).toMatchObject({
    amountMinor: 4990,
    currency: 'ILS',
  });
  const audit = await db().select().from(auditLog);
  for (const [action, subject] of [
    ['api.success', 'Course builder / set_course_cover'],
    ['mcp.success', 'Course builder / set_course_cover'],
    ['api.success', 'Course seller / set_course_price'],
    ['mcp.success', 'Course seller / set_course_price'],
  ])
    expect(
      audit.some((r) => r.action === action && r.subject.endsWith(subject)),
      action + ' ' + subject,
    ).toBe(true);
});
