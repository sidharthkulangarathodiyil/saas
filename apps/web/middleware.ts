/**
 * Fast cookie check for app routes. Also collapses duplicate Host / Origin /
 * X-Forwarded-* headers that OpenLiteSpeed sometimes forwards as "a, a",
 * which breaks `new URL(...)` and Better Auth with ERR_INVALID_URL.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const APP_PATHS = [
  '/today', '/people', '/send', '/me', '/inbox', '/contacts', '/settings',
  '/mail', '/equity', '/consent', '/workspace/select', '/broker', '/onboarding', '/admin', '/approvals', '/staff-2fa',
];

const COLLAPSE = ['host', 'x-forwarded-host', 'origin', 'x-forwarded-proto', 'referer'] as const;

function withCleanProxyHeaders(req: NextRequest): Headers {
  const headers = new Headers(req.headers);
  for (const key of COLLAPSE) {
    const value = headers.get(key);
    if (value?.includes(',')) headers.set(key, value.split(',')[0]!.trim());
  }
  // Fall back to the configured domain only when the proxy sent no usable host.
  // Never overwrite a real host: agent/brokerage custom domains (homes.agent.ca) depend on it.
  const domain = process.env.APP_DOMAIN?.trim();
  const host = headers.get('x-forwarded-host') ?? headers.get('host') ?? '';
  const valid = /^[a-z0-9.-]+(:\d+)?$/i.test(host) && !/^(localhost|127\.|0\.0\.0\.0|\[?::1)/.test(host);
  if (domain && !valid) {
    headers.set('host', domain);
    headers.set('x-forwarded-host', domain);
  }
  if (!headers.get('x-forwarded-proto')) headers.set('x-forwarded-proto', 'https');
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
