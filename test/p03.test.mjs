import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,linkSync,symlinkSync,utimesSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {fork,execFileSync} from 'node:child_process';
import {contextIndex,suggestRanges,previewRange,approveContext,validateContext,citationSource} from '../desktop/context.mjs';
import historyPacket from '../desktop/context-history.cjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';
import {inspectProject,executionContextGrant,validateExecutionContext} from '../desktop/project.mjs';
const recipient={id:'fixture',name:'Fixture account',generation:'fixture-generation'};
function fixture(){
 const root=mkdtempSync(resolve('.desktop/p03/fixture-')),project=join(root,'project');mkdirSync(project);
 const lines=Array.from({length:1800},(_,i)=>'// ordinary line '+i+' '.repeat(20));lines[1499]='export function validation(input) { return input.length > 0; }';
 writeFileSync(join(project,'validation.js'),lines.join('\n'));writeFileSync(join(project,'validation.test.js'),'// validation test\n');
 writeFileSync(join(project,'innocent.js'),'const password="dummy-secret-not-for-model";');writeFileSync(join(project,'.env'),'TOKEN=never-send');writeFileSync(join(project,'.gitignore'),'ignored.js\n');writeFileSync(join(project,'ignored.js'),'ignored secret content');
 return {root,project};
}
function operation(message){return new Promise((resolve,reject)=>{const child=fork(resolvePath('desktop/operation.mjs'),[],{execArgv:[],windowsHide:true,stdio:['ignore','ignore','pipe','ipc']});const timer=setTimeout(()=>{child.kill();reject(Error('Operation deadline'));},30000);child.once('error',reject);child.once('message',reply=>{clearTimeout(timer);reply.error?reject(Error(reply.error)):resolve(reply.result);});child.send(message);});}
const resolvePath=path=>resolve(path);
test('metadata, bounded suggestions, exclusions, links and canonical paths protect source selection',()=>{
 const {root,project}=fixture(),index=contextIndex(project);
 assert.ok(index.files.some(file=>file.path==='validation.js'));assert.ok(!index.files.some(file=>['.env','ignored.js'].includes(file.path)));
 const suggested=suggestRanges(project,'where validation happens');assert.ok(suggested.ranges.some(range=>range.path==='validation.js'&&range.startLine<=1500&&range.endLine>=1500));assert.ok(!suggested.ranges.some(range=>range.path==='innocent.js'));
 assert.throws(()=>previewRange(project,{path:'VALIDATION.js',startLine:1,endLine:2}),/spelling/);
 assert.throws(()=>previewRange(project,{path:'../outside',startLine:1,endLine:2}));
 assert.throws(()=>previewRange(project,{path:'innocent.js',startLine:1,endLine:1}),/Credential/);
 assert.equal(contextIndex(project,['validation.js']).files.some(file=>file.path==='validation.js'),false);
 writeFileSync(join(root,'outside.txt'),'outside body');linkSync(join(root,'outside.txt'),join(project,'linked.txt'));
 mkdirSync(join(root,'outside-dir'));symlinkSync(join(root,'outside-dir'),join(project,'junction'),process.platform==='win32'?'junction':'dir');
 assert.ok(!contextIndex(project).files.some(file=>file.path==='linked.txt'||file.path.startsWith('junction/')));
 mkdirSync(join(project,'nested'));writeFileSync(join(project,'.gitignore'),'ignored.js\n*.log\n');writeFileSync(join(project,'nested/.gitignore'),'!safe.log\n');writeFileSync(join(project,'nested/safe.log'),'safe');writeFileSync(join(project,'nested/blocked.log'),'blocked');
 const nested=contextIndex(project);assert.ok(nested.files.some(file=>file.path==='nested/safe.log'));assert.ok(!nested.files.some(file=>file.path==='nested/blocked.log'));
});
test('hash approvals bind ranges, account, ignores, budget and safe citation lookup',()=>{
 const {project}=fixture(),range=previewRange(project,{path:'validation.js',startLine:1495,endLine:1505});
 const grant=approveContext(project,{ranges:[range],excluded:[],note:'Investigate validation only.'},recipient,1);
 assert.equal(validateContext(project,grant,recipient).sources[0].text,range.text);
 assert.equal(citationSource(project,grant,'S1').startLine,1495);assert.throws(()=>citationSource(project,grant,'S99'),/approved/);
 assert.throws(()=>validateContext(project,grant,{...recipient,generation:'other'}),/selected account/);
 assert.throws(()=>approveContext(project,{ranges:[{...range,rangeHash:'forged'}]},recipient,2),/changed/);
 writeFileSync(join(project,'.gitignore'),'ignored.js\nnew-ignore.js\n');assert.throws(()=>validateContext(project,grant,recipient),/policy changed/);
 writeFileSync(join(project,'.gitignore'),'ignored.js\n');writeFileSync(join(project,'validation.js'),'changed');assert.throws(()=>validateContext(project,grant,recipient),/range|changed/i);
 const text=Array.from({length:12},()=>'/'.repeat(6000)).join('\n');writeFileSync(join(project,'budget.js'),text);
 const ranges=Array.from({length:12},(_,i)=>previewRange(project,{path:'budget.js',startLine:i+1,endLine:i+1}));
 assert.throws(()=>approveContext(project,{ranges},recipient,2),/64 KiB/);
 assert.throws(()=>approveContext(project,{ranges:[],note:'x'.repeat(2049)},recipient,2),/2 KiB/);
});
test('whole-file fallback keeps old limits and execution approvals reject later owner edits',()=>{
 const {project}=fixture(),small=previewRange(project,{path:'validation.test.js',wholeFile:true});
 const grant=approveContext(project,{ranges:[small],wholeFiles:true},recipient,1);assert.equal(grant.mode,'whole');assert.equal(grant.ranges[0].startLine,1);
 assert.throws(()=>previewRange(project,{path:'validation.js',wholeFile:true}),/8 KiB/);
 const scope={readPaths:['validation.test.js'],writePaths:['validation.test.js'],checks:['validation.test.js'],newPaths:[]};
 const execution=executionContextGrant(project,scope,recipient);validateExecutionContext(project,scope,execution,recipient);writeFileSync(join(project,'validation.test.js'),'changed');assert.throws(()=>validateExecutionContext(project,scope,execution,recipient),/changed/);
});
test('real worker sends no file body before consent and sends only approved ranges afterward',async()=>{
 const {root,project}=fixture(),capture=join(root,'capture.txt'),home=join(root,'login');mkdirSync(home);
 const profile={home,credentials:'file',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),launcher:{executable:process.execPath,args:[resolve('test/p03-provider.mjs'),capture]}};
 const base={action:'chat',repository:project,profile,messages:[{role:'user',text:'Where is validation?'}],selection:{readPaths:['validation.js'],writePaths:[]},recipient};
 await assert.rejects(operation(base),/approve/i);assert.equal(existsSync(capture+'.calls'),false);
 const range=previewRange(project,{path:'validation.js',startLine:1495,endLine:1505}),manifest=approveContext(project,{ranges:[range]},recipient,1);
 const reply=await operation({...base,contextManifest:manifest});assert.match(reply.answer,/S1/);
 const payload=JSON.parse(readFileSync(capture,'utf8').split('\n\n').slice(1).join('\n\n'));
 assert.equal(payload.sources.length,1);assert.equal(payload.sources[0].text,range.text);assert.equal(payload.sources[0].startLine,1495);assert.ok(!JSON.stringify(payload).includes('dummy-secret'));assert.ok(!JSON.stringify(payload).includes('ignored secret'));assert.ok(!payload.sources[0].text.includes('ordinary line 0 '));
 const calls=readFileSync(capture+'.calls','utf8');writeFileSync(join(project,'validation.js'),'changed after approval');await assert.rejects(operation({...base,contextManifest:manifest}),/range|changed/i);assert.equal(readFileSync(capture+'.calls','utf8'),calls);
});
test('history stays bounded and never carries revoked or other-recipient assistant content',()=>{
 const row={messages:Array.from({length:1000},(_,i)=>({id:String(i),role:'assistant',text:'message '+i,recipientId:recipient.id,recipientGeneration:recipient.generation,contextKey:'current'}))};
 row.messages[999].contextKey='revoked';row.messages[998].recipientGeneration='another-account';
 const packet=historyPacket(row,recipient,'current');assert.equal(packet.messages.length,8);assert.ok(packet.budget.bytes<=12288);assert.equal(packet.budget.omitted,992);assert.ok(!packet.messages.some(message=>['998','999'].includes(message.messageId)));
 row.messages.push({id:'new-request',role:'user',text:'x'.repeat(4096),recipientId:recipient.id,recipientGeneration:recipient.generation,contextKey:'current'});const full=historyPacket(row,recipient,'current','new-request');assert.equal(full.messages.at(-1).text.length,4096);assert.equal(full.budget.requestBytes,4096);assert.ok(full.messages.length<=8);
});
test('revocation fences an active turn and leaves no provider authority in the public view',async()=>{
 const {root,project}=fixture(),store=new Conversations(join(root,'conversations.json')),row=store.create(project);let finish;
 const handler=workspace({conversations:store,profiles:()=>({fixture:{account:'fixture',name:'Fixture'}}),operation:async(message,options)=>{
   if(message.action==='context-approve')return approveContext(project,message.input,message.recipient,message.revision);
   if(message.action==='chat')return new Promise(resolve=>{finish=resolve;});
 },retireContext:()=>{}});
 const range=previewRange(project,{path:'validation.js',startLine:1495,endLine:1505});
 await handler({action:'context-approve',id:row.id,profile:'fixture',revision:0,selection:{ranges:[range]}});
 const running=handler({action:'send',id:row.id,profile:'fixture',requestId:randomUUID(),mode:'ask',text:'Question'});await new Promise(resolve=>setImmediate(resolve));
 const publicView=await handler({action:'get',id:row.id});assert.equal(publicView.contextGrant,undefined);assert.equal(publicView.messages.at(-1).contextReceipt,undefined);
 await handler({action:'context-revoke',id:row.id});finish({answer:'LATE'});await running;
 assert.equal(row.messages.at(-1).text,'Context revoked. Response discarded.');assert.equal(row.contextGrant,undefined);
 await assert.rejects(handler({action:'send',id:row.id,profile:'fixture',requestId:randomUUID(),mode:'ask',text:'Try again'}),/approve/);
});
test('10k-file discovery remains metadata-first and exposes bounded search omissions',async()=>{
 const root=mkdtempSync(resolve('.desktop/p03/scale-'));
 for(let i=0;i<10000;i++)writeFileSync(join(root,'file-'+String(i).padStart(5,'0')+'.js'),'export const value=1;\n');
 const start=performance.now(),index=contextIndex(root),totalMs=performance.now()-start;
 assert.equal(index.files.length,10000);const suggested=suggestRanges(root,'unmatchedword');assert.ok(suggested.unsearched>=9936);assert.ok(suggested.searchedBytes<=8388608);
 assert.equal(inspectProject(root).discussionOnly,true);
 const {workspaceMap}=await import('../desktop/workspace-map.mjs');
 assert.ok(workspaceMap(index).paths.includes('file-09999.js'));
 writeFileSync(resolve('.desktop/p03/discovery.json'),JSON.stringify({files:10000,metadataMs:totalMs,indexMs:index.durationMs,searchedBytes:suggested.searchedBytes,unsearched:suggested.unsearched,targetMs:1000,metTarget:totalMs<1000},null,2));
});

