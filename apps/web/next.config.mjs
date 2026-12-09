import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Standalone output: the Docker image runs `node server.js` with no host-specific features. */
const appDomain = process.env.APP_DOMAIN || 'listocrm.cloud';

const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  poweredByHeader: false,
  transpilePackages: ['@keyline/core'],
  serverExternalPackages: ['pg', '@keyline/db'],
  experimental: {
    serverActions: {
      allowedOrigins: [appDomain, `www.${appDomain}`, `https://${appDomain}`],
    },
  },
};
export default nextConfig;
