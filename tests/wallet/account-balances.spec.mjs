import createSeededDb from '../seeded-db.cjs';
import { getAccountBalances } from '../../dist/wallet/account-balances.js';

let db;

beforeAll(async () => {
  db = await createSeededDb();
}, 30000);

afterAll(async () => {
  await db.close();
});

async function balances(ids) {
  const client = {
    async $queryRaw(query) {
      const result = await db.query(query.text, query.values);
      return result.rows;
    },
  };
  const rows = await getAccountBalances(client, ids);
  return rows.map(({ accountId, balance, available }) => [
    accountId,
    balance,
    available,
  ]);
}

test('returns exact balances for Alice, Bob and Charlie including empty accounts', async () => {
  expect(await balances([101, 102, 103, 104, 201, 202, 203, 301, 302])).toEqual(
    [
      [101, '5723.68', '5423.68'],
      [102, '501.23', '301.23'],
      [103, '972.62', '972.62'],
      [104, '0', '0'],
      [201, '620.57', '560.57'],
      [202, '309.40', '309.40'],
      [203, '150.00', '116.67'],
      [301, '1047.23', '1047.23'],
      [302, '0', '0'],
    ],
  );
});

test('returns no balances for an empty selection', async () => {
  expect(await balances([])).toEqual([]);
});

test.each([
  ['fractional deposits', 101, [2, 3], '0.30', '0.30'],
  ['open hold', 101, [1, 22], '2500.10', '2200.10'],
  ['full capture', 101, [1, 4, 5], '2454.43', '2454.43'],
  [
    'partial capture releases the remainder',
    101,
    [1, 23, 24],
    '2435.60',
    '2435.60',
  ],
  ['failed capture releases the hold', 101, [1, 25, 26], '2500.10', '2500.10'],
  [
    'incoming hold and failed withdrawal',
    101,
    [1, 17, 27],
    '2500.10',
    '2500.10',
  ],
  ['multiple refunds', 101, [1, 8, 9, 13, 21], '2500.10', '2500.10'],
  ['reversed refund', 201, [40, 46, 52, 53], '1400.00', '1400.00'],
  ['internal transfer and outgoing hold', 102, [6, 31, 32], '500.00', '300.00'],
])('%s', async (_, accountId, transactions, balance, available) => {
  await db.exec('BEGIN');
  try {
    await db.query('DELETE FROM transactions WHERE NOT (id = ANY($1::int[]))', [
      transactions,
    ]);
    expect(await balances([accountId])).toEqual([
      [accountId, balance, available],
    ]);
  } finally {
    await db.exec('ROLLBACK');
  }
});
