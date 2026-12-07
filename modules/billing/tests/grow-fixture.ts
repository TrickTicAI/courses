import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

export const growFixtureKeys = {
  userId: 'courses_grow_fixture',
  pageCode: 'test-only-grow-page',
  sandbox: true,
};
export type FixtureTransaction = {
  transactionId: string;
  transactionToken: string;
  statusCode: string;
  sum: string;
};
export async function startGrowFixture() {
  const processes = new Map<
    string,
    {
      processId: string;
      processToken: string;
      notifyUrl: string;
      sum: string;
      transactions: FixtureTransaction[];
    }
  >();
  const approvals = new Set<string>(),
    refunds = new Set<string>();
  const server = createServer(async (req, res) => {
    try {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(Buffer.from(part));
      const fields = await new Response(new Uint8Array(Buffer.concat(parts)), {
        headers: { 'content-type': req.headers['content-type'] ?? '' },
      }).formData();
      const val = (field: string) => String(fields.get(field) ?? '');
      const reply = (data: unknown, status = 1) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ status, err: status ? '' : { id: 716 }, data }));
      };
      if (val('userId') !== growFixtureKeys.userId || val('pageCode') !== growFixtureKeys.pageCode)
        return reply('', 0);
      if (req.url?.endsWith('/createPaymentProcess')) {
        if (
          !val('pageField[fullName]').includes(' ') ||
          !/^05\d{8}$/.test(val('pageField[phone]')) ||
          !val('successUrl') ||
          val('chargeType') !== '1'
        )
          return reply('', 0);
        const processId = String(processes.size + 1),
          processToken = randomUUID();
        processes.set(processId, {
          processId,
          processToken,
          notifyUrl: val('notifyUrl'),
          sum: val('sum'),
          transactions: [],
        });
        return reply({
          processId,
          processToken,
          url: 'https://grow.example.test/pay/' + processId,
        });
      }
      const proc = processes.get(val('processId'));
      if (req.url?.endsWith('/getPaymentProcessInfo') && proc?.processToken === val('processToken'))
        return reply(proc);
      if (
        req.url?.endsWith('/approveTransaction') &&
        proc?.transactions.some((r) => r.transactionToken === val('transactionToken'))
      ) {
        approvals.add(val('transactionId'));
        return reply({});
      }
      if (req.url?.endsWith('/refundTransaction')) {
        for (const p of processes.values()) {
          const row = p.transactions.find(
            (r) =>
              r.statusCode === '2' &&
              r.transactionId === val('transactionId') &&
              r.transactionToken === val('transactionToken'),
          );
          if (!row) continue;
          p.transactions.push({
            transactionId: randomUUID(),
            transactionToken: randomUUID(),
            statusCode: '6',
            sum: val('refundSum'),
          });
          refunds.add(row.transactionId);
          return reply({});
        }
      }
      return reply('', 0);
    } catch {
      res.statusCode = 400;
      res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    origin: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    processes,
    approvals,
    refunds,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
