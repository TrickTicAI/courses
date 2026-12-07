import { buffer } from 'node:stream/consumers';
import { putBuffer, openObject } from '../../storage';
import { ApiProblem } from '../../../platform/http/router';
import { eq, desc, and } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { certificates } from '../db/schema';
import { requireValue } from './common';
const view = (row: typeof certificates.$inferSelect) => ({
  id: row.id,
  courseId: row.courseId,
  course: row.course,
  school: row.school,
  learner: row.learner,
  locale: row.locale,
  issuedAt: row.createdAt.toISOString(),
});
export async function verifyCertificate(id: string) {
  const [row] = await db().select().from(certificates).where(eq(certificates.id, id));
  return view(requireValue(row));
}
export async function myCertificates(userId: string) {
  return (
    await db()
      .select()
      .from(certificates)
      .where(eq(certificates.userId, userId))
      .orderBy(desc(certificates.createdAt))
  ).map(view);
}
export async function downloadCertificate(userId: string, id: string) {
  const [row] = await db()
    .select()
    .from(certificates)
    .where(and(eq(certificates.userId, userId), eq(certificates.id, id)));
  requireValue(row);
  return db().transaction(async (tx) => {
    await tx
      .select({ id: certificates.id })
      .from(certificates)
      .where(eq(certificates.id, id))
      .for('update');
    const key = 'certificates/' + id;
    try {
      return await buffer(await openObject(key, tx));
    } catch (err) {
      if (!(err instanceof ApiProblem) || err.status !== 404) throw err;
    }
    const { renderCertificate } = await import('./pdf');
    const data = await renderCertificate(row);
    await putBuffer(tx, key, data);
    return data;
  });
}
