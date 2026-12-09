/**
 * Print-ready piece at real size with 0.125" bleed (door hanger 3.5×8.5", postcard 6×4"), as a standalone HTML page.
 * Open it and use "Save as PDF" (margins: none, scale: 100%). Brokerage name shown (TRESA/RECO).
 */
import QRCode from 'qrcode';
import { withOrg } from '@keyline/db';
import { getActor } from '@/lib/session';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await getActor();
  if (!a || !/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found', { status: 404 });
  const c = await withOrg(a.orgId, async (tx) => (await tx.query<{ kind: string; qr_token: string; agent: string; phone: string | null; brokerage: string | null; color: string | null }>(
    `select p.kind, p.qr_token, coalesce(u.full_name, u.email) as agent, u.phone_e164 as phone, o.brokerage_name as brokerage, o.brand_color as color
     from print_campaigns p join users u on u.id = p.user_id join organizations o on o.id = p.org_id where p.id = $1`, [id])).rows[0]);
  if (!c) return new Response('Not found', { status: 404 });
  const qr = await QRCode.toString(`${process.env.APP_BASE_URL}/q/${c.qr_token}`, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 });
  const hanger = c.kind === 'door_hanger';
  const W = hanger ? 3.75 : 6.25, H = hanger ? 8.75 : 4.25;
  const brand = /^#[0-9a-f]{6}$/i.test(c.color ?? '') ? c.color! : '#d1006f';
  const q = hanger ? 1.6 : 1.3;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Print</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet">
<style>@page{size:${W}in ${H}in;margin:0}body{margin:0;font-family:Poppins,Arial,sans-serif;color:#14121f}
.page{position:relative;width:${W}in;height:${H}in;overflow:hidden;background:#fff}
.glow{position:absolute;inset:0;background:radial-gradient(60% 40% at 30% ${hanger ? '30%' : '60%'},${brand}22,transparent)}
.safe{position:absolute;inset:.25in;display:flex;flex-direction:column;gap:.14in}
.qr{width:${q}in;height:${q}in;align-self:${hanger ? 'center' : 'flex-start'}}.qr svg{width:100%;height:100%}</style></head>
<body><div class="page"><div class="glow"></div><div class="safe">
${hanger ? '<div style="width:1.2in;height:1.2in;border-radius:50%;border:.06in solid #ddd;align-self:center;margin-top:.1in" title="Door hole (die cut)"></div>' : ''}
<div style="font-size:${hanger ? 22 : 20}pt;font-weight:600;line-height:1.15">What's your home worth today?</div>
<div style="font-size:10.5pt;line-height:1.35">Scan for a free estimate, updated every month. No calls unless you ask.</div>
<div class="qr">${qr}</div>
<div style="margin-top:auto;font-size:9pt;line-height:1.35"><strong>${esc(c.agent)}</strong>, REALTOR®${c.phone ? ' · ' + esc(c.phone) : ''}<br>${esc(c.brokerage ?? '')}<br>
<span style="font-size:7pt;color:#5c5870">Not intended to solicit properties currently listed for sale or buyers under contract.</span></div>
</div></div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
