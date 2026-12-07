import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { administrative, audit } from '../../accounts';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { tokens } from '../db/schema';
import type { tokenInput, Permission } from '../model';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const fields = {
  id: tokens.id,
  name: tokens.name,
  permissions: tokens.permissions,
  expiresAt: tokens.expiresAt,
  lastUsedAt: tokens.lastUsedAt,
  revokedAt: tokens.revokedAt,
};

export function listTokens(headers: Headers) {
  return administrative(headers, false, (tx, actor) =>
    tx
      .select(fields)
      .from(tokens)
      .where(eq(tokens.ownerId, actor.id))
      .orderBy(tokens.name, tokens.id),
  );
}
export function issueToken(headers: Headers, input: z.infer<typeof tokenInput>) {
  return administrative(headers, input.permissions.includes('settings'), async (tx, actor) => {
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) throw new ApiProblem(400, 'invalid_input');
    const secret = 'tc_' + randomBytes(32).toString('base64url');
    const [row] = await tx
      .insert(tokens)
      .values({
        ownerId: actor.id,
        name: input.name,
        digest: digest(secret),
        permissions: [...new Set(input.permissions)],
        expiresAt,
      })
      .returning(fields);
    await audit(tx, actor.id, 'token.created', row.id + ' ' + row.name);
    return { id: row.id, secret };
  });
}
export function revokeToken(headers: Headers, id: string) {
  return administrative(headers, false, async (tx, actor) => {
    const [row] = await tx
      .update(tokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(tokens.id, id), eq(tokens.ownerId, actor.id), isNull(tokens.revokedAt)))
      .returning(fields);
    if (!row) throw new ApiProblem(404, 'not_found');
    await audit(tx, actor.id, 'token.revoked', row.id + ' ' + row.name);
    return { ok: true };
  });
}
export async function authenticate(authorization: string) {
  const value = /^Bearer (tc_[a-zA-Z0-9_-]{43})$/i.exec(authorization)?.[1];
  if (!value) throw new ApiProblem(401, 'unauthenticated');
  const [actor] = await db()
    .update(tokens)
    .set({ lastUsedAt: sql`now()` })
    .from(user)
    .where(
      and(
        eq(tokens.digest, digest(value)),
        eq(tokens.ownerId, user.id),
        eq(user.banned, false),
        or(eq(user.role, 'owner'), eq(user.role, 'admin')),
        isNull(tokens.revokedAt),
        or(isNull(tokens.expiresAt), gt(tokens.expiresAt, sql`now()`)),
      ),
    )
    .returning({
      tokenId: tokens.id,
      name: tokens.name,
      ownerId: tokens.ownerId,
      permissions: tokens.permissions,
      role: user.role,
    });
  if (!actor) throw new ApiProblem(401, 'unauthenticated');
  return actor;
}
export type Agent = Awaited<ReturnType<typeof authenticate>>;
export function allowed(actor: Agent, scope: Permission) {
  return actor.permissions.includes(scope) && (scope !== 'settings' || actor.role === 'owner');
}
