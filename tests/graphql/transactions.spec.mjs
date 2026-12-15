import { startSeedApi } from './seed-api.mjs';

let api;
beforeAll(async () => {
  api = await startSeedApi();
}, 30000);
afterAll(async () => {
  await api?.close();
});

function mutate(operation) {
  return api.query(null, `mutation { ${operation} { id amount status } }`);
}

test.each(['0', '-1', '0.001', '1e2', 'NaN', ' 10', '10000000000000000'])(
  'rejects invalid amount %s',
  async (amount) => {
    const response = await mutate(
      `deposit(accountId: 104, amount: "${amount}")`,
    );
    expect(response.errors[0].extensions.code).toBe('INVALID_AMOUNT');
  },
);

test.each([
  ['deposit(accountId: 999, amount: "1")', 'ACCOUNT_NOT_FOUND'],
  ['withdraw(accountId: 999, amount: "1")', 'ACCOUNT_NOT_FOUND'],
  [
    'transfer(fromAccountId: 101, toAccountId: 999, amount: "1")',
    'ACCOUNT_NOT_FOUND',
  ],
  [
    'transfer(fromAccountId: 101, toAccountId: 101, amount: "1")',
    'INVALID_ACCOUNTS',
  ],
  [
    'transfer(fromAccountId: 101, toAccountId: 103, amount: "1")',
    'CURRENCY_MISMATCH',
  ],
  ['withdraw(accountId: 101, amount: "5423.69")', 'INSUFFICIENT_FUNDS'],
  [
    'transfer(fromAccountId: 102, toAccountId: 201, amount: "301.24")',
    'INSUFFICIENT_FUNDS',
  ],
])('rejects %s', async (operation, code) => {
  const response = await mutate(operation);
  expect(response.errors[0].extensions.code).toBe(code);
});

test('accepts fractional deposits and withdrawals up to the exact available amount', async () => {
  const deposit = await mutate('deposit(accountId: 104, amount: "0.1")');
  expect(deposit.data).toMatchObject({
    deposit: { amount: '0.10', status: 'COMPLETED' },
  });
  const withdrawal = await mutate('withdraw(accountId: 104, amount: "0.10")');
  expect(withdrawal.data).toMatchObject({
    withdraw: { amount: '0.10', status: 'COMPLETED' },
  });
  const { data } = await api.query('Alice');
  expect(data.user.accounts[3]).toMatchObject({
    balance: '0.00',
    available: '0.00',
  });
  expect(data.user.accounts[3].transactions).toHaveLength(2);
});

test('transfers all available funds without spending the open hold', async () => {
  const result = await mutate(
    'transfer(fromAccountId: 102, toAccountId: 201, amount: "301.23")',
  );
  expect(result.data).toMatchObject({
    transfer: { amount: '301.23', status: 'COMPLETED' },
  });
  const alice = await api.query('Alice');
  const bob = await api.query('Bob');
  expect(alice.data.user.accounts[1]).toMatchObject({
    balance: '200.00',
    available: '0.00',
  });
  expect(bob.data.user.accounts[0]).toMatchObject({
    balance: '921.80',
    available: '861.80',
  });
});

test('replays a withdrawal before checking the reduced available balance', async () => {
  const operation =
    'withdraw(accountId: 203, amount: "100", idempotencyKey: "withdraw-203")';
  const original = await mutate(operation);
  expect(original.data.withdraw.status).toBe('COMPLETED');
  expect(await mutate(operation.replace('"100"', '"100.00"'))).toEqual(
    original,
  );
  const conflict = await mutate(operation.replace('withdraw(', 'deposit('));
  expect(conflict.errors[0].extensions.code).toBe('IDEMPOTENCY_CONFLICT');
  const bob = await api.query('Bob');
  expect(bob.data.user.accounts[2].available).toBe('16.67');
});

test('rejects empty idempotency keys', async () => {
  const response = await mutate(
    'deposit(accountId: 104, amount: "2", idempotencyKey: "")',
  );
  expect(response.errors[0].extensions.code).toBe('INVALID_KEY');
});
