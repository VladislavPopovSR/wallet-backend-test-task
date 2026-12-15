import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export function createApiTokenMiddleware() {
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
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const provided = Buffer.from(req.headers.authorization ?? '');
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    ) {
      res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end();
      return;
    }
    next();
  };
}
