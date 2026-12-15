import {
  Args,
  Field,
  Int,
  Mutation,
  ObjectType,
  Resolver,
} from '@nestjs/graphql';
import { TransactionService } from './transaction.service.js';

@ObjectType()
class TransactionReceipt {
  @Field(() => Int)
  id!: number;

  @Field()
  amount!: string;

  @Field()
  status!: string;
}

@Resolver()
export class TransactionResolver {
  constructor(private readonly transactions: TransactionService) {}

  @Mutation(() => TransactionReceipt)
  deposit(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount') amount: string,
    @Args('idempotencyKey', { type: () => String, nullable: true })
    key?: string | null,
  ) {
    return this.transactions.post(null, accountId, amount, key);
  }

  @Mutation(() => TransactionReceipt)
  withdraw(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount') amount: string,
    @Args('idempotencyKey', { type: () => String, nullable: true })
    key?: string | null,
  ) {
    return this.transactions.post(accountId, null, amount, key);
  }

  @Mutation(() => TransactionReceipt)
  transfer(
    @Args('fromAccountId', { type: () => Int }) from: number,
    @Args('toAccountId', { type: () => Int }) to: number,
    @Args('amount') amount: string,
    @Args('idempotencyKey', { type: () => String, nullable: true })
    key?: string | null,
  ) {
    return this.transactions.post(from, to, amount, key);
  }
}
