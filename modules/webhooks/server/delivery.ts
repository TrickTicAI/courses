import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { unseal } from '../../../platform/settings/crypto';
import { ApiProblem } from '../../../platform/http/router';
import { subscriptions, deliveries, attempts } from '../db/schema';

export function destination(address: string) {
  const url = URL.parse(address);
  // The operator can name one trusted HTTP receiver for a private installation.
  if (
    !url ||
    url.username ||
    url.password ||
    url.hash ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && url.origin === process.env.COURSES_WEBHOOK_HTTP_ORIGIN))
  )
    throw new ApiProblem(400, 'invalid_address');
  return url;
}
async function responseExcerpt(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let remaining = 1024;
  try {
    while (remaining > 0) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value.subarray(0, remaining));
      remaining -= value.length;
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks).toString('utf8').replaceAll('\u0000', '');
}
export async function deliver(id: string) {
  const ok = await db().transaction(async (tx) => {
    const [row] = await tx.select().from(deliveries).where(eq(deliveries.id, id)).for('update');
    if (!row || ['sent', 'disabled'].includes(row.status)) return true;
    const [endpoint] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, row.endpointId))
      .for('share');
    if (!endpoint.enabled) {
      await tx.update(deliveries).set({ status: 'disabled' }).where(eq(deliveries.id, id));
      return true;
    }
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const body = JSON.stringify({
      id: row.eventId,
      type: row.event,
      createdAt: row.createdAt.toISOString(),
      data: row.data,
    });
    const secret = String(unseal('webhooks.' + endpoint.id, endpoint.secret));
    const signature = createHmac('sha256', secret)
      .update(timestamp + '.' + body)
      .digest('hex');
    let httpStatus: number | null = null,
      response = 'connection_failed',
      success = false;
    try {
      const result = await fetch(destination(endpoint.url), {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
          'content-type': 'application/json',
          'x-courses-timestamp': timestamp,
          'x-courses-signature': 'v1=' + signature,
          'x-courses-delivery': id,
        },
        body,
      });
      httpStatus = result.status;
      response = await responseExcerpt(result);
      success = result.ok;
    } catch {
      /* Bounded diagnostic; URLs and request headers do not enter the log. */
    }
    await tx.insert(attempts).values({ deliveryId: id, httpStatus, response });
    await tx
      .update(deliveries)
      .set({ status: success ? 'sent' : 'failed' })
      .where(eq(deliveries.id, id));
    return success;
  });
  // Commit the attempt before pg-boss retries this delivery with exponential back-off.
  if (!ok) throw Error('Webhook delivery failed');
}
