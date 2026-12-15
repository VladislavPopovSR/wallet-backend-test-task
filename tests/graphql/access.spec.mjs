import { startSeedApi } from './seed-api.mjs';

test('a configured token protects GraphQL but keeps readiness public', async () => {
  const previous = process.env.WALLET_API_TOKEN;
  process.env.WALLET_API_TOKEN = 'test-secret';
  let api;
  try {
    api = await startSeedApi();
    const post = (authorization) =>
      fetch(api.url + '/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization },
        body: JSON.stringify({ query: '{ ping }' }),
      });
    expect((await post('')).status).toBe(401);
    expect((await post('Bearer test-invalid')).status).toBe(401);
    expect(await (await post('Bearer test-secret')).json()).toEqual({
      data: { ping: 'pong' },
    });
    expect((await fetch(api.url + '/health')).status).toBe(200);
  } finally {
    await api?.close();
    if (previous === undefined) delete process.env.WALLET_API_TOKEN;
    else process.env.WALLET_API_TOKEN = previous;
  }
}, 30000);
