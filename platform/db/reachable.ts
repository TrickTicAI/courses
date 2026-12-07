// Compose starts the one-shot migration once PostgreSQL reports healthy, but on a busy host
// the first connection over the container network can still outlast the pool's 5 s connect
// timeout (Installer run 47675956896). Keep trying to reach the server for a bounded time;
// every other failure still stops the installation at once.
const codes = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P03', // cannot_connect_now: the server is starting up
]);
const messages =
  /connection timeout|timeout exceeded when trying to connect|Connection terminated unexpectedly/;

type Failure = { code?: unknown; message?: unknown; cause?: unknown };
export function unreachable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message, cause } = error as Failure;
  return (
    (typeof code === 'string' && codes.has(code)) ||
    (typeof message === 'string' && messages.test(message)) ||
    unreachable(cause)
  );
}

export async function waitForDatabase(
  probe: () => Promise<unknown>,
  {
    limitMs = 120_000,
    intervalMs = 1000,
    now = Date.now,
    pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    log = (line: string) => console.log(line),
  } = {},
) {
  const deadline = now() + limitMs;
  for (let attempt = 1; ; attempt++) {
    try {
      return await probe();
    } catch (failure) {
      if (!unreachable(failure) || now() >= deadline) throw failure;
      const { code, message } = failure as Failure;
      // The installer's health check reads these logs; the reason carries no error keyword.
      log(JSON.stringify({ event: 'database_unreachable', attempt, reason: code ?? message }));
      await pause(intervalMs);
    }
  }
}
