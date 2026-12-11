import assert from 'node:assert/strict';
import test from 'node:test';
import type pg from 'pg';
import { runMonthlyReports } from '../src/jobs/monthly-reports.js';

const agent={org_id:'org',user_id:'agent',full_name:'Fixture',email:'agent@example.invalid',brokerage_name:'Fixture Realty',
  mailing_address:'Fixture',handle:'sample-agent',state:null,warmup_day:null,delivered:100,complaints:0,bounces:0,every_months:1};
const consent={consents:[{channel:'email',basis:'express',date:'2020-01-01'}],withdrawals:[]};
const person={id:'contact',channel:'email',email:'home@example.invalid',first_name:'Test',created_at:new Date('2020-01-01'),
  property_id:'property',address:'Fixture Rd',low:'100',mid:'120',high:'140',as_of:'2026-12-10',comps:3,...consent};

function dbFixture() {
  let outcome = '', attempts=0;
  const db = {query:async(sql:string,values:unknown[] = [])=>{
    if(sql.includes('dispatch_interrupted')) return {rows:[]};
    if(sql.includes('from memberships m join users')) return {rows:[agent]};
    if(sql.includes('c.home_report_channel as channel')) return {rows:outcome==='unknown'||outcome==='accepted'?[]:[person]};
    if(sql.includes("org_has_feed($1,'vow'")) return {rows:[{ok:false}]};
    if(sql.includes('purchase_price as price') || sql.includes('o.purchase_price')) return {rows:[]};
    if(sql.includes('as withdrawals')) return {rows:[consent]};
    if(sql.includes('insert into reports_sent')) {attempts++; outcome='dispatching';return {rows:[{id:'report'}],rowCount:1};}
    if(sql.includes('record_api_usage')) return {rows:[]};
    if(sql.includes('with accepted as')) {outcome='accepted';return {rows:[],rowCount:1};}
    if(sql.includes('set delivery_state=$2')) { outcome=String(values[1]);return {rows:[],rowCount:1}; }
    throw new Error('Unexpected query in fixture: '+sql.slice(0,80));
  }};
  return {db:db as unknown as pg.Pool,get outcome(){return outcome;},get attempts(){return attempts;}};
}

test('periodic reports hold ambiguous receipts and may retry a definite rate-limit rejection',async()=>{
  const original=globalThis.fetch;
  const keys=['EMAIL_PROVIDER_API_KEY','AUTH_SECRET','APP_BASE_URL'] as const;
  const previous=keys.map(k=>process.env[k]);
  process.env.EMAIL_PROVIDER_API_KEY='test-only';
  process.env.AUTH_SECRET='fixture-test-only';
  process.env.APP_BASE_URL='https://example.invalid';
  try{
    const ambiguous=dbFixture();
    globalThis.fetch=async()=>new Response('{}',{status:503});
    assert.equal(await runMonthlyReports(ambiguous.db),0);
    assert.equal(ambiguous.outcome,'unknown');
    assert.equal(await runMonthlyReports(ambiguous.db),0);
    assert.equal(ambiguous.attempts,1);
    const recoverable=dbFixture();
    globalThis.fetch=async()=>new Response('{}',{status:429,headers:{'Retry-After':'90'}});
    assert.equal(await runMonthlyReports(recoverable.db),0);
    assert.equal(recoverable.outcome,'retryable');
    globalThis.fetch=async()=>new Response(JSON.stringify({ErrorCode:0,MessageID:'585af4b1-d0c6-44b8-8900-8ae3298eacda'}));
    assert.equal(await runMonthlyReports(recoverable.db),1);
    assert.equal(recoverable.outcome,'accepted');
    assert.equal(recoverable.attempts,2);
  } finally {
    globalThis.fetch=original;
    keys.forEach((k,i)=>{const v=previous[i];if(v===undefined)delete process.env[k];else process.env[k]=v;});
  }
});
