import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Transaction } from '../../../platform/db';
import { getSetting } from '../../../platform/settings';
import { ApiProblem } from '../../../platform/http/router';
import { usage } from '../db/schema';
const month = () => new Date().toISOString().slice(0, 7) + '-01';
export async function providerStatus(database: ReturnType<typeof db> | Transaction = db()) {
  const config = await getSetting('ai-writing.provider', database);
  const [counter] = await database.select().from(usage).where(eq(usage.month, month()));
  return {
    configured: !!config,
    provider: config?.provider ?? null,
    model: config?.model ?? '',
    address: config?.address ?? '',
    requests: counter?.requests ?? 0,
    tokens: counter?.tokens ?? 0,
  };
}
const count = z.number().int().nonnegative().max(100000000);
const chat = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
  usage: z.object({ total_tokens: count }).optional(),
});
const messages = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  usage: z.object({ input_tokens: count, output_tokens: count }),
});
async function readJson(response: Response) {
  const stream = response.body?.getReader();
  if (!stream) throw Error('Empty response');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.length;
      if (size > 512 * 1024) throw Error('Response too large');
      chunks.push(value);
    }
  } finally {
    await stream.cancel();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}
export async function complete(prompt: string) {
  const config = await getSetting('ai-writing.provider');
  if (!config) throw new ApiProblem(409, 'ai_unconfigured');
  const anthropic = config.provider === 'anthropic';
  const base =
    config.provider === 'compatible'
      ? config.address!.replace(/\/+$/, '')
      : 'https://api.openai.com/v1';
  const url = anthropic ? 'https://api.anthropic.com/v1/messages' : base + '/chat/completions';
  const headers = new Headers({ 'content-type': 'application/json' });
  if (anthropic) {
    headers.set('x-api-key', config.key);
    headers.set('anthropic-version', '2023-06-01');
  } else if (config.key) headers.set('authorization', 'Bearer ' + config.key);
  let text: string, tokens: number;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: 'user', content: prompt }],
        ...(anthropic ? { max_tokens: 3000 } : {}),
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw Error('Provider rejected request');
    }
    const raw = await readJson(response);
    if (anthropic) {
      const value = messages.parse(raw);
      text = value.content
        .filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('\n');
      tokens = value.usage.input_tokens + value.usage.output_tokens;
    } else {
      const value = chat.parse(raw);
      text = value.choices[0].message.content;
      tokens = value.usage?.total_tokens ?? 0;
    }
  } catch {
    throw new ApiProblem(502, 'provider_failed');
  }
  await db()
    .insert(usage)
    .values({ month: month(), requests: 1, tokens })
    .onConflictDoUpdate({
      target: usage.month,
      set: { requests: sql`${usage.requests}+1`, tokens: sql`${usage.tokens}+${tokens}` },
    });
  return text;
}
