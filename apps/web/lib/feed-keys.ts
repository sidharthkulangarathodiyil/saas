/**
 * PropTx access keys: encrypted at rest (AES-256-GCM). Key = FEED_KEY_SECRET (32+ chars), separate from AUTH_SECRET
 * so rotating sign-in secrets never breaks data feeds. Only staff (keyline_admin) and the worker touch these.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

function key(): Buffer {
  const s = process.env.FEED_KEY_SECRET;
  if (!s || s.length < 32) throw new Error('FEED_KEY_SECRET (32+ chars) is not set');
  return createHash('sha256').update(s).digest();
}
export function sealKey(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), body.toString('base64')].join('.');
}
export function openKey(sealed: string): string {
  const [v, iv, tag, body] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !body) throw new Error('bad sealed key');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(body, 'base64')), d.final()]).toString('utf8');
}

/** Proof that an agreement is live: the key can read one record from the PropTx RESO API. Never logs the key. */
export async function verifyKey(token: string): Promise<{ ok: boolean; error?: string }> {
  const base = process.env.PROPTX_API_BASE;
  if (!base) return { ok: false, error: 'PROPTX_API_BASE is not set' };
  try {
    const r = await fetch(`${base.replace(/\/$/, '')}/Property?$top=1&$select=ListingKey`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
    });
    if (r.ok) return { ok: true };
    return { ok: false, error: r.status === 401 || r.status === 403 ? 'PropTx rejected the key (not approved yet, or wrong key)' : `PropTx answered ${r.status}` };
  } catch (e) { return { ok: false, error: `Could not reach PropTx: ${(e as Error).message}` }; }
}
