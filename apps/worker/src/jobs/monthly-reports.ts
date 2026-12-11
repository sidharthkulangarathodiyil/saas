/** Periodic home reports require agent opt-in, a verified property/estimate and channel-specific consent. */
import type pg from 'pg';
import { loadReportExtras, reportCandidateJoins, verifiedReportMatch, usableReportEstimate } from '@keyline/db';
import { cemPermission, pickReport, renderHomeReport, reportSections, sendingHealth, signUnsubToken, toISODate, warmupCap, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { sendReportEmail, type ReportDeliveryOutcome } from './report-email.js';
import { smsReportConfig, sendReportSms } from './report-sms.js';

const PER_AGENT_PER_RUN = 500;
type Agent = { org_id:string; user_id:string; full_name:string; email:string; brokerage_name:string; mailing_address:string; handle:string|null;
  color:string|null; photo:string|null; phone:string|null; sign_off:string|null; every_months:number;
  state:string|null; warmup_day:number|null; delivered:number; complaints:number; bounces:number };
type Candidate = { id:string; first_name:string|null; email:string|null; mobile:string|null; channel:'email'|'sms'; created_at:Date;
  property_id:string; address:string; approved_homeowner:boolean; low:string; mid:string; high:string; as_of:string; comps:number|null; previous:string|null;
  last_at:Date|null; retry_period:string|null; every:number|null; consents:ConsentEvent[]|null; withdrawals:WithdrawalEvent[]|null };

export async function runMonthlyReports(db: pg.Pool): Promise<number> {
  const token = process.env.EMAIL_PROVIDER_API_KEY, secret = process.env.AUTH_SECRET, rawBase = process.env.APP_BASE_URL;
  const sms = smsReportConfig();
  if ((!token && !sms) || !secret || !rawBase) return 0;
  let base: string;
  try { const u=new URL(rawBase); if(u.protocol!=='https:' || u.username || u.password)return 0; base=u.origin; } catch { return 0; }
  const now = new Date();
  const today = toISODate(now);
  const monthLabel = now.toLocaleDateString('en-CA', { month: 'long', timeZone: 'America/Toronto' });

  // A crash or an ambiguous receipt must not cause a duplicate send.
  await db.query(`update reports_sent set delivery_state='unknown', failure_code='dispatch_interrupted'
    where delivery_state='dispatching' and coalesce(last_attempt_at,sent_at) < now() - interval '15 minutes'`);
  const agents = (await db.query<Agent>(
    `select m.org_id,m.user_id,coalesce(u.full_name,o.name) as full_name,u.email,o.brokerage_name,o.mailing_address,m.handle,
      coalesce(m.email_color,o.brand_color) as color,m.email_photo_url as photo,m.email_phone as phone,m.email_sign_off as sign_off,
      a.every_months,h.state::text,h.warmup_day,coalesce(h.delivered_7d,0) as delivered,
      coalesce(h.complaints_7d,0) as complaints,coalesce(h.hard_bounces_7d,0) as bounces
      from memberships m join users u on u.id=m.user_id join organizations o on o.id=m.org_id
      join auto_report_settings a on a.org_id=m.org_id and a.user_id=m.user_id
      left join sending_health h on h.org_id=m.org_id and h.user_id=m.user_id
      where m.keyline_role in ('agent','team_lead','broker_of_record') and o.suspended_at is null and o.is_demo is not true
        and a.owners_home_report and a.enabled_at is not null and org_has_feed(m.org_id,'dla',m.user_id)
        and not exists (select 1 from subscriptions sb where sb.org_id=m.org_id and sb.payment_failed_at < now()-interval '7 days')`)).rows;

  let sent = 0;
  for(const ag of agents){
    const health=sendingHealth({delivered:ag.delivered,complaints:ag.complaints,hardBounces:ag.bounces});
    if(health.state==='paused' || ag.state==='paused'){
      await db.query(`insert into sending_health(org_id,user_id,state,reason) values($1,$2,'paused',$3)
        on conflict(org_id,user_id) do update set state='paused',reason=coalesce(sending_health.reason,$3),updated_at=now()`,[ag.org_id,ag.user_id,health.reason??'paused']);
      continue;
    }
    const cap=ag.warmup_day!==null?warmupCap(ag.warmup_day,PER_AGENT_PER_RUN):PER_AGENT_PER_RUN;
    const people=(await db.query<Candidate>(`select c.id,c.first_name,c.email::text,c.mobile_e164 as mobile,c.home_report_channel as channel,
      c.created_at,c.report_every_months as every,p.id as property_id,
      exists(select 1 from homeowner_accounts h where h.org_id=c.org_id and h.contact_id=c.id and h.agent_user_id=$2 and h.status='approved') as approved_homeowner,p.address_line || coalesce(' Unit ' || p.unit,'') as address,
      report_value.low,report_value.mid,report_value.high,report_value.as_of::text,
      case when (report_value.inputs->>'compsUsed') ~ '^[0-9]{1,5}$' then (report_value.inputs->>'compsUsed')::int end as comps,
      (select v.mid from valuations v where v.property_id=p.id and v.as_of<report_value.as_of order by v.as_of desc,v.created_at desc limit 1) as previous,
      past.sent_at as last_at,retry.period::text as retry_period,
      (select json_agg(json_build_object('basis',s.basis,'channel',s.channel,'date',s.basis_date::text,'contractInEffect',s.contract_in_effect))
        from consents s where s.org_id=c.org_id and s.contact_id=c.id) as consents,
      (select json_agg(json_build_object('channel',w.channel,'date',w.requested_at::date::text))
        from consent_withdrawals w where w.org_id=c.org_id and w.contact_id=c.id) as withdrawals
      from contacts c ${reportCandidateJoins}
      left join lateral (select r.sent_at from reports_sent r where r.org_id=c.org_id and r.contact_id=c.id
        and r.delivery_state='accepted' and r.message_id is not null order by r.sent_at desc limit 1) past on true
      left join lateral (select r.period,r.next_attempt_at from reports_sent r where r.org_id=c.org_id and r.contact_id=c.id
        and r.delivery_state='retryable' order by r.period desc limit 1) retry on true
      where c.org_id=$1 and c.assigned_user_id=$2 and c.status='active' and c.merged_into is null
        and ((c.home_report_channel='email' and c.email is not null and $4)
          or (c.home_report_channel='sms' and c.mobile_e164 ~ '^[+][1-9][0-9]{7,14}$' and $5
             and exists(select 1 from homeowner_accounts h where h.org_id=c.org_id and h.contact_id=c.id
                         and h.agent_user_id=$2 and h.status='approved')))
        and ${verifiedReportMatch} and ${usableReportEstimate} and report_home.possibly_moved is not true
        and c.created_at <= now()-interval '24 hours'
        and (past.sent_at is null or past.sent_at <= now() - make_interval(days => 30 * coalesce(c.report_every_months,$6)))
        and (retry.next_attempt_at is null or retry.next_attempt_at<=now())
        and not exists(select 1 from reports_sent r where r.org_id=c.org_id and r.contact_id=c.id and
          (r.delivery_state in ('dispatching','unknown','rejected') or
            (r.delivery_state='legacy_unknown' and r.sent_at>now()-interval '90 days')))
        and not exists(select 1 from home_sold_events h where h.org_id=c.org_id and h.contact_id=c.id and h.next_step is null)
      order by past.sent_at nulls first,c.created_at,c.id limit $3`,
      [ag.org_id,ag.user_id,cap,!!token,!!sms,ag.every_months])).rows;

    for(const p of people){
      try{
        const permission=cemPermission(p.consents??[],p.withdrawals??[],p.channel,today);
        const canSend=permission.allowed && (p.channel !== 'sms' || permission.basis === 'express');
        if(pickReport({addedAt:p.created_at.toISOString(),canEmail:canSend,ownsHome:true,
          ...(p.last_at?{lastReportAt:p.last_at.toISOString()}:{})},
          {ownersHomeReport:true,viewedAreaReport:false,savedSearchAreaReport:false,everyMonths:p.every??ag.every_months},now).kind!=='home') continue;

        const mid=Number(p.mid), low=Number(p.low), high=Number(p.high);
        if(![mid,low,high].every(Number.isFinite) || low<=0 || mid<low || high<mid) continue;
        let email:ReturnType<typeof renderHomeReport>|null=null;
        let unsubUrl='';
        const signInUrl=!p.approved_homeowner && ag.handle && /^[a-z][a-z0-9-]{2,29}$/.test(ag.handle)
          ? `${base}/${ag.handle}` : `${base}/sign-in?next=%2Fhome`;
        if(p.channel==='email'){
          if(!token||!p.email) continue;
          // Enrichment and rendering precede the reservation so failures here can retry.
          const extras=await loadReportExtras(db,p.id,{orgId:ag.org_id,propertyId:p.property_id,canSeeBoard:await vowAllowed(db,ag,p.id)});
          const unsub=signUnsubToken({c:p.id,o:ag.org_id,ch:'email'},secret);
          unsubUrl=`${base}/u/${unsub}`;
          email=renderHomeReport({
            firstName:p.first_name??'there',agentName:ag.full_name,brokerageName:ag.brokerage_name??'',
            mailingAddress:ag.mailing_address,agentEmail:ag.email,address:p.address,
            value:{low,mid,high,basis:p.comps?`Uses ${p.comps} comparable home sales.`:'Automated home value estimate.'},
            valuationDate:p.as_of,changePct:p.previous&&Number(p.previous)>0?(mid-Number(p.previous))/Number(p.previous):null,
            areaStory:null,portalUrl:signInUrl,unsubscribeUrl:unsubUrl,prefsUrl:`${base}/p/${unsub}`,monthLabel,
            brandColor:ag.color,agentPhotoUrl:ag.photo,agentPhone:ag.phone,signOff:ag.sign_off,
            ...reportSections({firstName:p.first_name??'there',valueMid:mid,...extras},today),
          });
        }else if(!sms||!p.mobile) continue;

        const id=await reserve(db,ag,p,p.retry_period??today,today);
        if(!id) continue;
        const outcome=p.channel==='email' && email && token && p.email
          ? await sendReportEmail(db,token,{reportId:id,agentName:ag.full_name,agentEmail:ag.email,to:p.email,...email,unsubUrl})
          : sms&&p.mobile?await sendReportSms(sms,p.mobile):{status:'rejected',reason:'channel_not_configured'} as const;
        if(await saveOutcome(db,ag,p,id,outcome,email?.subject??'Monthly home report link by SMS')) sent++;
      } catch {
        // Never log raw addresses, tokens, bodies, or provider errors.
        console.error(JSON.stringify({job:'home-report',contact:p.id,error:'processing_failed'}));
      }
    }
  }
  return sent;
}

async function reserve(db: pg.Pool,ag: Agent,p: Candidate,period:string,today:string):Promise<string|undefined>{
  // The original date is retained for an explicit rate-limit retry. Verify that
  // settings, recipient and verified property have not changed while rendering.
  try{
    const current=(await db.query<{consents: ConsentEvent[]|null; withdrawals: WithdrawalEvent[]|null}>(
      `select (select json_agg(json_build_object('basis',s.basis,'channel',s.channel,'date',s.basis_date::text,'contractInEffect',s.contract_in_effect))
                 from consents s where s.org_id=$1 and s.contact_id=$2) as consents,
              (select json_agg(json_build_object('channel',w.channel,'date',w.requested_at::date::text))
                 from consent_withdrawals w where w.org_id=$1 and w.contact_id=$2) as withdrawals`,[ag.org_id,p.id])).rows[0];
    const permission=cemPermission(current?.consents??[],current?.withdrawals??[],p.channel,today);
    if (!permission.allowed || (p.channel==='sms' && permission.basis!=='express')) return undefined;
    const result=await db.query<{id:string}>(`insert into reports_sent(org_id,contact_id,kind,period,delivery_state,delivery_channel,last_attempt_at)
      select c.org_id,c.id,'home',$3,'dispatching',$4,now() from contacts c ${reportCandidateJoins}
      join auto_report_settings a on a.org_id=c.org_id and a.user_id=c.assigned_user_id
      where c.org_id=$1 and c.id=$2 and c.assigned_user_id=$5 and c.status='active' and c.merged_into is null
        and c.home_report_channel=$4 and (case when $4='email' then c.email::text else c.mobile_e164 end)=$6
        and a.owners_home_report and a.enabled_at is not null
        and ($4='email' or exists(select 1 from homeowner_accounts h where h.org_id=c.org_id and h.contact_id=c.id
                                  and h.agent_user_id=$5 and h.status='approved'))
        and p.id=$7 and ${verifiedReportMatch} and ${usableReportEstimate} and report_home.possibly_moved is not true
        and not exists(select 1 from home_sold_events h where h.org_id=c.org_id and h.contact_id=c.id and h.next_step is null)
        and not exists(select 1 from reports_sent prior where prior.org_id=c.org_id and prior.contact_id=c.id and
          (prior.delivery_state in ('dispatching','unknown','rejected') or
           (prior.delivery_state='legacy_unknown' and prior.sent_at>now()-interval '90 days') or
           (prior.delivery_state='accepted' and prior.sent_at > now()-make_interval(days=>30*coalesce(c.report_every_months,a.every_months)))))
      on conflict(contact_id,period) do update set delivery_state='dispatching', last_attempt_at=now(), delivery_channel=excluded.delivery_channel,
        failure_code=null,next_attempt_at=null
      where reports_sent.delivery_state='retryable' and reports_sent.next_attempt_at<=now()
      returning id`,[ag.org_id,p.id,period,p.channel,ag.user_id,p.channel==='email'?p.email:p.mobile,p.property_id]);
    return result.rows[0]?.id;
  }catch(e){if((e as {code?:string}).code==='23505')return undefined;throw e;}
}

async function saveOutcome(db:pg.Pool,ag:Agent,p:Candidate,id:string,o:ReportDeliveryOutcome,subject:string){
  if(o.status==='accepted'){
    // The message record and completion state commit atomically.
    await db.query(`with accepted as (
      insert into messages(org_id,contact_id,user_id,channel,direction,author,body,provider_message_id,status)
      select $1,$2,$3,$4,'outbound','system',$5,$6,'sent' from reports_sent
      where id=$7 and org_id=$1 and contact_id=$2 and delivery_state='dispatching'
      returning id
    )
    update reports_sent set message_id=accepted.id,delivery_state='accepted',sent_at=now(),failure_code=null
      from accepted where reports_sent.id=$7`,[ag.org_id,p.id,ag.user_id,p.channel,subject,o.providerMessageId,id]);
    return true;
  }
  const retry=o.status==='retryable'?Math.max(60, Math.min(86400,o.retryAfterSeconds??600)):null;
  await db.query(`update reports_sent set delivery_state=$2,failure_code=$3,
    next_attempt_at=case when $4::int is null then null else now()+make_interval(secs=>$4::int) end
    where id=$1 and org_id=$5 and contact_id=$6 and delivery_state='dispatching'`,[id,o.status,o.reason,retry,ag.org_id,p.id]);
  return false;
}

async function vowAllowed(db:pg.Pool,ag:Agent,contactId:string){
  return (await db.query<{ok:boolean}>(`select org_has_feed($1,'vow',$2) and exists(
    select 1 from homeowner_accounts h where h.org_id=$1 and h.agent_user_id=$2 and h.contact_id=$3
      and h.status='approved' and h.vow_terms_accepted_at>now()-interval '90 days') as ok`,[ag.org_id,ag.user_id,contactId])).rows[0]?.ok===true;
}