test('project notes require evidence and are fenced by branch, expiry and recipient',t=>{
 const {project}=fixture();
 execFileSync('git',['init','-q'],{cwd:project,stdio:'ignore'});
 const range=previewRange(project,{path:'validation.test.js',wholeFile:true});
 const input={ranges:[range],note:'Use the validation policy.'};
 assert.throws(()=>approveContext(project,{...input,ranges:[]},recipient,1),/approved source/);
 const grant=approveContext(project,input,recipient,1);
 const {note,...receipt}=grant;
 assert.deepEqual(validateContext(project,grant,recipient).note.sourceIds,['S1']);
 assert.equal(citationSource(project,receipt,'S1').text,range.text);
 assert.throws(()=>validateContext(project,receipt,recipient),/changed/);
 assert.throws(()=>validateContext(project,grant,{...recipient,id:'other'}),/selected account/);
 t.mock.method(Date,'now',()=>grant.fact.expiresAt);
 assert.throws(()=>validateContext(project,grant,recipient),/expired/);
 assert.equal(citationSource(project,receipt,'S1').text,range.text);
 t.mock.reset();
 execFileSync('git',['symbolic-ref','HEAD','refs/heads/t6-other'],{cwd:project,stdio:'ignore'});
 assert.throws(()=>validateContext(project,grant,recipient),/branch changed/);
});

