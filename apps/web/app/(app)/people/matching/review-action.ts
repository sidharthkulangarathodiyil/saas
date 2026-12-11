'use server';

import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { isContactUuid, loadContactAccess } from '@/lib/contact-access';

/** Confirm the exact address the agent has independently checked; never guess between active homes. */
export async function confirmReportHome(form: FormData) {
  const actor=await requireActor();
  const contactId=form.get('contactId'), propertyId=form.get('propertyId'), queueId=form.get('queueId');
  if(typeof contactId!=='string'||typeof propertyId!=='string'||typeof queueId!=='string'||
     ![contactId,propertyId,queueId].every(isContactUuid)||form.get('checked')!=='yes') return {ok:false};
  const confirmed=await withOrg(actor.orgId,async tx=>{
    if(!await loadContactAccess(tx,actor,contactId,'people.write','update'))return false;
    const r=await tx.query(`update home_resolution_queue q set status='done',
      result=jsonb_set(q.result,'{status}','"agent_verified"'::jsonb,true),updated_at=now()
      where q.id=$1 and q.org_id=$2 and q.contact_id=$3 and q.status in ('needs_review','done')
       and q.result->>'propertyId'=$4
       and q.id=(select current_q.id from home_resolution_queue current_q where current_q.org_id=$2 and current_q.contact_id=$3 order by current_q.created_at desc,current_q.id desc limit 1)
       and exists(select 1 from ownerships o where o.org_id=$2 and o.contact_id=$3 and o.property_id::text=$4 and o.ended_at is null)
       and 1=(select count(*) from ownerships o where o.org_id=$2 and o.contact_id=$3 and o.ended_at is null)
      returning q.id`, [queueId,actor.orgId,contactId,propertyId]);
    if(r.rowCount)await tx.query(`insert into audit_log(org_id,actor_user_id,action,target)
      values($1,$2,'home.match_confirmed',$3)`,[actor.orgId,actor.userId,JSON.stringify({contactId,propertyId,queueId})]);
    return !!r.rowCount;
  });
  revalidatePath('/people/matching');
  revalidatePath('/today');
  revalidatePath(`/contacts/${contactId}`);
  return {ok:confirmed};
}

/** Fill a missing address or correct a failed lookup. Never overwrite a linked home. */
export async function submitMissingAddress(form: FormData) {
  const actor = await requireActor();
  const id = form.get('contactId');
  if (!isContactUuid(id)) return { ok:false };
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const address = read('address'), unit = read('unit'), city = read('city'), postal = read('postal').toUpperCase().replace(/\s+/g,'');
  if (address.length < 5 || address.length > 150 || unit.length > 25 || city.length < 2 || city.length > 80
    || !/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(postal)) return {ok:false};
  const added = await withOrg(actor.orgId, async tx => {
    const scope=await loadContactAccess(tx,actor,id,'people.write','update');
    if (scope?.status!=='active' || scope.ownerUserId !== (actor.role === 'assistant' ? actor.worksForUserId : actor.userId)) return false;
    const r=await tx.query(`insert into home_resolution_queue (org_id,contact_id,address_line,unit,city,province,postal_code)
      select $1,$2,$3,$4,$5,$6,$7 where
      exists(select 1 from contacts c where c.org_id=$1 and c.id=$2 and c.merged_into is null) and
      not exists(select 1 from ownerships o where o.org_id=$1 and o.contact_id=$2 and o.ended_at is null) and
      not exists(select 1 from home_resolution_queue q where q.org_id=$1 and q.contact_id=$2 and q.status='pending')
      returning id`,[actor.orgId,id,address,unit||null,city,postal.startsWith('K')||postal.startsWith('L')||postal.startsWith('M')||postal.startsWith('N')||postal.startsWith('P')?'ON':null,postal.slice(0,3)+' '+postal.slice(3)]);
    if(r.rowCount) await tx.query(`insert into audit_log(org_id,actor_user_id,action,target) values($1,$2,'home.address_queued',$3)`,
      [actor.orgId,actor.userId,JSON.stringify({contactId:id})]);
    return !!r.rowCount;
  });
  revalidatePath('/people/reports');
  return {ok:added};
}
