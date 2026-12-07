import net from 'node:net';

/**
 * The installer prints a loopback address (http://127.0.0.1:<port>), and the app only trusts
 * requests for that origin. Inside the test container the same address is forwarded to the
 * installation's app, so the browser uses exactly what a stranger would type.
 */
export default async function forward() {
  const upstream = process.env.E2E_UPSTREAM;
  if (!upstream) return;
  const [host, port] = upstream.split(':') as [string, string];
  const server = net.createServer((client) => {
    const target = net.connect(Number(port), host);
    client.pipe(target).pipe(client);
    const close = () => {
      client.destroy();
      target.destroy();
    };
    client.on('error', close);
    target.on('error', close);
  });
  await new Promise<void>((resolve) => server.listen(Number(port), '127.0.0.1', resolve));
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
