/**
 * Invite link. Signed out → sign up/in first, then come back here. Signed in → accept and go to Today.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { acceptInvite, withoutOrg } from '@keyline/db';
import { auth } from '@/lib/auth';

const MESSAGES = {
  not_found: "This invite link isn't valid.",
  expired: 'This invite has expired. Ask for a new one.',
  used: 'This invite was already used.',
  email_mismatch: 'This invite was sent to a different email. Sign in with that email to accept it.',
} as const;

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`/sign-up?next=${encodeURIComponent(`/invite/${token}`)}`);

  const result = await withoutOrg((tx) => acceptInvite(token, session.user.id, session.user.email, tx));
  if (result.ok) redirect('/today');

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Poppins, system-ui, sans-serif', padding: 24 }}>
      <div style={{ maxWidth: 420, display: 'grid', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>Can't join yet</h1>
        <p style={{ margin: 0, color: '#5c5870' }}>{MESSAGES[result.reason]}</p>
        <a href="/today" style={{ color: '#6d3ff2', fontWeight: 500 }}>Go to Keyline</a>
      </div>
    </main>
  );
}
