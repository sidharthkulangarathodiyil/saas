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

export const auth = betterAuth({
  appName: 'Keyline',
  baseURL: process.env.APP_BASE_URL,
  secret: process.env.AUTH_SECRET,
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
  rateLimit: { enabled: true, window: 60, max: 20 },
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
