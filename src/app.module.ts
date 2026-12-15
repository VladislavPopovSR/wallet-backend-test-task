import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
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
    const token = process.env.WALLET_API_TOKEN;
    if (!token) {
      if (
        process.env.NODE_ENV === 'production' &&
        process.env.WALLET_LOCAL_DEMO !== 'true'
      ) {
        throw new Error('WALLET_API_TOKEN is required outside local demo mode');
      }
      return;
    }
    const expected = Buffer.from(`Bearer ${token}`);
    consumer
      .apply((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const provided = Buffer.from(req.headers.authorization ?? '');
        if (
          provided.length !== expected.length ||
          !timingSafeEqual(provided, expected)
        ) {
          res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
          return;
        }
        next();
      })
      .forRoutes('graphql');
  }
}
