import { getMonthlyStats } from '../../dist/wallet/monthly-stats.js';
import createSeededDb from '../seeded-db.cjs';
import { queryClient } from './query-client.mjs';

let db;

beforeAll(async () => {
  db = await createSeededDb();
  // Month boundaries must be independent of the database session's time zone.
  await db.exec("SET TIME ZONE 'America/Los_Angeles'");
}, 30000);

afterAll(async () => {
  await db.close();
});

async function stats(userId) {
  const rows = await getMonthlyStats(queryClient(db), userId);
  return rows.map(({ month, currency, income, expense, count }) => [
    month,
    currency,
    income,
    expense,
    count,
  ]);
}

test('Alice combines USD accounts and separates currencies and calendar years', async () => {
  expect(await stats(1)).toEqual([
    ['2025-12', 'USD', '2500.10', '0', 1],
    ['2026-01', 'USD', '2550.40', '265.66', 7],
    ['2026-02', 'EUR', '1012.00', '59.97', 4],
    ['2026-02', 'USD', '226.77', '1212.33', 10],
    ['2026-03', 'EUR', '20.69', '0.10', 3],
    ['2026-03', 'USD', '2500.10', '64.50', 2],
    ['2026-12', 'USD', '0', '9.97', 1],
  ]);
});

test('Bob counts the April refund and reversal separately', async () => {
  expect(await stats(2)).toEqual([
    ['2026-01', 'USD', '1800.00', '250.00', 2],
    ['2026-02', 'EUR', '460.00', '0', 1],
    ['2026-02', 'USD', '125.00', '575.25', 3],
    ['2026-03', 'EUR', '0.10', '0.70', 2],
    ['2026-03', 'USD', '10.00', '489.18', 6],
    ['2026-04', 'USD', '400.00', '400.00', 2],
  ]);
});

test('Charlie includes the year-end deposit in January UTC and omits inactive GBP', async () => {
  expect(await stats(3)).toEqual([
    ['2026-01', 'USD', '1250.00', '77.77', 3],
    ['2026-02', 'USD', '0', '245.00', 2],
    ['2026-03', 'USD', '120.00', '0', 1],
  ]);
});

test('Dave has no accounts and no statistics', async () => {
  expect(await stats(6)).toEqual([]);
});

test('own transfers, holds and failed transactions create no monthly rows', async () => {
  await db.exec('BEGIN');
  try {
    await db.exec(
      'DELETE FROM transactions WHERE id NOT IN (6, 17, 22, 25, 26, 27, 31, 32, 54, 55)',
    );
    expect(await stats(1)).toEqual([]);
    expect(await stats(2)).toEqual([]);
  } finally {
    await db.exec('ROLLBACK');
  }
});
