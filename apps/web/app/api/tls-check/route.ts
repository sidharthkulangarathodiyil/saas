// Caddy on-demand TLS "ask" endpoint. Caddy calls GET /api/tls-check?domain=<host> before issuing a certificate.
// 200 = allowed, anything else = refused. Without this check anyone could point a domain at us and burn our
// certificate rate limits. Only reachable from inside the Docker network (Caddy blocks it publicly).
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  // Only Caddy (inside Docker) should call this; external callers are blocked by the Caddyfile too.
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim();
  if (ip) return new Response('not found', { status: 404 });
  const domain = (new URL(req.url).searchParams.get('domain') ?? '').toLowerCase();
  if (!HOST_RE.test(domain) || domain.length > 253) return new Response('bad domain', { status: 400 });
  const base = (process.env.APP_DOMAIN ?? '').toLowerCase();
  if (base && (domain === base || domain.endsWith('.' + base))) return new Response('ok');
  const { rows } = await pool.query<{ ok: boolean }>('select domain_is_active($1) as ok', [domain]);
  return rows[0]?.ok ? new Response('ok') : new Response('not found', { status: 404 });
}
