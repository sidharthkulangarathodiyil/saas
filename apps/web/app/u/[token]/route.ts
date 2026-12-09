// RFC 8058 one-click unsubscribe: Gmail/Yahoo POST here with "List-Unsubscribe=One-Click".
import { applyUnsubscribe } from '@/lib/unsubscribe';

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await applyUnsubscribe(token, 'one_click');
  return new Response(null, { status: r === 'ok' ? 200 : 400 });
}
