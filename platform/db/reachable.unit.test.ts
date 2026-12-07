import { describe, expect, it } from 'vitest';
import { unreachable, waitForDatabase } from './reachable';

const timeout = new Error('Connection terminated due to connection timeout', {
  cause: new Error('Connection terminated unexpectedly'),
});

function clock() {
  let t = 0;
  return { now: () => t, pause: async (ms: number) => void (t += ms) };
}

describe('waitForDatabase', () => {
  it('retries a database that is not reachable yet', async () => {
    const failures = [timeout, Object.assign(new Error('connect'), { code: 'ECONNREFUSED' })];
    const lines: string[] = [];
    const result = await waitForDatabase(
      async () => {
        const failure = failures.shift();
        if (failure) throw failure;
        return 'ready';
      },
      { ...clock(), log: (line) => lines.push(line) },
    );
    expect(result).toBe('ready');
    expect(lines).toHaveLength(2);
    // The installer treats these words in migrate's logs as a failed installation.
    for (const line of lines) expect(line).not.toMatch(/\b(error|fatal|panic|exception)\b/i);
  });

  it('gives up after the limit', async () => {
    let attempts = 0;
    const probe = async () => {
      attempts++;
      throw timeout;
    };
    await expect(
      waitForDatabase(probe, { ...clock(), limitMs: 5000, intervalMs: 1000, log: () => {} }),
    ).rejects.toBe(timeout);
    expect(attempts).toBe(6);
  });

  it('does not retry other failures', async () => {
    const denied = Object.assign(new Error('password authentication failed'), { code: '28P01' });
    let attempts = 0;
    await expect(
      waitForDatabase(
        async () => {
          attempts++;
          throw denied;
        },
        { ...clock(), log: () => {} },
      ),
    ).rejects.toBe(denied);
    expect(attempts).toBe(1);
    expect(unreachable(Object.assign(new Error('starting up'), { code: '57P03' }))).toBe(true);
  });
});
