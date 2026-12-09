/**
 * Groups errors: same error type + normalised message + first app stack frame = one group.
 * IDs, numbers, emails and quoted values are stripped so "user 123 not found" and "user 456 not found" match.
 * Secrets and emails are scrubbed before anything is stored.
 */
import { createHash } from 'node:crypto';

const SECRET = /(bearer\s+[a-z0-9._-]+|sk_(live|test)_[a-z0-9]+|whsec_[a-z0-9]+|xox[a-z]-[a-z0-9-]+|(password|token|secret|key)=([^&\s]+))/gi;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

export function scrub(s: string): string {
  return s.replace(SECRET, (m) => {
    const kv = /^(password|token|secret|key)=/i.exec(m);
    if (kv) return `${kv[1]}=[redacted]`;              // keep the name, hide the value
    if (/^bearer/i.test(m)) return 'Bearer [redacted]';
    return '[redacted]';                                 // whole token is the secret
  }).replace(EMAIL, '[email]');
}

export function normaliseMessage(m: string): string {
  return scrub(m)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/"[^"]*"|'[^']*'/g, '<v>')
    .replace(/\b\d+(\.\d+)?\b/g, '<n>')
    .slice(0, 300);
}

export function firstAppFrame(stack: string | undefined): string {
  if (!stack) return '';
  const line = stack.split('\n').map((l) => l.trim()).find((l) => l.startsWith('at ') && !l.includes('node_modules') && !l.includes('node:'));
  return (line ?? '').replace(/:\d+:\d+\)?$/, '').replace(/^at /, '').slice(0, 300);
}

export function errorFingerprint(source: string, name: string, message: string, stack?: string): { fingerprint: string; where: string; message: string } {
  const where = firstAppFrame(stack);
  const norm = normaliseMessage(message);
  const fingerprint = createHash('sha1').update(`${source}|${name}|${norm}|${where}`).digest('hex').slice(0, 20);
  return { fingerprint, where, message: scrub(message).slice(0, 1000) };
}
