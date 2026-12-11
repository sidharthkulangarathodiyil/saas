import { sampleHomeReportEmail } from '@/lib/sample-home-report-email';

/** Public fixture only. No delivery or provider call. */
export function GET() {
  const header = '<nav id="sample-email" aria-label="Sample report format" style="padding:12px;text-align:center;background:#fff;color:#235d49"><a href="/report-preview" style="color:#235d49">Web report</a> · <strong>Email sample</strong></nav>';
  const html = sampleHomeReportEmail().replace(/<body\b[^>]*>/i, (body) => body + header);
  return new Response(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
  } });
}
