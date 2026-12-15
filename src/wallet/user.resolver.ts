import { collectSubFields } from '@graphql-tools/utils';
import { Args, Info, Query, Resolver } from '@nestjs/graphql';
import {
  assertObjectType,
  type FieldNode,
  type GraphQLResolveInfo,
} from 'graphql';
import { UserService } from './user.service.js';
import { WalletUser } from './user.types.js';

// Collect by schema field name even when clients use aliases, fragments or directives.
function selectedFields(
  info: GraphQLResolveInfo,
  type: string,
  nodes: readonly FieldNode[],
) {
  const { fields } = collectSubFields(
    info.schema,
    info.fragments,
    { coerced: info.variableValues, sources: {} },
    assertObjectType(info.schema.getType(type)),
    [...nodes],
  );
  return [...fields.values()].flat();
}

@Resolver(() => WalletUser)
export class UserResolver {
  constructor(private readonly users: UserService) {}

  @Query(() => WalletUser, { nullable: true })
  user(@Args('name') name: string, @Info() info: GraphQLResolveInfo) {
    const fields = selectedFields(info, 'User', info.fieldNodes);
    const accounts = fields.filter((field) => field.name.value === 'accounts');
    const nested = new Set(
      selectedFields(info, 'Account', accounts).map(
        (field) => field.name.value,
      ),
    );
    return this.users.getUser(name, {
      accounts: accounts.length > 0,
      balances: nested.has('balance') || nested.has('available'),
      transactions: nested.has('transactions'),
      monthlyStats: fields.some((field) => field.name.value === 'monthlyStats'),
    });
  }
}
