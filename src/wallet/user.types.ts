import { Field, GraphQLISODateTime, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('Transaction')
export class WalletTransaction {
  @Field()
  amount!: string;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field()
  status!: string;
}

@ObjectType('Account')
export class WalletAccount {
  @Field(() => Int)
  id!: number;

  @Field()
  currency!: string;

  @Field()
  balance?: string;

  @Field()
  available?: string;

  @Field(() => [WalletTransaction])
  transactions!: WalletTransaction[];
}

@ObjectType('MonthlyStat')
export class WalletMonthlyStat {
  @Field()
  month!: string;

  @Field()
  currency!: string;

  @Field()
  income!: string;

  @Field()
  expense!: string;

  @Field(() => Int)
  count!: number;
}

@ObjectType('User')
export class WalletUser {
  @Field()
  name!: string;

  @Field(() => [WalletAccount])
  accounts!: WalletAccount[];

  @Field(() => [WalletMonthlyStat])
  monthlyStats!: WalletMonthlyStat[];
}
