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
