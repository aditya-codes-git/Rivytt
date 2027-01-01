import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {controller,checkPreview,canSaveFolder} from '../desktop/delivery.cjs';
import {appFiles} from './bootstrap-fixture.mjs';
import {validateCommand} from '../desktop/commands.cjs';

function fixture(){
 const commit='1'.repeat(40);
 const row={id:'task',revision:1,draft:{directory:'private',plan:{tasks:[{id:'app'}]}},
   run:{path:join('private','run'),kind:'state',runId:'run'}};
 const packet={diff:'diff',task:'app',commit,packetHash:'a'.repeat(64)};
 const snapshot={git:{},state:'passed',tasks:[{id:'app',state:'passed'}]};
 const calls=[];
 const services={conversations:{save(){}},operation:async()=>({verified:true})};
 const c=controller({services,view:()=>({}),notify:()=>{},invoke:async cmd=>{calls.push(cmd);},
   runtime:async(_,path,payload)=>{
     if(!path)return snapshot;
     if(path.startsWith('/review/')&&!payload)return packet;
     calls.push({path,payload});
   }});
 c.begin(row,'id');
 return {c,row,calls,services,packet,snapshot,commit};
}

test('Full access permits scoped source additions and edits, but never deletes or edits sensitive configuration automatically',()=>{
 const draft=edit=>({folderDirectory:'private',plan:{tasks:[{edits:[edit]}]}});
 assert.equal(canSaveFolder(draft({path:'src/app.js',after:'const ready = true;'})),true);
 for(const edit of [
   {path:'app.js',after:null},{path:'package.json',after:'{}'},{path:'.github/tool.js',after:''},
   {path:'checks/app.test.mjs',after:'// altered'},
 ])assert.equal(canSaveFolder(draft(edit)),false);
});

test('stale draft and redacted review never advance',async()=>{
 for(const change of [f=>f.row.revision++,f=>f.packet.previewRedacted=true,f=>f.packet.receipt={verdict:'rejected'},f=>f.snapshot.git.cancelled=true,f=>f.snapshot.git.staleBase=true]){
   const f=fixture();change(f);await f.c.enqueue(f.row);
   assert.equal(f.row.delivery.state,'attention');assert.deepEqual(f.calls,[]);
 }
});
test('stop while verifying fences the review and cancels the scheduler',async()=>{
 const f=fixture();
 f.services.operation=async()=>{f.c.stop(f.row);return {verified:true};};
 await f.c.enqueue(f.row);
 assert.equal(f.row.delivery.state,'stopped');
 assert.deepEqual(f.calls.map(c=>c.path),['/control/cancel']);
});
test('never overrides a publication rejection',async()=>{
 const f=fixture();f.packet.receipt={verdict:'approved'};
 f.snapshot.git={approval:{last:{decision:'rejected'},commit:f.commit},candidate:f.commit,verdict:'passed'};
 await f.c.enqueue(f.row);assert.deepEqual(f.calls,[]);assert.equal(f.row.delivery.state,'attention');
});
test('recovery accepts only the bound publication and never applies existing projects',async()=>{
 for(const mismatch of [false,true]){
   const f=fixture();f.row.delivery.commit=f.commit;f.snapshot.git.verdict='passed';f.snapshot.git.published=mismatch?'other':f.commit;
   await Promise.all([f.c.enqueue(f.row),f.c.enqueue(f.row)]);
   assert.deepEqual(f.calls,[]);assert.equal(f.row.delivery.state,mismatch?'attention':'complete');
 }
});
test('mobile preview failure closes both windows and stops delivery',async()=>{
 const closed=[];
 const services={previewApp:async(files,attach,log,api,hidden,{width})=>{
   assert.ok(hidden);assert.equal(files['README.md'],undefined);
   return {webContents:{executeJavaScriptInIsolatedWorld:async()=>width>400},isDestroyed:()=>false,destroy:()=>closed.push(width)};
 }};
 await assert.rejects(checkPreview(services,Object.entries(appFiles).map(([path,after])=>({path,after}))),/390px/);
 assert.deepEqual(closed,[1100,390]);
});
test('renderer cannot supply private effects or substitute an authorization',()=>{
 const cmd={action:'finish-delivery',version:1,id:'task',revision:1};
 assert.throws(()=>validateCommand({...cmd,commit:'different'}));
 assert.throws(()=>validateCommand({...cmd,version:undefined}));
 assert.throws(()=>validateCommand({action:'delivery-decision',id:'task',version:1,nonce:'missing',decision:'once'}));
});
