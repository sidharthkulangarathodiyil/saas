/** Fast cookie check only; real session checks happen in requireActor() on the server. */
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const APP_PATHS = ['/today', '/people', '/send', '/me', '/inbox', '/contacts', '/settings', '/radar', '/mail', '/equity', '/consent', '/broker', '/onboarding', '/admin'];

export function middleware(req: NextRequest) {
  if (APP_PATHS.some((p) => req.nextUrl.pathname.startsWith(p)) && !getSessionCookie(req)) {
    const url = new URL('/sign-in', req.url);
    url.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!api|_next|favicon.ico|.*\\..*).*)'] };
