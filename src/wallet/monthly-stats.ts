import { Prisma } from '../generated/prisma/client.js';

export interface MonthlyStat {
  month: string;
  currency: string;
  income: Prisma.Decimal;
  expense: Prisma.Decimal;
  count: number;
}

export function getMonthlyStats(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  userId: number,
): Promise<MonthlyStat[]> {
  return db.$queryRaw<MonthlyStat[]>(Prisma.sql`
    WITH owned AS (
      SELECT id, currency FROM accounts WHERE user_id = ${userId}
    ), movements AS (
      SELECT t.created_at, a.currency, t.amount AS income, 0 AS expense
      FROM owned a
      JOIN transactions t ON t.account_to = a.id
      WHERE t.status = 'COMPLETED'
        AND NOT EXISTS (SELECT 1 FROM owned WHERE id = t.account_from)

      UNION ALL

      SELECT t.created_at, a.currency, 0 AS income, t.amount AS expense
      FROM owned a
      JOIN transactions t ON t.account_from = a.id
      WHERE t.status = 'COMPLETED'
        AND NOT EXISTS (SELECT 1 FROM owned WHERE id = t.account_to)
    )
    SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
           currency, SUM(income) AS income, SUM(expense) AS expense,
           COUNT(*)::int AS count
    FROM movements
    GROUP BY month, currency
    ORDER BY month, currency
  `);
}
