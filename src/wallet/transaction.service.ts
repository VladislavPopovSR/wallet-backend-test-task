import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getAccountBalances } from './account-balances.js';

function reject(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

@Injectable()
export class TransactionService {
  constructor(private readonly prisma: PrismaService) {}

  post(from: number | null, to: number | null, amount: string) {
    if (
      !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(amount) ||
      new Prisma.Decimal(amount).isZero()
    ) {
      reject(
        'INVALID_AMOUNT',
        'Enter a positive amount with at most two decimal places.',
      );
    }
    if (from === to) {
      reject('INVALID_ACCOUNTS', 'A transfer requires two different accounts.');
    }
    const ids = [from, to].filter((id): id is number => id !== null);
    return this.prisma.$transaction(
      async (tx) => {
        // Both directions of a transfer must acquire locks in the same order.
        const accounts = await tx.$queryRaw<
          { id: number; currency: string }[]
        >(Prisma.sql`
          SELECT id, currency FROM accounts
          WHERE id = ANY(${ids}::int[])
          ORDER BY id FOR UPDATE
        `);
        if (accounts.length !== ids.length) {
          reject('ACCOUNT_NOT_FOUND', 'Account not found.');
        }
        if (
          accounts.length === 2 &&
          accounts[0].currency !== accounts[1].currency
        ) {
          reject(
            'CURRENCY_MISMATCH',
            'Both accounts must have the same currency.',
          );
        }
        if (from !== null) {
          // A separate READ COMMITTED statement sees the previous lock holder's writes.
          const [source] = await getAccountBalances(tx, [from]);
          if (source.available.lt(amount)) {
            reject('INSUFFICIENT_FUNDS', 'Insufficient available funds.');
          }
        }
        const row = await tx.transaction.create({
          data: {
            accountFromId: from,
            accountToId: to,
            amount,
            status: 'COMPLETED',
          },
          select: { id: true, amount: true, status: true },
        });
        return { ...row, amount: row.amount.toFixed(2) };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
