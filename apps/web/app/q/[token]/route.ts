// QR scan from a door hanger or postcard: count it, then open the agent's page tagged with the drop.
import { getPool } from '@keyline/db';
import { rateLimit, tooMany } from '@/lib/rate-limit';

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!(await rateLimit('qr', 30))) return tooMany();
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return new Response('Not found', { status: 404 });
  const h = (await getPool().query<{ h: string | null }>('select record_qr_scan($1) as h', [token])).rows[0]?.h;
  return Response.redirect(new URL(h ? `/${h}?src=qr&c=${token}` : '/', req.url), 302);
}
