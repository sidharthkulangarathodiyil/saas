'use server';

import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { loadReportWorkflow } from '@/lib/report-workflow-query';

function canManageReports(role: string) {
  return ['agent','team_lead','broker_of_record'].includes(role);
}

export async function setHomeReports(_previous: { message: string }, form: FormData) {
  const actor = await requireActor();
  const intent = form.get('intent');
  if (!canManageReports(actor.role) || (intent !== 'enable' && intent !== 'pause')) return { message: 'You cannot change report delivery.' };
  const enabled = intent === 'enable';
  if (enabled) {
    if (form.get('confirmed') !== 'yes') return { message: 'Review the report and confirm to enable delivery.' };
    const { settings, clients } = await loadReportWorkflow(actor);
    if (settings.demo || !settings.live || settings.pause || !clients.some(c => c.stage === 'ready')) {
      return { message: 'Delivery is not ready. Check the property connection and client list.' };
    }
  }
  await withOrg(actor.orgId,async tx=>{
    await tx.query(`insert into auto_report_settings(org_id,user_id,owners_home_report,enabled_at)
      values($1,$2,$3,case when $3 then now() end) on conflict(org_id,user_id) do update
      set owners_home_report=excluded.owners_home_report,enabled_at=excluded.enabled_at`,[actor.orgId,actor.userId,enabled]);
    await tx.query(`insert into audit_log(org_id,actor_user_id,action,target) values($1,$2,$3,$4)`,
      [actor.orgId,actor.userId,enabled?'reports.enabled':'reports.paused',JSON.stringify({workflow:'home_reports'})]);
  });
  revalidatePath('/consent');
  revalidatePath('/today');
  revalidatePath('/people/reports');
  return { message: enabled ? 'Automatic delivery is on.' : 'Automatic delivery paused.' };
}

export async function retryRejectedReport(form: FormData) {
  const actor=await requireActor();
  const id=form.get('report');
  if(!canManageReports(actor.role)||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)) return;
  await withOrg(actor.orgId,async tx=>{
    const changed=await tx.query(`update reports_sent r set delivery_state='retryable',next_attempt_at=now()
      from contacts c where r.id=$1 and r.org_id=$2 and r.delivery_state='rejected'
      and c.id=r.contact_id and c.org_id=r.org_id and c.assigned_user_id=$3 returning r.id`,[id,actor.orgId,actor.userId]);
    if(changed.rowCount) await tx.query(`insert into audit_log(org_id,actor_user_id,action,target)
      values($1,$2,'reports.retry_requested',$3)`,[actor.orgId,actor.userId,JSON.stringify({report:id})]);
  });
  revalidatePath('/consent');
  revalidatePath('/today');
  revalidatePath('/people/reports');
}

/** Reconcile only after the signed-in owner has checked the provider's own logs. */
export async function reconcileUnknownReport(form: FormData) {
  const actor=await requireActor();
  const id=form.get('report'), decision=form.get('outcome'), raw=form.get('receipt');
  const receipt=typeof raw==='string'?raw.trim():'';
  if(!canManageReports(actor.role)||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||
      form.get('providerChecked')!=='yes'||(decision!=='accepted'&&decision!=='not_accepted'))return;
  await withOrg(actor.orgId,async tx=>{
    const row=(await tx.query<{ contact_id:string; delivery_channel:'email'|'sms'; sent_at:Date }>(`select r.contact_id,r.delivery_channel,r.sent_at
      from reports_sent r join contacts c on c.id=r.contact_id and c.org_id=r.org_id
      where r.id=$1 and r.org_id=$2 and c.assigned_user_id=$3 and r.delivery_state in ('unknown','legacy_unknown')
      for update of r`,[id,actor.orgId,actor.userId])).rows[0];
    if(!row)return;
    if(decision==='accepted'){
      const valid=row.delivery_channel==='sms'?/^(SM|MM)[0-9a-f]{32}$/i.test(receipt):/^[0-9a-f-]{36}$/i.test(receipt);
      if(!valid)return;
      const previous=(await tx.query<{ id:string; contact_id:string; channel:string }>(`select id,contact_id,channel::text
        from messages where org_id=$1 and provider_message_id=$2 limit 1`,[actor.orgId,receipt])).rows[0];
      if(previous && (previous.contact_id!==row.contact_id || previous.channel!==row.delivery_channel))return;
      const mid=previous?.id ?? (await tx.query<{id:string}>(`insert into messages
        (org_id,contact_id,user_id,channel,direction,author,body,provider_message_id,status,created_at)
        values($1,$2,$3,$4,'outbound','system','Home report (provider verified)',$5,'sent',$6) returning id`,
        [actor.orgId,row.contact_id,actor.userId,row.delivery_channel,receipt,row.sent_at])).rows[0]!.id;
      await tx.query(`update reports_sent set delivery_state='accepted',message_id=$2,failure_code=null,next_attempt_at=null where id=$1`,[id,mid]);
    }else{
      await tx.query(`update reports_sent set delivery_state='retryable',next_attempt_at=now(),failure_code='confirmed_not_accepted' where id=$1`,[id]);
    }
    await tx.query(`insert into audit_log(org_id,actor_user_id,action,target)
      values($1,$2,'reports.delivery_reconciled',$3)`,[actor.orgId,actor.userId,JSON.stringify({report:id,decision})]);
  });
  revalidatePath('/consent');
  revalidatePath('/today');
  revalidatePath('/people/reports');
}
