import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import seededDb from '../seeded-db.cjs';
import { startReplica } from './seed-api.mjs';

const adminUrl = process.env.TEST_POSTGRES_URL;
const postgresSuite = adminUrl ? describe : describe.skip;

postgresSuite('two Nest replicas sharing PostgreSQL', () => {
  const previous = process.env.DATABASE_URL;
  const name = 'wallet_' + randomUUID().replaceAll('-', '');
  let admin, db, first, second;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    const url = new URL(adminUrl);
    url.pathname = '/' + name;
    process.env.DATABASE_URL = url.href;
    db = new pg.Client({ connectionString: url.href });
    await db.connect();
    await seededDb.migrate((sql) => db.query(sql));
    first = await startReplica();
    second = await startReplica();
  }, 30000);

  afterAll(async () => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await first?.close();
    await second?.close();
    await db?.end();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  });

  function post(api, operation) {
    return api.query(null, `mutation { ${operation} { id status } }`);
  }

  test.each([
    [
      104,
      'withdraw(accountId:104, amount:"80")',
      'withdraw(accountId:104, amount:"80")',
    ],
    [
      203,
      'withdraw(accountId:203, amount:"80")',
      'transfer(fromAccountId:203, toAccountId:202, amount:"80")',
    ],
    [
      102,
      'transfer(fromAccountId:102, toAccountId:101, amount:"200")',
      'transfer(fromAccountId:102, toAccountId:201, amount:"200")',
    ],
  ])('serializes competing debits on account %i', async (id, left, right) => {
    if (id === 104) {
      const deposit = await post(first, 'deposit(accountId:104, amount:"100")');
      expect(deposit.errors).toBeUndefined();
    }
    const before = await db.query(
      'SELECT count(*)::int AS n FROM transactions WHERE account_from=$1',
      [id],
    );
    await db.query('BEGIN');
    // Keep both requests in flight until both sessions are waiting on a lock.
    await db.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [id]);
    const requests = Promise.all([post(first, left), post(second, right)]);
    let waiting = 0;
    try {
      for (let i = 0; i < 100 && waiting < 2; i++) {
        await delay(15);
        const result = await admin.query(
          "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=$1 AND wait_event_type='Lock'",
          [name],
        );
        waiting = result.rows[0].n;
      }
    } finally {
      await db.query('ROLLBACK');
    }
    const responses = await requests;
    expect(waiting).toBe(2);
    expect(responses.filter((r) => r.data)).toHaveLength(1);
    expect(responses.find((r) => r.errors).errors[0].extensions.code).toBe(
      'INSUFFICIENT_FUNDS',
    );
    const result = await db.query(
      'SELECT count(*)::int AS n FROM transactions WHERE account_from=$1',
      [id],
    );
    expect(result.rows[0].n).toBe(before.rows[0].n + 1);
  });

  test('allows opposite transfers and preserves the total', async () => {
    const responses = await Promise.all([
      post(first, 'transfer(fromAccountId:201, toAccountId:301, amount:"50")'),
      post(second, 'transfer(fromAccountId:301, toAccountId:201, amount:"50")'),
    ]);
    for (const response of responses) expect(response.errors).toBeUndefined();
    const result = await db.query(
      'SELECT account_from, account_to, amount FROM transactions WHERE id = ANY($1::int[]) ORDER BY account_from',
      [responses.map((response) => response.data.transfer.id)],
    );
    expect(result.rows).toEqual([
      { account_from: 201, account_to: 301, amount: '50.00' },
      { account_from: 301, account_to: 201, amount: '50.00' },
    ]);
  });
  test('parallel retries on different replicas return one transfer', async () => {
    const operation =
      'transfer(fromAccountId: 101, toAccountId: 201, amount: "2.50", idempotencyKey: "transfer-1")';
    const [a, b] = await Promise.all([
      post(first, operation),
      post(second, operation),
    ]);
    expect(a.data.transfer.status).toBe('COMPLETED');
    expect(b).toEqual(a);
    const rows = await db.query(
      "SELECT id FROM transactions WHERE idempotency_key = 'transfer-1'",
    );
    expect(rows.rows).toEqual([{ id: a.data.transfer.id }]);
    const conflict = await post(second, operation.replace('2.50', '3.50'));
    expect(conflict.errors[0].extensions.code).toBe('IDEMPOTENCY_CONFLICT');
  });
});
