import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Standalone poweredByHeader: false,
  async headers() {
    const security = [
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://maps.googleapis.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https://maps.googleapis.com https://places.googleapis.com",
        "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
      ].join('; ') },
    ];
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/:path*', headers: security },
      ...['/admin/:path*', '/today/:path*', '/contacts/:path*', '/people/:path*', '/me/:path*', '/broker/:path*', '/approvals/:path*', '/send/:path*', '/u/:path*', '/p/:path*', '/pass/:path*', '/invite/:path*', '/staff-2fa'].map((source) => ({ source, headers: noindex })),
    ];
  },
  output: the Docker image runs `node server.js` with no host-specific features. */
const appDomain = process.env.APP_DOMAIN || 'listocrm.cloud';

const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
  transpilePackages: ['@keyline/core'],
  serverExternalPackages: ['pg', '@keyline/db'],
  experimental: {
    serverActions: {
      bodySizeLimit: '6mb',
      allowedOrigins: [appDomain, `www.${appDomain}`, `https://${appDomain}`],
    },
  },
};
export default nextConfig;
