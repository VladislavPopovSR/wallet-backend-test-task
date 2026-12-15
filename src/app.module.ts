import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { AppResolver } from './app.resolver.js';
import { HealthController } from './health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TransactionResolver } from './wallet/transaction.resolver.js';
import { TransactionService } from './wallet/transaction.service.js';
import { UserResolver } from './wallet/user.resolver.js';
import { UserService } from './wallet/user.service.js';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      playground: false,
      plugins: [ApolloServerPluginLandingPageLocalDefault()],
    }),
    PrismaModule,
  ],
  controllers: [HealthController],
  providers: [
    AppResolver,
    UserResolver,
    UserService,
    TransactionResolver,
    TransactionService,
  ],
})
export class AppModule {}
