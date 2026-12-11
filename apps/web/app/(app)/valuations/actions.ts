'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { firstValue, nearbySales, revalue, type Comp, type Subject } from '@/lib/valuation';

const SubjectIn = z.object({
  propertyType: z.enum(['detached', 'semi', 'town', 'condo_apt', 'other']),
  beds: z.coerce.number().int().min(0).max(20).nullable(),
  baths: z.coerce.number().min(0).max(20).nullable(),
  sqft: z.coerce.number().int().min(200).max(20000).nullable(),
  yearBuilt: z.coerce.number().int().min(1800).max(2100).nullable(),
  parking: z.coerce.number().int().min(0).max(20).nullable(),
});
const CreateIn = z.object({
  contactId: z.string().uuid().nullable(),
  propertyId: z.string().uuid().nullable(),
  addressLine: z.string().min(3).max(200),
  unit: z.string().max(20).nullable(),
  city: z.string().min(1).max(100),
  postalCode: z.string().max(10).nullable(),
  lat: z.number().min(41).max(84),
  lng: z.number().min(-142).max(-52),
  subject: SubjectIn,
});
export type CreateInput = z.infer<typeof CreateIn>;
export type CreateResult = { id: string } | { error: string };

const streetOf = (line: string) => line.replace(/^\s*\d+[a-z]?\s+/i, '').trim() || null;

/** Work out the value and save the report. Returns its id for the result screen. */
export async function createValuation(input: CreateInput): Promise<CreateResult> {
  const actor = await requireActor();
  const p = CreateIn.safeParse(input);
  if (!p.success) return { error: 'Some details are missing or look wrong. Check the home details and try again.' };
  const d = p.data;
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const subject: Subject = { ...d.subject, streetName: streetOf(d.addressLine) };
  return withOrg(actor.orgId, async (tx) => {
    if (d.contactId) {
      const ok = (await tx.query('select 1 from contacts where id = $1 and assigned_user_id = $2', [d.contactId, book])).rowCount;
      if (!ok) return { error: 'That client is not in your book.' };
    }
    const rows = await nearbySales(tx, actor.orgId, book, d.lat, d.lng);
    const w = firstValue(subject, d.lat, d.lng, rows);
    const r = await tx.query<{ id: string }>(
      `insert into valuation_reports (org_id, user_id, contact_id, property_id, address_line, unit, city, postal_code, latitude, longitude, subject, comps, low, mid, high, confidence, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
      [actor.orgId, actor.userId, d.contactId, d.propertyId, d.addressLine, d.unit, d.city, d.postalCode, d.lat, d.lng, JSON.stringify(subject),
       JSON.stringify(w?.comps ?? []), w?.low ?? null, w?.mid ?? null, w?.high ?? null, w?.confidence ?? null, w ? 'ready' : 'no_comps']);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'valuation.created',$3)`,
      [actor.orgId, actor.userId, JSON.stringify({ id: r.rows[0]!.id, contactId: d.contactId, comps: w?.comps.filter((c) => c.selected).length ?? 0 })]);
    return { id: r.rows[0]!.id };
  });
}

interface ReportRow { id: string; subject: Subject; comps: Comp[]; latitude: string; longitude: string }
async function load(id: string) {
  const actor = await requireActor();
  if (!z.string().uuid().safeParse(id).success) throw new Error('bad id');
  return { actor };
}

/** Add or remove one comparable. The value isn't changed until the agent recalculates (or keeps it). */
export async function toggleComp(id: string, listingId: string, selected: boolean): Promise<void> {
  const { actor } = await load(id);
  await withOrg(actor.orgId, async (tx) => {
    const r = (await tx.query<ReportRow>('select id, subject, comps, latitude, longitude from valuation_reports where id = $1 for update', [id])).rows[0];
    if (!r) return;
    const comps = r.comps.map((c) => c.listingId === listingId ? { ...c, selected, by: selected && !c.counted ? 'agent' as const : c.by } : c);
    await tx.query('update valuation_reports set comps = $2, stale = true, updated_at = now() where id = $1', [id, JSON.stringify(comps)]);
  });
  revalidatePath(`/valuations/${id}`);
}

/** Work the value out again from the comparables now selected. */
export async function recalculate(id: string): Promise<void> {
  const { actor } = await load(id);
  await withOrg(actor.orgId, async (tx) => {
    const r = (await tx.query<ReportRow>('select id, subject, comps, latitude, longitude from valuation_reports where id = $1 for update', [id])).rows[0];
    if (!r) return;
    const w = revalue(r.subject, Number(r.latitude), Number(r.longitude), r.comps);
    await tx.query(
      `update valuation_reports set comps = $2, low = $3, mid = $4, high = $5, confidence = $6, status = $7, stale = false, updated_at = now() where id = $1`,
      [id, JSON.stringify(w?.comps ?? r.comps), w?.low ?? null, w?.mid ?? null, w?.high ?? null, w?.confidence ?? null, w ? 'ready' : 'no_comps']);
  });
  revalidatePath(`/valuations/${id}`);
}

/** Keep the value as it is, even though the comparables changed. */
export async function keepValue(id: string): Promise<void> {
  const { actor } = await load(id);
  await withOrg(actor.orgId, (tx) => tx.query('update valuation_reports set stale = false, updated_at = now() where id = $1', [id]));
  revalidatePath(`/valuations/${id}`);
}

export type Found = { addressLine: string; unit: string | null; city: string; postalCode: string | null; lat: number; lng: number };
/** Find an address that isn't one of the agent's clients' homes (Google geocoding, Canada only). */
export async function lookupAddress(q: string): Promise<{ results: Found[] } | { error: string }> {
  await requireActor();
  const query = q.trim().slice(0, 200);
  if (query.length < 5) return { results: [] };
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return { error: 'Address search isn’t switched on yet. Pick one of your clients’ homes for now.' };
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', query); url.searchParams.set('components', 'country:CA'); url.searchParams.set('key', key);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return { error: 'Address search is not responding. Try again in a minute.' };
  const body = (await res.json()) as { results?: { geometry: { location: { lat: number; lng: number } }; address_components: { long_name: string; short_name: string; types: string[] }[] }[] };
  const results = (body.results ?? []).slice(0, 5).flatMap((r) => {
    const get = (t: string, short = false) => r.address_components.find((c) => c.types.includes(t))?.[short ? 'short_name' : 'long_name'] ?? '';
    const line = [get('street_number'), get('route')].filter(Boolean).join(' ');
    if (!line) return [];
    return [{ addressLine: line, unit: get('subpremise') || null, city: get('locality') || get('sublocality') || get('administrative_area_level_3'),
      postalCode: get('postal_code') || null, lat: r.geometry.location.lat, lng: r.geometry.location.lng }];
  });
  return { results };
}
