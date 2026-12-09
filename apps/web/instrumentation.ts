/** Next.js hook: every server-side error (pages, actions, route handlers) lands in the admin Errors page. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { checkEnv } = await import('./lib/env');
  checkEnv(); // throws in production if required settings are missing or unsafe
}

export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routeType: string },
) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // webpackIgnore: keep pg / @keyline/db out of the edge instrumentation graph.
  const { recordError } = await import(/* webpackIgnore: true */ '@keyline/db');
  await recordError(err, 'web', {
    path: request.path.split('?')[0],
    method: request.method,
    route: context.routeType,
  });
}