test('named diagnostic files rank with their package and relevant recent edits',()=>{
 const {project}=fixture();
 const pkg=join(project,'packages','calendar');
 mkdirSync(pkg,{recursive:true});
 writeFileSync(join(pkg,'package.json'),'{"name":"calendar","dependencies":{"date-tools":"1.0.0"}}');
 for(const filename of ['api.js','recent.js','old.js'])writeFileSync(join(pkg,filename),'// calendar boundary');
 const old=new Date(Date.now()-2*86400000);
 utimesSync(join(pkg,'old.js'),old,old);
 const {ranges}=suggestRanges(project,'calendar boundary at packages/calendar/api.js:1');
 assert.equal(ranges[0].path,'packages/calendar/api.js');
 assert.match(ranges.find(range=>range.path.endsWith('package.json')).reason,/Package dependencies/);
 assert.ok(ranges.findIndex(range=>range.path.endsWith('recent.js'))<ranges.findIndex(range=>range.path.endsWith('old.js')));
});

test('reconstruction preserves correction, failure, constraints and recent turns in order within scope',()=>{
 const messages=Array.from({length:30},(_,i)=>({id:String(i),role:i%2?'assistant':'user',text:'message '+i,recipientId:recipient.id,recipientGeneration:recipient.generation,contextKey:'approved'}));
 messages[0].text='Keep the signature. '+'界'.repeat(900)+' Preserve cents.';
 messages[1].text='Failed tax check. Pending correction.';
 messages[2].steered=true;messages[2].text='Round once.';
 messages[12].steered=true;messages[12].contextKey='forgotten';
 const packet=historyPacket({messages},recipient,'approved');
 const ids=packet.messages.map(m=>Number(m.messageId));
 assert.deepEqual(ids,[0,1,2,25,26,27,28,29]);
 assert.match(packet.messages[0].text,/^Keep the signature.*Preserve cents\.$/s);
 assert.ok(!packet.messages[0].text.includes('\uFFFD'));
 assert.ok(Buffer.byteLength(packet.messages[0].text)<=1800);
 assert.equal(packet.budget.truncated,1);
});
