/**
 * Keyline worker. Database-driven loops (no Redis needed for these): each loop claims work with
 * FOR UPDATE SKIP LOCKED, so running more than one worker is safe. BullMQ is kept for later
 * fan-out jobs (monthly reports, sending at a steady pace).
 */
import pg from 'pg';
import { recordError } from '@keyline/db';
import { runResolveHomes } from './jobs/resolve-homes.js';
import { runSyncFeeds } from './jobs/sync-feed.js';
import { runClientAlerts } from './jobs/client-alerts.js';
import { runMonthlyReports } from './jobs/monthly-reports.js';
import { runListingAlerts } from './jobs/listing-alerts.js';

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
let stopping = false;

function loop(name: string, everyMs: number, fn: () => Promise<number>) {
  const tick = async () => {
    if (stopping) return;
    try {
      const n = await fn();
      if (n) console.log(JSON.stringify({ job: name, processed: n, at: new Date().toISOString() }));
    } catch (e) {
      console.error(JSON.stringify({ job: name, error: e instanceof Error ? e.message : String(e) }));
      await recordError(e, 'worker', { job: name }, db);
    }
    setTimeout(tick, everyMs);
  };
  void tick();
}

loop('sync-feeds', 15 * 60_000, () => runSyncFeeds(db));
loop('resolve-homes', 30_000, () => runResolveHomes(db));
loop('client-alerts', 60_000, () => runClientAlerts(db));
loop('listing-alerts', 15 * 60_000, () => runListingAlerts(db));
// Reports go out from the 1st, a batch per agent every 10 minutes during the day (Toronto time).
loop('monthly-reports', 10 * 60_000, () => {
  const h = Number(new Date().toLocaleString('en-CA', { hour: '2-digit', hour12: false, timeZone: 'America/Toronto' }));
  return h >= 9 && h < 18 ? runMonthlyReports(db) : Promise.resolve(0);
});

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => { stopping = true; await db.end(); process.exit(0); });
}
console.log('keyline worker started');
