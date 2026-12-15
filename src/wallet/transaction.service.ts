import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getAccountBalances } from './account-balances.js';

interface Movement {
  from: number | null;
  to: number | null;
  amount: string;
}

function reject(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

function validateAmount(amount: string) {
  if (
    !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(amount) ||
    new Prisma.Decimal(amount).isZero()
  ) {
    reject(
      'INVALID_AMOUNT',
      'Enter a positive amount with at most two decimal places.',
    );
  }
}

function validateKey(key: string) {
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
    reject(
      'INVALID_KEY',
      'Use 1 to 128 letters, digits or . _ : - for the idempotency key.',
    );
  }
}

@Injectable()
export class TransactionService {
  constructor(private readonly prisma: PrismaService) {}

  post(
    from: number | null,
    to: number | null,
    amount: string,
    key?: string | null,
  ) {
    validateAmount(amount);
    if (key != null) validateKey(key);
    if (from === to) {
      reject('INVALID_ACCOUNTS', 'A transfer requires two different accounts.');
    }

    return this.prisma.$transaction(
      async (tx) => {
        if (key != null) {
          const prior = await this.findExistingTransaction(tx, key, {
            from,
            to,
            amount,
          });
          if (prior) return prior;
        }

        const ids = [from, to].filter((id): id is number => id !== null);
        await this.lockAccounts(tx, ids);
        if (from !== null) await this.ensureSufficientFunds(tx, from, amount);

        const row = await tx.transaction.create({
          data: {
            idempotencyKey: key,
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

  private async findExistingTransaction(
    tx: Prisma.TransactionClient,
    key: string,
    { from, to, amount }: Movement,
  ) {
    // Serialize retries even if the second request names different accounts.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const prior = await tx.transaction.findUnique({
      where: { idempotencyKey: key },
      select: {
        id: true,
        accountFromId: true,
        accountToId: true,
        amount: true,
        status: true,
      },
    });
    if (!prior) return null;
    if (
      prior.accountFromId !== from ||
      prior.accountToId !== to ||
      !prior.amount.eq(amount)
    ) {
      reject(
        'IDEMPOTENCY_CONFLICT',
        'This key was used for a different operation.',
      );
    }
    return {
      id: prior.id,
      amount: prior.amount.toFixed(2),
      status: prior.status,
    };
  }

  private async lockAccounts(tx: Prisma.TransactionClient, ids: number[]) {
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
      reject('CURRENCY_MISMATCH', 'Both accounts must have the same currency.');
    }
  }

  private async ensureSufficientFunds(
    tx: Prisma.TransactionClient,
    from: number,
    amount: string,
  ) {
    // A separate READ COMMITTED statement sees the previous lock holder's writes.
    const [source] = await getAccountBalances(tx, [from]);
    if (source.available.lt(amount)) {
      reject('INSUFFICIENT_FUNDS', 'Insufficient available funds.');
    }
  }
}
