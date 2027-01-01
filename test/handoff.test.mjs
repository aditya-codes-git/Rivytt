import assert from 'node:assert/strict';
import test from 'node:test';
import {safeText} from '../src/security.ts';
import handoffs from '../desktop/handoff.cjs';
import goals from '../desktop/goals.cjs';

const recipient={id:'codex',generation:'codex-account'};
const original={id:'google',generation:'google-account'};
const profiles={codex:{account:'fixture-a'},google:{provider:'antigravity',account:'fixture-b'}};
const identify=id=>id==='codex'?recipient:original;
const info={root:'fixture',kind:'folder',base:'revision',empty:true,dirty:false,checks:[]};
const request={action:'goal-submit',deliver:true,permissionMode:'full',policy:'auto',lead:'codex',text:'Go ahead and build what we agreed on.',requestId:'build'};

function conversation(){
  const row={id:'chat',project:'fixture',selection:{readPaths:[],writePaths:[],newPaths:[],checks:[]},messages:[]};
  const prior={recipientId:original.id,recipientGeneration:original.generation};
  row.messages.push(
    {id:'request',role:'user',text:'Use HTML and keep recipe favorites offline.',handoffOrigin:handoffs.discussionKey(row),handoffIntent:'ask',...prior},
    {id:'reply',role:'assistant',status:'complete',text:'PRIVATE_CANARY from an old file.',...prior},
  );
  return row;
}

test('handoff keeps exact user requirements and excludes provider text, older scopes and restored chats',()=>{
  const row=conversation();
  const result=handoffs.prepareHandoff(row,recipient,'change',request.text,safeText);
  assert.deepEqual(result.items,[{id:'request',text:'Use HTML and keep recipe favorites offline.'}]);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_CANARY/);
  assert.deepEqual(handoffs.prepareHandoff(row,original,'change','Build it.',safeText).items,result.items);
  assert.equal(handoffs.reference.test('Build this app in plain HTML.'),false);
  assert.notEqual(result.digest,handoffs.prepareHandoff(row,{...recipient,generation:'other'},'change',request.text,safeText).digest);
  for(const changed of [{id:'restored'},{project:'other'},{contextRevision:1},{threadEpoch:'reset'},{contextExcluded:['private.txt']},{localOnly:true}]){
    assert.equal(handoffs.prepareHandoff({...row,...changed},recipient,'change',request.text,safeText),null);
  }
  assert.equal(handoffs.prepareHandoff({ ...row,messages:row.messages.slice(0,1) },recipient,'change',request.text,safeText),null);
});

test('Full access still requires new handoff consent and rechecks it before dispatch',async()=>{
  for(const mode of ['cancel','stale','workspace','account','approve','reuse']){
    const row=conversation(),decisions=[],reservations=[];
    let accounts=profiles,workspace=info;
    const controller=goals.coordinator({profiles:()=>accounts,operation:async()=>workspace,core:{goal:async input=>{
      if(input.op==='goal-rule')return mode==='reuse';
      if(input.op==='goal-reserve'){reservations.push(input);return 'new';}
    }},askInChat:async(_,title,details)=>{
      decisions.push(details);
      assert.match(title,/Share earlier requirements/);
      assert.doesNotMatch(details,/PRIVATE_CANARY/);
      if(mode==='stale')row.contextRevision=1;
      if(mode==='workspace')workspace={...info,base:'changed'};
      if(mode==='account')accounts={google:profiles.google};
      return mode==='cancel'?'cancel':'once';
    }},identify);
    let dispatched=0;
    const run=()=>controller(row,request,async(input,goal)=>{
      dispatched++;
      assert.equal(input.mode,'build');
      assert.equal(input.text,request.text);
      assert.equal(goal.handoff.binding,handoffs.binding(info));
      return {turn:{id:input.requestId,status:'complete'}};
    });
    if(mode==='stale'||mode==='account')await assert.rejects(run,/changed/i);
    else if(mode==='workspace')assert.match((await run()).reason,/project changed/i);
    else await run();
    assert.equal(dispatched,['approve','reuse'].includes(mode)?1:0);
    assert.equal(reservations.length,dispatched);
    assert.equal(decisions.length,mode==='reuse'?0:1);
  }
});
