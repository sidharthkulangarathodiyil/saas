import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';

const { GET: getAuth, POST: postAuth } = toNextJsHandler(auth);

/** LiteSpeed can forward Origin twice; Node joins them as "a, a", which fails Better Auth. */
function withSingleOrigin(req: Request): Request {
  const origin = req.headers.get('origin');
  if (!origin?.includes(',')) return req;
  const headers = new Headers(req.headers);
  headers.set('origin', origin.split(',')[0]!.trim());
  return new Request(req, { headers });
}

export const GET = (req: Request) => getAuth(withSingleOrigin(req));
export const POST = (req: Request) => postAuth(withSingleOrigin(req));
