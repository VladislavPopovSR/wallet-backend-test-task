import { startSeedApi } from './seed-api.mjs';

let api;
beforeAll(async () => {
  api = await startSeedApi();
}, 30000);
afterAll(async () => {
  await api?.close();
});

test.each([
  [
    'Alice',
    [
      ['USD', '5723.68', '5423.68', 30],
      ['USD', '501.23', '301.23', 4],
      ['EUR', '972.62', '972.62', 8],
      ['GBP', '0.00', '0.00', 0],
    ],
    7,
  ],
  [
    'Bob',
    [
      ['USD', '620.57', '560.57', 15],
      ['EUR', '309.40', '309.40', 5],
      ['EUR', '150.00', '116.67', 4],
    ],
    6,
  ],
  [
    'Charlie',
    [
      ['USD', '1047.23', '1047.23', 8],
      ['GBP', '0.00', '0.00', 2],
    ],
    3,
  ],
  ['Dave', [], 0],
])(
  'executes the requested wallet query for %s',
  async (name, accounts, months) => {
    const { data, errors } = await api.query(name);
    expect(errors).toBeUndefined();
    expect(data.user.name).toBe(name);
    expect(
      data.user.accounts.map((a) => [
        a.currency,
        a.balance,
        a.available,
        a.transactions.length,
      ]),
    ).toEqual(accounts);
    expect(data.user.monthlyStats).toHaveLength(months);
  },
);

test('serializes UTC timestamps and includes internal transfers on both accounts', async () => {
  const { data } = await api.query('Alice');
  const [first, second] = data.user.accounts;
  expect(first.transactions[0]).toEqual({
    amount: '9.97',
    createdAt: '2026-12-01T08:00:00.000Z',
  });
  expect(first.transactions).toContainEqual({
    amount: '12.34',
    createdAt: '2026-02-01T04:30:00.000Z',
  });
  const transfer = { amount: '1000.00', createdAt: '2026-01-10T12:00:00.000Z' };
  expect(first.transactions).toContainEqual(transfer);
  expect(second.transactions).toContainEqual(transfer);
});

test('exposes currency for months with multiple currencies', async () => {
  const { data } = await api.query(
    'Alice',
    '{ user(name:"Alice") { monthlyStats { month currency income expense count } } }',
  );
  expect(
    data.user.monthlyStats.filter((row) => row.month === '2026-02'),
  ).toEqual([
    {
      month: '2026-02',
      currency: 'EUR',
      income: '1012.00',
      expense: '59.97',
      count: 4,
    },
    {
      month: '2026-02',
      currency: 'USD',
      income: '226.77',
      expense: '1212.33',
      count: 10,
    },
  ]);
});

test('matches names exactly and handles fragments, aliases and skipped fields', async () => {
  expect(
    await api.query(
      'alice',
      `query($name: String!) {
    user(name: $name) { name wallets: accounts { ...Details transactions @skip(if:true) { amount } } }
  }
  fragment Details on Account { id funds: available }`,
    ),
  ).toEqual({
    data: { user: { name: 'alice', wallets: [{ id: 401, funds: '139.99' }] } },
  });
  expect(await api.query('Ali')).toEqual({ data: { user: null } });
});

test('merges account selections across aliases and conditional fragments', async () => {
  const query = `query Wallet($name: String!, $details: Boolean! = true) {
    user(name: $name) {
      accounts { id }
      wallets: accounts {
        ...Funds @include(if: $details)
        transactions @skip(if: $details) { status }
      }
    }
  }
  fragment Funds on Account { spendable: available }`;
  expect(await api.query('alice', query)).toEqual({
    data: {
      user: { accounts: [{ id: 401 }], wallets: [{ spendable: '139.99' }] },
    },
  });
  const result = await api.query('alice', query.replace('= true', '= false'));
  expect(result.data.user.wallets[0].transactions).toHaveLength(5);
  expect(result.data.user.wallets[0]).not.toHaveProperty('spendable');
});
