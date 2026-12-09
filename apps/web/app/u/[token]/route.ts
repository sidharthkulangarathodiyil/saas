/**
 * Unsubscribe: GET shows a confirmation page; POST handles RFC 8058 one-click
 * (Gmail/Yahoo POST "List-Unsubscribe=One-Click" to the same URL).
 */
import { applyUnsubscribe } from '@/lib/unsubscribe';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await applyUnsubscribe(token, 'link');
  const title = r === 'ok' ? "You're unsubscribed" : 'This link has expired';
  const body =
    r === 'ok'
      ? "You won't get these emails again."
      : 'Reply to any email and ask to be removed, and it will be done right away.';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Poppins,system-ui,sans-serif;color:#14121f;background:#fbfaff;padding:24px}
.box{max-width:420px;display:grid;gap:10px;text-align:center}h1{margin:0;font-size:26px;font-weight:600}p{margin:0;color:#5c5870}</style></head>
<body><div class="box"><h1>${title}</h1><p>${body}</p></div></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await applyUnsubscribe(token, 'one_click');
  return new Response(null, { status: r === 'ok' ? 200 : 400 });
}
