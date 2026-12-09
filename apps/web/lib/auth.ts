/**
 * Sign-in for agents, brokers and homeowners. Better Auth runs inside our app (no outside auth vendor),
 * stores its sessions in our PostgreSQL, and gives us email + password, magic links and 2-step codes.
 *
 * Better Auth keeps its own tables (auth_user, auth_session, auth_account, auth_verification).
 * Our `users` table holds the Keyline profile; both share the same UUID.
 * Create the auth tables once with:  pnpm --filter @keyline/web exec better-auth migrate
 */
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { magicLink, twoFactor } from 'better-auth/plugins';
import { randomUUID } from 'node:crypto';
import { getPool } from '@keyline/db';
import { sendAuthEmail } from './mail';

const appOrigin = process.env.APP_BASE_URL?.replace(/\/$/, '') || '';
const wwwOrigin = process.env.APP_DOMAIN ? `https://www.${process.env.APP_DOMAIN}` : '';

export const auth = betterAuth({
  appName: 'Keyline',
  baseURL: process.env.APP_BASE_URL,
  secret: process.env.AUTH_SECRET,
  trustedOrigins: [appOrigin, wwwOrigin].filter(Boolean),
  database: getPool(),
  user: { modelName: 'auth_user' },
  session: {
    modelName: 'auth_session',
    expiresIn: 60 * 60 * 24 * 30,       // 30 days
    updateAge: 60 * 60 * 24,            // refresh once a day
  },
  account: { modelName: 'auth_account' },
  verification: { modelName: 'auth_verification' },
  advanced: {
    database: { generateId: () => randomUUID() },   // same id as our users row
    useSecureCookies: process.env.NODE_ENV === 'production',
    trustedProxyHeaders: true, // LiteSpeed terminates TLS; trust X-Forwarded-Host/Proto
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => sendAuthEmail(user.email, 'reset', url),
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => sendAuthEmail(user.email, 'verify', url),
  },
  rateLimit: {
    enabled: true, window: 60, max: 20,
    customRules: {
      '/sign-in/magic-link': { window: 300, max: 5 },   // stops email-bombing someone's inbox
      '/two-factor/verify-totp': { window: 300, max: 5 }, // stops guessing 6-digit codes
      '/two-factor/verify-backup-code': { window: 300, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Mirror every new sign-in identity into our users table (same id).
        after: async (user) => {
          await getPool().query(
            `insert into users (id, email, full_name) values ($1, $2, $3)
             on conflict (id) do update set email = excluded.email`,
            [user.id, user.email.toLowerCase(), user.name || null],
          );
        },
      },
    },
  },
  plugins: [
    magicLink({ sendMagicLink: async ({ email, url }) => sendAuthEmail(email, 'magic', url), expiresIn: 60 * 15 }),
    twoFactor({ issuer: 'Keyline' }),
    nextCookies(), // must be last
  ],
});

export type Session = typeof auth.$Infer.Session;
