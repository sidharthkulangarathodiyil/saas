/** Standalone output: the Docker image runs `node server.js` with no host-specific features. */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  transpilePackages: ['@keyline/core'],
};
export default nextConfig;
