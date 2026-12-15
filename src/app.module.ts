import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { createApiTokenMiddleware } from './api-token.middleware.js';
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
      plugins:
        process.env.NODE_ENV === 'production'
          ? [ApolloServerPluginLandingPageDisabled()]
          : [],
      includeStacktraceInErrorResponses: false,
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
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    const middleware = createApiTokenMiddleware();
    if (middleware) consumer.apply(middleware).forRoutes('graphql');
  }
}
