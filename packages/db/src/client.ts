/**
 * Database access. The ONLY way app code touches tenant data is withOrg():
 * it opens a transaction, sets app.org_id for that transaction, and row-level
 * security does the rest. The app role (keyline_app) cannot bypass RLS.
 */
import pg from 'pg';

let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    // `next build` imports server modules to collect page data; the pool only connects on first query,
    // so allow building without a database. At runtime a missing URL is still an error (lib/env.ts).
    if (!url && process.env.NEXT_PHASE !== 'phase-production-build') throw new Error('DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
  }
  return pool;
}

export type Tx = pg.PoolClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withOrg<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(orgId)) throw new Error('withOrg: orgId must be a UUID');
  const client = await getPool().connect();
  try {
    await client.query('begin');
    // is_local = true: the setting ends with the transaction, so a pooled connection never leaks it.
    await client.query("select set_config('app.org_id', $1, true)", [orgId]);
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** For the few lookups that happen before we know the org (sign-in, invite tokens). Tables without RLS only. */
export async function withoutOrg<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
