import type { Actor } from '@keyline/core';
import { reportCandidateJoins, reportMatchState, usableReportEstimate, withOrg } from '@keyline/db';
import { reportStage, type ReportCandidate } from '@keyline/core';

export async function loadReportWorkflow(actor: Actor) {
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  return withOrg(actor.orgId, async (tx) => {
    const settings = (await tx.query<{ enabled: boolean; live: boolean; demo: boolean; pause: boolean; cadence: number; accepted: number }>(
      `select coalesce(s.owners_home_report and s.enabled_at is not null,false) as enabled,
          org_has_feed(o.id,'dla',$2) as live, o.is_demo as demo,
          coalesce(h.state::text='paused',false) as pause,
          coalesce(s.every_months,1) as cadence,
          (select count(*)::int from reports_sent r join contacts c on c.id=r.contact_id and c.org_id=r.org_id
           where r.org_id=o.id and c.assigned_user_id=$2 and r.kind='home' and r.delivery_state='accepted'
             and r.message_id is not null and r.sent_at>now()-interval '30 days') as accepted
        from organizations o left join auto_report_settings s on s.org_id=o.id and s.user_id=$2
        left join sending_health h on h.org_id=o.id and h.user_id=$2 where o.id=$1`, [actor.orgId,book])).rows[0]!;
    const rows = (await tx.query<ReportCandidate>(
      `select c.id, coalesce(nullif(concat_ws(' ',c.first_name,c.last_name),''),'Unnamed client') as name,
        p.address_line || coalesce(' Unit ' || p.unit,'') || ', ' || p.city as address,
        ${reportMatchState} as match, ${usableReportEstimate} as estimate,
        (report_home.possibly_moved is true or exists(select 1 from home_sold_events e
          where e.org_id=c.org_id and e.contact_id=c.id and e.next_step is null)) as moved,
        c.home_report_channel as channel,
        (case when c.home_report_channel='sms' then c.mobile_e164 ~ '^[+][1-9][0-9]{7,14}$'
         else nullif(trim(c.email::text),'') is not null end) as destination,
        exists(select 1 from homeowner_accounts h where h.org_id=c.org_id and h.contact_id=c.id
          and h.agent_user_id=$2 and h.status='approved') as approved,
        exists(select 1 from reports_sent r where r.org_id=c.org_id and r.contact_id=c.id and
          (r.delivery_state in ('unknown','rejected') or (r.delivery_state='legacy_unknown' and r.sent_at>now()-interval '90 days'))) as hold,
        (select json_agg(json_build_object('basis',s.basis,'channel',s.channel,'date',s.basis_date::text,'contractInEffect',s.contract_in_effect))
         from consents s where s.org_id=c.org_id and s.contact_id=c.id) as consents,
        (select json_agg(json_build_object('channel',w.channel,'date',w.requested_at::date::text))
         from consent_withdrawals w where w.org_id=c.org_id and w.contact_id=c.id) as withdrawals
      from contacts c ${reportCandidateJoins}
      where c.org_id=$1 and c.assigned_user_id=$2 and c.status='active' and c.merged_into is null
      order by c.last_name nulls last,c.first_name nulls last,c.id`, [actor.orgId,book])).rows;
    return { settings, clients: rows.map((r) => ({ ...r, stage: reportStage(r) })) };
  });
}
