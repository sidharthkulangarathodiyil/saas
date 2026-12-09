/**
 * Fast cookie check for app routes. Also collapses duplicate Host / Origin /
 * X-Forwarded-* headers that OpenLiteSpeed sometimes forwards as "a, a",
 * which breaks `new URL(...)` and Better Auth with ERR_INVALID_URL.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const APP_PATHS = [
  '/today', '/people', '/send', '/me', '/inbox', '/contacts', '/settings',
  '/mail', '/equity', '/consent', '/broker', '/onboarding', '/admin', '/approvals',
];

const COLLAPSE = ['host', 'x-forwarded-host', 'origin', 'x-forwarded-proto', 'referer'] as const;

function withCleanProxyHeaders(req: NextRequest): Headers {
  const headers = new Headers(req.headers);
  for (const key of COLLAPSE) {
    const value = headers.get(key);
    if (value?.includes(',')) headers.set(key, value.split(',')[0]!.trim());
  }
  // Prefer the configured public host when the proxy sends junk.
  const domain = process.env.APP_DOMAIN?.trim();
  if (domain) {
    headers.set('host', domain);
    headers.set('x-forwarded-host', domain);
    if (!headers.get('x-forwarded-proto')) headers.set('x-forwarded-proto', 'https');
  }
  return headers;
}

export function middleware(req: NextRequest) {
  const headers = withCleanProxyHeaders(req);
  const path = req.nextUrl.pathname;

  if (APP_PATHS.some((p) => path.startsWith(p)) && !getSessionCookie(req)) {
    const url = req.nextUrl.clone();
    url.pathname = '/sign-in';
    url.search = '';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Include /api so auth and RSC actions also see cleaned Host/Origin.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
