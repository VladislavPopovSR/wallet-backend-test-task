import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../dist/app.module.js';
import createSeededDb from '../seeded-db.cjs';

export const userQuery = `query Wallet($name: String!) {
  user(name: $name) {
    name
    accounts {
      currency
      balance
      available
      transactions { amount createdAt }
    }
    monthlyStats { month income expense count }
  }
}`;

export async function startSeedApi() {
  const db = await createSeededDb();
  await db.exec("SET TIME ZONE 'Europe/Minsk'");
  const socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 });
  const previous = process.env.DATABASE_URL;
  let app;
  async function close() {
    await app?.close();
    await socket.stop();
    await db.close();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
  try {
    await Promise.race([
      socket.start(),
      new Promise((_, reject) =>
        socket.addEventListener('error', (event) => reject(event.detail), {
          once: true,
        }),
      ),
    ]);
    process.env.DATABASE_URL = `postgresql://postgres@${socket.getServerConn()}/postgres`;
    app = await startReplica();
    return { ...app, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function startReplica() {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  return {
    url,
    close: () => app.close(),
    async query(name, query = userQuery) {
      const response = await fetch(url + '/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { name } }),
      });
      return response.json();
    },
  };
}
