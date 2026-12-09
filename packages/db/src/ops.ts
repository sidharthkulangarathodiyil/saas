/**
 * Error + API usage recording. Never throws: monitoring must not break the thing it monitors.
 */
import { errorFingerprint, scrub } from '@keyline/core';
import type pg from 'pg';
import { getPool } from './client.js';

type Source = 'web' | 'worker';

export async function recordError(err: unknown, source: Source, context: Record<string, unknown> = {}, db: pg.Pool = getPool()): Promise<void> {
  try {
    const e = err instanceof Error ? err : new Error(String(err));
    const f = errorFingerprint(source, e.name, e.message, e.stack);
    const ctx = JSON.parse(scrub(JSON.stringify(context)));
    await db.query('select record_error($1,$2,$3,$4,$5,$6,$7)', [f.fingerprint, source, e.name, f.message, f.where, scrub(e.stack ?? '').slice(0, 8000), ctx]);
  } catch (inner) {
    console.error('[recordError failed]', inner);
  }
}

/** Wrap an outside API call: times it, counts billable units, records failures, rethrows the original error. */
export async function trackApi<T>(provider: string, operation: string, units: number, fn: () => Promise<T>, db: pg.Pool = getPool()): Promise<T> {
  const t0 = Date.now();
  try {
    const out = await fn();
    void db.query('select record_api_usage($1,$2,$3,true,$4,null)', [provider, operation, units, Date.now() - t0]).catch(() => {});
    return out;
  } catch (e) {
    const msg = scrub(e instanceof Error ? e.message : String(e));
    void db.query('select record_api_usage($1,$2,$3,false,$4,$5)', [provider, operation, 0, Date.now() - t0, msg]).catch(() => {});
    throw e;
  }
}
