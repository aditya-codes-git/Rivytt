import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,writeFileSync,renameSync,rmSync,mkdirSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { indexedSuggestions,approveContext,validateContext,citationSource } from '../desktop/context.mjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

const account={id:'one',generation:'v1'};
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'rivytt-u2-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}
test('held-out questions across opaque modules beyond the lexical scan', async t=>{
  const dir=fixture(t);
  const cases=[
    ['How do expired invitations get cleaned up?', 'purgeExpiredInvitations'],
    ['Which part validates a coupon before payment?', 'validateCoupon'],
    ['Where do we turn a receipt into a PDF?', 'renderReceiptPdf'],
    ['Who handles a bounced email notification?', 'onEmailBounce'],
    ['Where is a password reset link created?', 'createResetLink'],
    ['What retries a failed upload?', 'retryUpload'],
    ['How does the map display nearby stores?', 'displayStoreMap'],
    ['Which function sorts the leaderboard?', 'sortLeaderboard'],
    ['Where is the invoice currency formatted?', 'formatInvoiceCurrency'],
    ['How are shipping rates calculated?', 'calculateShippingRates']
  ];
  for(let i=0;i<100;i++)writeFileSync(join(dir,'item'+i+'.ts'),'export const displayOrder'+i+' = true;');
  for(const [i,[,symbol]] of cases.entries()){
    writeFileSync(join(dir,'unit'+i+'.ts'),'\n'.repeat(70)+'export function '+symbol+'() {}');
    writeFileSync(join(dir,'view'+i+'.ts'),"import {"+symbol+"} from './unit"+i+"';");
  }
  const ranks=[];
  for(const [i,[question,symbol]] of cases.entries()){
    const result=await indexedSuggestions(dir,question,[],account);
    const rank=result.ranges.findIndex(r=>r.path==='unit'+i+'.ts'&&r.text.includes(symbol))+1;
    ranks.push(rank);
    if(i<2)t.diagnostic(JSON.stringify([result.durationMs,result.indexStats]));
  }
  t.diagnostic('Ranks '+JSON.stringify(ranks));
  assert.ok(ranks.filter(r=>r>0&&r<=5).length>=9);
});

test('incremental edits, rename, deletion, imports, tests, isolation, cancellation',async t=>{
  const root=fixture(t),other=fixture(t);
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true});
  git('init','-q','-b','main');
  const put=(path,text)=>writeFileSync(join(root,path),text);
  put('a.js','export function orderValue(){}');
  put('view.js',"import {orderValue} from './a';");
  put('view.test.js','test("example",()=>{});');
  put('.rivyttignore','ignored.js');
  put('ignored.js','export function orderValueSecret(){}');
  put('.env','PRIVATE_MARKER');
  put('hidden.js','export function orderValuePrivate(){}');
  const run=(who=account)=>indexedSuggestions(root,'order value',['hidden.js'],who);
  const first=await run();
  assert.equal(first.indexStats.links,2);
  assert.equal(first.indexStats.tests,1);
  assert.equal(first.indexStats.parsed,3);
  assert.doesNotMatch(JSON.stringify(first),/Private|Secret|PRIVATE_MARKER/);
  assert.equal((await run()).indexStats.reused,3);
  put('a.js','export function otherValue(){}');
  assert.equal((await run()).indexStats.parsed,1);
  renameSync(join(root,'a.js'),join(root,'b.js'));
  assert.equal((await run()).indexStats.links,1);
  rmSync(join(root,'view.js'));
  assert.equal((await run()).indexStats.links,0);
  git('symbolic-ref','HEAD','refs/heads/other');
  assert.equal((await run()).indexStats.reused,0);
  assert.equal((await run({...account,generation:'v2'})).indexStats.reused,0);
  writeFileSync(join(other,'b.js'),'export function otherValue(){}');
  assert.equal((await indexedSuggestions(other,'value',['hidden.js'],{...account,generation:'v2'})).indexStats.reused,0);
  await assert.rejects(indexedSuggestions(other,'value',[],account,AbortSignal.abort()),/abort/i);
});

test('decision survives reopen, hides stale references and is forgotten durably',async t=>{
  const dir=fixture(t),root=join(dir,'project'),archive=join(dir,'history.json');
  mkdirSync(root);
  const file=join(root,'x.js');
  writeFileSync(file,'export const orderTotal=5;');
  const store=new Conversations(archive),row=store.create(root);
  const ranges=(await indexedSuggestions(root,'order total',[],account)).ranges;
  const profiles={one:{account:'a'},two:{account:'a'}};
  const open=conversations=>workspace({conversations,profiles:()=>profiles,operation:async m=>{
    if(m.action==='context-approve')return approveContext(root,m.input,m.recipient,m.revision);
    assert.equal(m.action,'context-current');
    try{validateContext(root,m.manifest,m.recipient);return true;}catch{return false;}
  }});
  const cmd={id:row.id,profile:'one',version:1};
  const state={...cmd,action:'context-state'};
  const approve=(revision,note)=>open(store)({...cmd,action:'context-approve',revision,selection:{ranges,note}});
  const view=await approve(0,'Currency is cents');
  assert.doesNotMatch(JSON.stringify(view),/Currency is cents/);
  await approve(1,'Use integer cents');
  const api=open(new Conversations(archive));
  assert.equal((await api(state)).decision,'Use integer cents');
  assert.equal((await api({...state,profile:'two'})).decision,undefined);
  const grant=row.contextGrant;
  const now=Date.now;
  try{Date.now=()=>grant.fact.expiresAt;assert.throws(()=>validateContext(root,grant,grant.recipient),/expired/);}finally{Date.now=now;}
  writeFileSync(file,'export const orderTotal=6;');
  assert.equal((await api(state)).stale,true);
  assert.equal((await api(state)).decision,undefined);
  assert.throws(()=>citationSource(root,grant,'S1'),/changed/);
  await api({id:row.id,version:1,action:'context-revoke'});
  assert.doesNotMatch(readFileSync(archive,'utf8'),/integer cents|Currency is cents/);
  assert.equal((await open(new Conversations(archive))(state)).approved,false);
});
