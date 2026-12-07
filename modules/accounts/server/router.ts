import { createRoute, z } from '@hono/zod-openapi';
import { body, errors, json, router } from '../../../platform/http/router';
import { readProfile, requestReset, writeProfile } from './account';
import { authAction, limitPublic } from './auth';
import { email, locale, name, ok, password, profile, registerInput, theme } from './model';
import { register } from './registration';
import { pageUrl } from '../emails';
const success = { ...errors, 200: json(ok, 'Completed') };
const empty = body(z.object({}).strict());
export const routes = router()
  .openapi(
    createRoute({
      method: 'post',
      path: '/register',
      request: { body: body(registerInput) },
      responses: {
        ...errors,
        201: json(z.object({ next: z.enum(['sign_in', 'confirm_email']) }), 'Account created'),
      },
    }),
    async (c) => {
      await limitPublic(c.req.raw.headers, 'register');
      return c.json(await register(c.req.valid('json')), 201);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/sign-in',
      request: {
        body: body(z.object({ email, password: z.string().min(1).max(128), locale }).strict()),
      },
      responses: { ...errors, 200: json(z.object({ ok:z.literal(true), twoStep:z.literal(true).optional() }), 'Signed in or second step required') },
    }),
    async (c) => {
      const i = c.req.valid('json');
      const signIn = await authAction(c, 'sign-in/email', { email: i.email, password: i.password }, i.locale);
      return c.json(signIn.twoFactorRedirect ? { ok:true, twoStep:true } as const : { ok:true } as const, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/google',
      request: { body: body(z.object({ locale }).strict()) },
      responses: { ...errors, 200: json(z.object({ url: z.url() }), 'Google authorization URL') },
    }),
    async (c) => {
      const i = c.req.valid('json');
      const res = await authAction(
        c,
        'sign-in/social',
        {
          provider: 'google',
          disableRedirect: true,
          callbackURL: pageUrl(i.locale, '/profile').href,
        },
        i.locale,
      );
      return c.json({ url: String(res.url) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/sign-out',
      request: { body: empty },
      responses: success,
    }),
    async (c) => {
      await authAction(c, 'sign-out', {});
      return c.json({ ok: true } as const, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/profile',
      responses: { ...errors, 200: json(profile, 'Current profile') },
    }),
    async (c) => c.json(await readProfile(c.req.raw.headers), 200),
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/profile',
      request: { body: body(z.object({ name, locale, theme }).strict()) },
      responses: success,
    }),
    async (c) => c.json(await writeProfile(c.req.raw.headers, c.req.valid('json')), 200),
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/profile/password',
      request: {
        body: body(
          z
            .object({ currentPassword: z.string().min(1).max(128), newPassword: password, locale })
            .strict(),
        ),
      },
      responses: success,
    }),
    async (c) => {
      const i = c.req.valid('json');
      await authAction(
        c,
        'change-password',
        {
          currentPassword: i.currentPassword,
          newPassword: i.newPassword,
          revokeOtherSessions: true,
        },
        i.locale,
      );
      return c.json({ ok: true } as const, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/profile/revoke-other-sessions',
      request: { body: empty },
      responses: success,
    }),
    async (c) => {
      await authAction(c, 'revoke-other-sessions', {});
      return c.json({ ok: true } as const, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/request-reset',
      request: { body: body(z.object({ email, locale }).strict()) },
      responses: success,
    }),
    async (c) => {
      const i = c.req.valid('json');
      await limitPublic(c.req.raw.headers, 'request-reset');
      return c.json(await requestReset(i.email, i.locale), 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/reset',
      request: {
        body: body(
          z.object({ token: z.string().min(1).max(256), newPassword: password, locale }).strict(),
        ),
      },
      responses: success,
    }),
    async (c) => {
      const i = c.req.valid('json');
      await authAction(
        c,
        'reset-password',
        { token: i.token, newPassword: i.newPassword },
        i.locale,
      );
      return c.json({ ok: true } as const, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/resend-confirmation',
      request: { body: body(z.object({ email, locale }).strict()) },
      responses: success,
    }),
    async (c) => {
      const i = c.req.valid('json');
      await authAction(
        c,
        'send-verification-email',
        { email: i.email, callbackURL: pageUrl(i.locale, '/sign-in').href },
        i.locale,
      );
      return c.json({ ok: true } as const, 200);
    },
  );
