import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Account,
  type Transaction,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getAccountBalances, type AccountBalance } from './account-balances.js';
import { getMonthlyStats, type MonthlyStat } from './monthly-stats.js';
import type {
  WalletAccount,
  WalletTransaction,
  WalletUser,
} from './user.types.js';

export interface UserSelection {
  accounts: boolean;
  balances: boolean;
  transactions: boolean;
  monthlyStats: boolean;
}

function formatAccounts(
  accounts: Pick<Account, 'id' | 'currency'>[],
  balances: AccountBalance[] | undefined,
  history: Map<number, WalletTransaction[]> | undefined,
): WalletAccount[] {
  const byAccount = new Map(balances?.map((row) => [row.accountId, row]));
  return accounts.map((account) => {
    const totals = byAccount.get(account.id);
    if (balances && !totals) throw new Error('Missing account balance');
    return {
      ...account,
      balance: totals?.balance.toFixed(2),
      available: totals?.available.toFixed(2),
      transactions: history?.get(account.id) ?? [],
    };
  });
}

function formatMonthlyStat(row: MonthlyStat) {
  return {
    ...row,
    income: row.income.toFixed(2),
    expense: row.expense.toFixed(2),
  };
}

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  getUser(name: string, fields: UserSelection): Promise<WalletUser | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { name },
          select: { id: true, name: true },
        });
        if (!user) return null;

        const accounts = fields.accounts
          ? await this.getAccounts(tx, user.id, fields)
          : [];
        const stats = fields.monthlyStats
          ? await getMonthlyStats(tx, user.id)
          : [];

        return {
          name: user.name,
          accounts,
          monthlyStats: stats.map(formatMonthlyStat),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async getAccounts(
    tx: Prisma.TransactionClient,
    userId: number,
    fields: UserSelection,
  ) {
    const accounts = await tx.account.findMany({
      where: { userId },
      select: { id: true, currency: true },
      orderBy: { id: 'asc' },
    });
    if (!accounts.length) return [];

    const ids = accounts.map(({ id }) => id);
    const balances = fields.balances
      ? await getAccountBalances(tx, ids)
      : undefined;
    const history = fields.transactions
      ? await this.getHistory(tx, ids)
      : undefined;
    return formatAccounts(accounts, balances, history);
  }

  private async getHistory(tx: Prisma.TransactionClient, ids: number[]) {
    type HistoryRow = Pick<
      Transaction,
      'accountFromId' | 'accountToId' | 'amount' | 'createdAt' | 'status'
    >;
    const rows = await tx.$queryRaw<HistoryRow[]>(Prisma.sql`
      SELECT account_from AS "accountFromId", account_to AS "accountToId",
             amount, created_at AT TIME ZONE 'UTC' AS "createdAt", status::text AS status
      FROM transactions
      WHERE account_from = ANY(${ids}::int[]) OR account_to = ANY(${ids}::int[])
      ORDER BY created_at DESC, id DESC
    `);
    const history = new Map(ids.map((id) => [id, [] as WalletTransaction[]]));
    for (const row of rows) {
      const { accountFromId, accountToId, amount, createdAt, status } = row;
      const entry = { amount: amount.toFixed(2), createdAt, status };
      if (accountFromId !== null) history.get(accountFromId)?.push(entry);
      if (accountToId !== null) history.get(accountToId)?.push(entry);
    }
    return history;
  }
}
