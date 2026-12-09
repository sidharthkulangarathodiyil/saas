/** Unsubscribe link from an email footer. One tap, no sign-in, works for 400 days. */
import { applyUnsubscribe } from '@/lib/unsubscribe';

export const dynamic = 'force-dynamic';

export default async function Unsubscribe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await applyUnsubscribe(token, 'link');
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', padding: 24 }}>
      <div style={{ maxWidth: 420, display: 'grid', gap: 10, textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>{r === 'ok' ? "You're unsubscribed" : 'This link has expired'}</h1>
        <p style={{ margin: 0, color: '#5c5870' }}>{r === 'ok' ? "You won't get these emails again." : 'Reply to any email and ask to be removed, and it will be done right away.'}</p>
      </div>
    </main>
  );
}
