'use server';
/**
 * CSV import: read → plan (pure, @keyline/core) → save people + their CASL basis in one transaction.
 * Nothing is sent here. Values and the first report happen later, after the agent sees the summary.
 */
import { can, planImport, type ImportPlan } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;

export type ImportState =
  | { step: 'idle' }
  | { step: 'ask_day_first' }
  | { step: 'review'; added: number; addresses: number; dated: number; problems: ImportPlan['problems']; duplicatesInFile: number; dayFirst: 'yes' | 'no' | null; examples: { name: string; address: string | null }[] }
  | { step: 'done'; saved: number; skippedExisting: number; problems: ImportPlan['problems']; duplicatesInFile: number }
  | { step: 'error'; message: string };

export async function runImport(_prev: ImportState, form: FormData): Promise<ImportState> {
  const actor = await requireActor();
  if (!can(actor, 'people.import')) return { step: 'error', message: "You can't import people on this account." };

  let text = '';
  const file = form.get('file');
  if (file instanceof File) {
    if (file.size > MAX_BYTES) return { step: 'error', message: 'That file is over 5 MB. Split it and try again.' };
    if (!/\.(csv|txt)$/i.test(file.name)) return { step: 'error', message: 'Save the file as CSV first (Excel: File → Save as → CSV).' };
    text = await file.text();
  }
  if (!text.trim()) return { step: 'error', message: 'Choose a file to import.' };

  const dayFirstRaw = form.get('dayFirst');
  const dayFirst = dayFirstRaw === 'yes' ? true : dayFirstRaw === 'no' ? false : undefined;
  const plan = planImport(text, dayFirst === undefined ? {} : { dayFirst });
  if (plan.needsDayFirst && dayFirst === undefined) return { step: 'ask_day_first' };
  if (plan.ready.length > MAX_ROWS) return { step: 'error', message: `Up to ${MAX_ROWS} people per file.` };

  if (form.get('intent') !== 'save') return {
    step: 'review', added: plan.ready.length, addresses: plan.ready.filter(p=>p.address).length,
    dated: plan.ready.filter(p=>p.closingDate).length, duplicatesInFile: plan.duplicatesInFile,
    problems: plan.problems.map(({line, field, message})=>({line, field, message})),
    dayFirst: dayFirstRaw === 'yes' || dayFirstRaw === 'no' ? dayFirstRaw : null,
    examples: plan.ready.slice(0,4).map(p=>({name:[p.firstName,p.lastName].filter(Boolean).join(' ') || p.email || 'Client',address:p.address ?? null})),
  };
  if (!plan.ready.length) return { step: 'error', message: 'No rows can be imported. Check the file and try again.' };
  const recordTransactions = form.get('pastTransactions') === 'yes';

  const room = await withOrg(actor.orgId, async (tx) => {
    const r = (await tx.query<{ limit: number | null; used: string }>(
      `select (select home_limit from subscriptions where org_id = $1) as limit,
              (select count(*) from contacts where org_id = $1 and status = 'active') as used`, [actor.orgId])).rows[0]!;
    return (r.limit ?? 25) - Number(r.used);
  });
  if (plan.ready.length > room) return { step: 'error', message: `Your plan has room for ${Math.max(0, room)} more people. Upgrade in Me → Plan and billing, or import fewer.` };

  const owner = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;

  const { saved, skipped } = await withOrg(actor.orgId, async (tx) => {
    const imp = await tx.query<{ id: string }>(
      `insert into imports (org_id, source, status, column_map, day_first, stats) values ($1,'csv','done',$2,$3,$4) returning id`,
      [actor.orgId, JSON.stringify(plan.columns), dayFirst ?? null, JSON.stringify({ ready: plan.ready.length, problems: plan.problems.length })]);
    const importId = imp.rows[0]!.id;
    let saved = 0, skipped = 0;
    for (const p of plan.ready) {
      const c = await tx.query<{ id: string }>(
        `insert into contacts (org_id, assigned_user_id, first_name, last_name, email, mobile_e164, source)
         values ($1,$2,$3,$4,$5,$6,'csv')
         on conflict (org_id, email) where email is not null and status <> 'deleted' do nothing
         returning id`,
        [actor.orgId, owner, p.firstName ?? null, p.lastName ?? null, p.email ?? null, p.phone ?? null]);
      const id = c.rows[0]?.id;
      if (!id) { skipped++; continue; }
      saved++;
      if (recordTransactions && p.consentBasis && p.closingDate) {
        await tx.query(
          `insert into consents (org_id, contact_id, channel, basis, basis_date, evidence)
           values ($1,$2,'email',$3,$4,$5)`,
          [actor.orgId, id, p.consentBasis, p.closingDate,
           JSON.stringify({ source: 'csv_import', import_id: importId, line: p.line, recorded_by: actor.userId, purchase_price: p.purchasePrice ?? null })]);
      }
      if (p.address) {
        // Address → home → value happens in the worker (Google + board feed + comps).
        await tx.query(
          `insert into home_resolution_queue (org_id, contact_id, address_line, unit, city, province, postal_code, closing_date, purchase_price)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [actor.orgId, id, p.address, p.unit ?? null, p.city ?? null, p.province ?? null, p.postalCode ?? null, p.closingDate ?? null, p.purchasePrice ?? null]);
      }
    }
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'import.saved',$3)`,
      [actor.orgId, actor.userId, JSON.stringify({ import_id: importId, saved, skipped })]);
    return { saved, skipped };
  });

  return { step: 'done', saved, skippedExisting: skipped, problems: plan.problems, duplicatesInFile: plan.duplicatesInFile };
}
