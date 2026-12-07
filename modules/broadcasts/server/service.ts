import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { fromDrizzle } from 'pg-boss';
import { db } from '../../../platform/db';
import { courses, user } from '../../../platform/db/schema';
import { ApiProblem } from '../../../platform/http/router';
import { getBoss } from '../../../platform/jobs';
import { getSetting } from '../../../platform/settings';
import { unseal } from '../../../platform/settings/crypto';
import { sendRenderedEmail } from '../../../platform/email';
import { administrative, accountPreferences, audit } from '../../accounts';
import { activeEnrolments } from '../../courses';
import { campaigns, deliveries, optOuts, mailGroups, mailMembers } from '../db/schema';
import { broadcastMessage } from '../emails/message';
import { listGroups, groupRoster } from './groups.gen';
import type { Broadcast } from './model';

export const batchSize = 25;
export function queueBroadcast(headers: Headers, input: Broadcast, test: boolean) {
  return administrative(headers, false, async (tx, actor) => {
    if (!(await getSetting('settings.languages', tx)).some((l) => l === input.locale))
      throw new ApiProblem(400, 'invalid_input');
    if (!(await getSetting('email.smtp', tx))) throw new ApiProblem(503, 'email_not_configured');
    if (test) {
      const result = await sendRenderedEmail(broadcastMessage(input, actor)).catch(() => {
        throw new ApiProblem(502, 'smtp_failed');
      });
      if (result.status !== 'sent') throw new ApiProblem(503, 'email_not_configured');
      return;
    }
    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const inserted = await tx
      .insert(campaigns)
      .values({ ...input, startsAt })
      .onConflictDoNothing()
      .returning({ id: campaigns.id });
    if (!inserted.length) {
      const [prior] = await tx.select().from(campaigns).where(eq(campaigns.id, input.id));
      if (
        prior.locale !== input.locale ||
        prior.subject !== input.subject ||
        prior.body !== input.body ||
        prior.audience !== input.audience ||
        (input.startsAt && prior.startsAt.getTime() !== startsAt.getTime())
      )
        throw new ApiProblem(409, 'stale_revision');
      return;
    }
    const [kind, id] = input.audience.split(':');
    let selected: string[] | undefined;
    if (kind === 'course') {
      if (!(await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, id))).length)
        throw new ApiProblem(404, 'not_found');
      selected = await activeEnrolments(tx, id);
    } else if (kind === 'group') {
      const [mailGroup] = await tx.select().from(mailGroups).where(eq(mailGroups.id, id));
      if (mailGroup)
        selected = (await tx.select().from(mailMembers).where(eq(mailMembers.groupId, id))).map(
          (m) => m.userId,
        );
      else {
        if (!(await listGroups(tx)).some((g) => g.id === id))
          throw new ApiProblem(404, 'not_found');
        selected = (await groupRoster(tx, id)).map((u) => u.id);
      }
    }
    const fallback = await getSetting('site.locale', tx);
    const recipients = await tx
      .select({ id: user.id })
      .from(user)
      .leftJoin(accountPreferences, eq(user.id, accountPreferences.userId))
      .where(
        and(
          eq(user.role, 'learner'),
          eq(user.banned, false),
          sql`coalesce(${accountPreferences.locale},${fallback}) = ${input.locale}`,
          selected ? inArray(user.id, selected) : undefined,
        ),
      )
      .orderBy(user.id);
    const boss = await getBoss();
    for (let i = 0; i < recipients.length; i += batchSize) {
      const ids = recipients.slice(i, i + batchSize).map((u) => u.id);
      await tx.insert(deliveries).values(ids.map((userId) => ({ userId, campaignId: input.id })));
      await boss.send(
        'broadcasts.batch',
        { id: input.id, users: ids },
        { db: fromDrizzle(tx, sql), startAfter: startsAt },
      );
    }
    await audit(tx, actor.id, 'broadcasts.schedule', input.id);
  });
}
export async function deliverBatch(id: string, users: string[]) {
  for (const userId of users)
    await db().transaction(async (tx) => {
      const key = and(eq(deliveries.campaignId, id), eq(deliveries.userId, userId));
      const [delivery] = await tx.select().from(deliveries).where(key).for('update');
      if (delivery?.status !== 'pending') return;
      const [campaign] = await tx.select().from(campaigns).where(eq(campaigns.id, id));
      const [person] = await tx.select().from(user).where(eq(user.id, userId)).for('update');
      const [excluded] = await tx.select().from(optOuts).where(eq(optOuts.userId, userId));
      let status: 'skipped' | 'failed' | 'sent' = 'skipped';
      if (person && !person.banned && person.role === 'learner' && !excluded) {
        try {
          status =
            (await sendRenderedEmail(broadcastMessage(campaign, person))).status === 'sent'
              ? 'sent'
              : 'failed';
        } catch {
          status = 'failed';
        }
      }
      await tx.update(deliveries).set({ status }).where(key);
    });
}
export async function unsubscribe(token: string) {
  let id: unknown;
  try {
    id = unseal('broadcasts.unsubscribe', token);
  } catch {
    throw new ApiProblem(400, 'invalid_input');
  }
  if (typeof id !== 'string') throw new ApiProblem(400, 'invalid_input');
  await db().transaction(async (tx) => {
    const [person] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, id))
      .for('update');
    if (person) await tx.insert(optOuts).values({ userId: person.id }).onConflictDoNothing();
  });
}
export function saveMailGroup(headers: Headers, name: string, emails: string[]) {
  return administrative(headers, false, async (tx, actor) => {
    const addresses = [...new Set(emails.map((e) => e.toLowerCase()))];
    const people = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(inArray(user.email, addresses), eq(user.role, 'learner'), eq(user.banned, false)));
    if (people.length !== addresses.length) throw new ApiProblem(400, 'unknown_recipient');
    const [group] = await tx
      .insert(mailGroups)
      .values({ name })
      .onConflictDoUpdate({ target: mailGroups.name, set: { name } })
      .returning();
    await tx.delete(mailMembers).where(eq(mailMembers.groupId, group.id));
    await tx.insert(mailMembers).values(people.map((p) => ({ userId: p.id, groupId: group.id })));
    await audit(tx, actor.id, 'broadcasts.group', group.id);
    return { id: group.id };
  });
}
export async function broadcastDesk(headers: Headers) {
  return administrative(headers, false, async (tx) => {
    const list = await tx.select().from(campaigns).orderBy(desc(campaigns.createdAt)).limit(100);
    const totals = await tx
      .select({ id: deliveries.campaignId, status: deliveries.status, n: count() })
      .from(deliveries)
      .where(
        inArray(
          deliveries.campaignId,
          list.map((c) => c.id),
        ),
      )
      .groupBy(deliveries.campaignId, deliveries.status);
    const history = list.map((c) => {
      const counts = { pending: 0, failed: 0, skipped: 0, sent: 0 };
      for (const row of totals.filter((r) => r.id === c.id)) counts[row.status] = row.n;
      return {
        id: c.id,
        subject: c.subject,
        audience: c.audience,
        locale: c.locale,
        startsAt: c.startsAt.toISOString(),
        counts,
      };
    });
    // Recipient groups made here, with their members' addresses so one can be opened and edited.
    const members = await tx
      .select({ groupId: mailMembers.groupId, email: user.email })
      .from(mailMembers)
      .innerJoin(user, eq(user.id, mailMembers.userId))
      .orderBy(user.email);
    const mail = (await tx.select().from(mailGroups).orderBy(mailGroups.name)).map((g) => ({
      ...g,
      emails: members.filter((m) => m.groupId === g.id).map((m) => m.email),
    }));
    const [unsubscribed] = await tx.select({ n: count() }).from(optOuts);
    return {
      history,
      groups: [...(await listGroups(tx)), ...mail.map(({ id, name }) => ({ id, name }))],
      mailGroups: mail,
      unsubscribed: unsubscribed.n,
      courses: await tx
        .select({ id: courses.id, title: courses.title })
        .from(courses)
        .orderBy(courses.title),
    };
  });
}
