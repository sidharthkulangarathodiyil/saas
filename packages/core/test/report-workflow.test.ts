import test from 'node:test';
import assert from 'node:assert/strict';
import {reportStage, workflowNext, type ReportCandidate} from '../src/reports/workflow.js';

const row: ReportCandidate = {
  id:'1', name:'Fixture',address:'1 Broad St',match:'matched',estimate:true,moved:false,
  channel:'email',destination:true,approved:false,hold:false,
  consents:[{basis:'express',channel:'email',date:'2026-01-01'}],withdrawals:[],
};
const today='2026-12-11';
test('a match alone is not a report and the next step identifies the real blocker',()=>{
  assert.equal(reportStage({...row,match:'no_address'},today),'address');
  assert.equal(reportStage({...row,match:'searching'},today),'searching');
  assert.equal(reportStage({...row,match:'help'},today),'review');
  assert.equal(reportStage({...row,estimate:false},today),'estimate');
  assert.equal(reportStage({...row,moved:true},today),'moved');
  assert.equal(reportStage({...row,hold:true},today),'delivery');
  assert.equal(reportStage(row,today),'ready');
});
test('SMS requires express consent on that channel and approved homeowner access',()=>{
  assert.equal(reportStage({...row,channel:'sms'},today),'permission');
  const sms: ReportCandidate={...row,channel:'sms',consents:[{basis:'express',channel:'sms',date:'2026-01-01'}]};
  assert.equal(reportStage(sms,today),'mobile_access');
  assert.equal(reportStage({...sms,approved:true},today),'ready');
  assert.equal(reportStage({...sms,approved:true,withdrawals:[{channel:'sms',date:'2026-12-08'}]},today),'permission');
  assert.equal(reportStage({...row,destination:false},today),'permission');
});
test('the guided journey starts small, allows the first ready report before sorting the rest, and never activates demo',()=>{
  const base={total:2,ready:1,searching:1,enabled:false,live:true,demo:false,paused:false};
  assert.equal(workflowNext({...base,total:0}),'import');
  assert.equal(workflowNext({...base,live:false}),'data');
  assert.equal(workflowNext({...base,ready:0}),'waiting');
  assert.equal(workflowNext({...base,ready:0,searching:0}),'review');
  assert.equal(workflowNext(base),'activate');
  assert.equal(workflowNext({...base,demo:true}),'preview');
  assert.equal(workflowNext({...base,enabled:true,paused:true}),'delivery');
  assert.equal(workflowNext({...base,enabled:true}),'monitor');
});
