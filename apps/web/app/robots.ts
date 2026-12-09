import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/today', '/contacts', '/people', '/me', '/broker', '/approvals', '/send', '/u/', '/p/', '/pass/', '/invite/', '/api/', '/staff-2fa'] }] };
}
