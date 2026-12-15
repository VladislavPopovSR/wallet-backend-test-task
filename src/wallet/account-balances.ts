import { Prisma } from '../generated/prisma/client.js';

export interface AccountBalance {
  accountId: number;
  balance: Prisma.Decimal;
  available: Prisma.Decimal;
}

export function getAccountBalances(
  db: Pick<Prisma.TransactionClient, '$queryRaw'>,
  accountIds: readonly number[],
): Promise<AccountBalance[]> {
  return db.$queryRaw<AccountBalance[]>(Prisma.sql`
    SELECT a.id AS "accountId", totals.balance,
           totals.balance - totals.reserved AS available
    FROM accounts a
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(m.delta), 0) AS balance,
             COALESCE(SUM(m.reserved), 0) AS reserved
      FROM (
        SELECT amount AS delta, 0 AS reserved
        FROM transactions
        WHERE account_to = a.id AND status = 'COMPLETED'

        UNION ALL

        SELECT -amount, 0
        FROM transactions
        WHERE account_from = a.id AND status = 'COMPLETED'

        UNION ALL

        -- A terminal child releases the entire hold, even for a partial capture.
        SELECT 0, h.amount
        FROM transactions h
        WHERE h.account_from = a.id AND h.status = 'HELD'
          AND NOT EXISTS (
            SELECT 1 FROM transactions child
            WHERE child.parent_id = h.id AND child.status IN ('COMPLETED', 'FAILED')
          )
      ) m
    ) totals
    WHERE a.id = ANY(${accountIds}::int[])
    ORDER BY a.id
  `);
}
