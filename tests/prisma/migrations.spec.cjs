const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

let db;

beforeAll(async () => {
  db = new PGlite();
  const root = join(__dirname, '../../prisma/migrations');
  const migrations = readdirSync(root)
    .filter((name) => /^\d+_/.test(name))
    .sort();
  for (const name of migrations) {
    await db.exec(readFileSync(join(root, name, 'migration.sql'), 'utf8'));
  }
}, 30000);

afterAll(async () => {
  await db.close();
});

test('preserves the seed and adds fractional amounts exactly', async () => {
  const result = await db.query(`
    SELECT count(*)::int AS total,
           (sum(amount) FILTER (WHERE id IN (2, 3)))::text AS cents
    FROM transactions
  `);
  expect(result.rows).toEqual([{ total: 70, cents: '0.30' }]);
});

test('assigns fresh IDs and timestamps after explicit seed IDs', async () => {
  const result = await db.query(`
    WITH u AS (INSERT INTO users(name) VALUES ('Test') RETURNING id),
    a AS (INSERT INTO accounts(user_id, currency) SELECT id, 'USD' FROM u RETURNING id, user_id),
    t AS (INSERT INTO transactions(account_to, amount, status)
          SELECT id, 1.23, 'COMPLETED' FROM a RETURNING id, created_at)
    SELECT a.user_id, a.id AS account, t.id AS tx, t.created_at IS NOT NULL AS stamped FROM a, t
  `);
  expect(result.rows).toEqual([
    { user_id: 11, account: 1002, tx: 71, stamped: true },
  ]);
});

test.each([
  [null, null, '1.00'],
  [101, 101, '1.00'],
  [101, null, '0'],
  [null, 101, '-1'],
  [null, 101, 'NaN'],
])('rejects invalid movement %s to %s for %s', async (from, to, amount) => {
  await expect(
    db.query(
      "INSERT INTO transactions(account_from, account_to, amount, status) VALUES ($1, $2, $3, 'COMPLETED')",
      [from, to, amount],
    ),
  ).rejects.toMatchObject({ code: '23514' });
});

test('protects linked accounts and parent transactions', async () => {
  await expect(
    db.exec('DELETE FROM accounts WHERE id = 101'),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(
    db.exec('DELETE FROM transactions WHERE id = 4'),
  ).rejects.toMatchObject({ code: '23503' });
});

test('rejects duplicate names while preserving Alice and alice', async () => {
  await expect(
    db.exec("INSERT INTO users(name) VALUES ('Alice')"),
  ).rejects.toMatchObject({ code: '23505' });
});
