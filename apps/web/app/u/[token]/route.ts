import { verifyUnsubToken } from '@keyline/core';
/**
 * Unsubscribe: GET shows a confirmation page; POST handles RFC 8058 one-click
 * (Gmail/Yahoo POST "List-Unsubscribe=One-Click" to the same URL).
 */
import { applyUnsubscribe } from '@/lib/unsubscribe';

import { rateLimit, tooMany } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!(await rateLimit('unsub', 60))) return tooMany();
  // Show a one-tap confirm, don't unsubscribe on GET: Outlook Safe Links and corporate scanners
  // pre-open every link in an email, which would silently unsubscribe real people.
  const { token } = await params;
  const valid = !!verifyUnsubToken(token, process.env.AUTH_SECRET ?? '');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Poppins,system-ui,sans-serif;color:#14121f;background:#fbfaff;padding:24px}
.box{max-width:420px;display:grid;gap:12px;text-align:center}h1{margin:0;font-size:26px;font-weight:600}p{margin:0;color:#5c5870}
button{min-height:56px;border:0;border-radius:16px;background:#d1006f;color:#fff;font:500 16px Poppins,system-ui,sans-serif;cursor:pointer;padding:0 28px}</style></head>
<body><div class="box">${valid
    ? `<h1>Stop these emails?</h1><p>One tap and you won't get them again.</p><form method="post"><input type="hidden" name="confirm" value="1"><button>Unsubscribe</button></form>`
    : `<h1>This link has expired</h1><p>Reply to any email and ask to be removed, and it will be done right away.</p>`}</div></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!(await rateLimit('unsub-post', 30))) return tooMany();
  const { token } = await params;
  const form = await req.formData().catch(() => null);
  const fromButton = form?.get('confirm') === '1';
  const r = await applyUnsubscribe(token, fromButton ? 'link' : 'one_click');
  if (!fromButton) return new Response(null, { status: r === 'ok' ? 200 : 400 }); // Gmail/Yahoo one-click
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribed</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Poppins,system-ui,sans-serif;color:#14121f;background:#fbfaff;padding:24px}
.box{max-width:420px;display:grid;gap:10px;text-align:center}h1{margin:0;font-size:26px;font-weight:600}p{margin:0;color:#5c5870}</style></head>
<body><div class="box"><h1>${r === 'ok' ? "You're unsubscribed" : 'This link has expired'}</h1><p>${r === 'ok' ? "You won't get these emails again." : 'Reply to any email and ask to be removed, and it will be done right away.'}</p></div></body></html>`;
  return new Response(html, { status: r === 'ok' ? 200 : 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
