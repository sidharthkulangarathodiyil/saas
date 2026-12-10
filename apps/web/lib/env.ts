/**
 * Startup check: the app refuses to boot in production with missing or unsafe settings,
 * instead of failing later on a customer's request.
 */
const REQUIRED = ['DATABASE_URL', 'AUTH_SECRET', 'APP_BASE_URL', 'APP_DOMAIN'] as const;
const FEATURES: Record<string, string[]> = {
  'Email (Postmark)': ['EMAIL_PROVIDER_API_KEY', 'EMAIL_WEBHOOK_BASIC'],
  'Billing (Stripe)': ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_SOLO'],
  'Texts (Twilio)': ['SMS_PROVIDER_API_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_MESSAGING_SERVICE_SID'],
  'Maps (Google)': ['GOOGLE_MAPS_API_KEY'],
  'Staff admin': ['ADMIN_DATABASE_URL'],
  'TREB data keys': ['FEED_KEY_SECRET', 'PROPTX_API_BASE'],
};

export function checkEnv(): { missingFeatures: string[] } {
  const prod = process.env.NODE_ENV === 'production';
  const problems: string[] = [];
  for (const k of REQUIRED) if (!process.env[k]) problems.push(`${k} is not set`);
  const secret = process.env.AUTH_SECRET ?? '';
  if (secret && secret.length < 32) problems.push('AUTH_SECRET must be at least 32 characters');
  const base = process.env.APP_BASE_URL ?? '';
  if (prod && base && !base.startsWith('https://')) problems.push('APP_BASE_URL must start with https:// in production');
  if (prod && /\b(localhost|127\.0\.0\.1)\b/.test(base)) problems.push('APP_BASE_URL points at localhost in production');
  if (prod && /:(password|postgres)@/i.test(process.env.DATABASE_URL ?? '')) problems.push('DATABASE_URL uses a default password');

  const missingFeatures = Object.entries(FEATURES).filter(([, keys]) => keys.some((k) => !process.env[k])).map(([name]) => name);
  if (missingFeatures.length) console.warn(`[keyline] Not configured yet (these features stay off): ${missingFeatures.join(', ')}`);
  if (problems.length) {
    const msg = `[keyline] Configuration problems:\n - ${problems.join('\n - ')}`;
    if (prod) throw new Error(msg);
    console.warn(msg);
  }
  return { missingFeatures };
}
