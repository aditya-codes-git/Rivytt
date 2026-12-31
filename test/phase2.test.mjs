import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assets,requested} from '../desktop/app-assets.cjs';
import {select,qualify,fingerprint} from '../desktop/app-contract.cjs';
import {starterCheck,starterScope,appSeeds,validateStarterProposal} from '../desktop/bootstrap.mjs';
import {grant} from '../desktop/preview.cjs';
import {discoverAgent} from '../desktop/project.mjs';
import {goal,tipGoal,proposal} from './phase2-fixture.mjs';
import * as endpoint from './phase2-dirty.mjs';

test('owner-defined cases are bounded and cannot supply scripts or sensitive fields',()=>{
 const request='Build an app. Enter Ada in Name, select Red from Team, click Save, expect Saved Ada. Click More, expect Details.';
 const kind=select(request);
 assert.equal(kind.type,'behavior');
 assert.deepEqual(kind.cases.map(c=>c.expected),['Saved Ada','Details']);
 assert.deepEqual(kind.cases[0].steps.map(step=>step.action),['enter','select','click']);
 assert.equal(select('Create an interactive app.'),'interaction');
 assert.throws(()=>select('Build an app. Enter Ada in Password, click Save, expect Saved.'));
 assert.throws(()=>select('Build an app. Click Save, expect <script>.'));
 assert.throws(()=>select('Build a site.'+' Click Save, expect Saved.'.repeat(5)));
 assert.equal(select('Fix checkout. Click Save, expect Saved.'),undefined);
});

test('scope is frozen before generation and browser assets stay inside it',async()=>{
 assert.equal(select(goal),'ledger');
 assert.equal(select(tipGoal),'tip');
 const paths=requested(tipGoal);
 assert.deepEqual(paths,['src/split.js','styles/grid.css']);
 for(const name of ['../a.js','src/../../a.js','styles/.env','src/con.js','src/x.test.js','src/x.js?leak'])assert.throws(()=>assets([name]));
 assert.throws(()=>assets(['a','b','c','d','e'].map(n=>'src/'+n+'.js')));
 const plan=proposal(tipGoal);
 validateStarterProposal(plan,paths);
 assert.throws(()=>validateStarterProposal(plan));
 assert.ok(!starterScope(paths).writePaths.includes(starterCheck));
 assert.ok(appSeeds(paths)[starterCheck].includes('src/split.js'));
 const files=Object.fromEntries(plan.tasks[0].edits.map(e=>[e.path,e.after]));
 const preview=grant(files);
 const url=new URL('src/split.js',preview.url);
 assert.equal((await preview.respond(new Request(url))).status,200);
 assert.equal((await preview.respond(new Request(new URL(starterCheck,preview.url)))).status,403);
 const digest=fingerprint(files);
 files['src/split.js']+=' ';
 assert.notEqual(fingerprint(files),digest);
 preview.revoke();
 assert.equal((await preview.respond(new Request(url))).status,403);
});

test('missing behavior exhausts one correction without approving a loaded page',async()=>{
 const journal=[],signals=[];
 const services={core:{goal:async({step})=>journal.push(step)},previewApp:async()=>({
   isDestroyed:()=>false,destroy(){},webContents:{debugger:{attach(){},sendCommand:async()=>{}},
     loadURL:async()=>{},getURL:()=>'rivytt-preview://fixture',
     capturePage:async()=>({isEmpty:()=>false,toPNG:()=>Buffer.from('fixture')}),
     executeJavaScriptInIsolatedWorld:async(_world,[{code}])=>code.startsWith('document.fonts')?null:'combined filters'}
 })};
 await assert.rejects(qualify({services,kind:'ledger',request:{goal},signal:new AbortController().signal,
   dispatch:async input=>{signals.push(input.contract.failure);return {plan:proposal(goal)};},progress(){} }),/failed twice/);
 assert.deepEqual(signals,[undefined,'combined filters at 390px']);
 assert.deepEqual(journal.filter(s=>!s.outcome).map(s=>s.kind),['provider','check','provider','check']);
 assert.ok(!JSON.stringify(journal).includes('localStorage'));
});

test('unrelated dirty files survive discovery and overlapping edits fail closed',()=>{
 const project=mkdtempSync(join(tmpdir(),'rv-ferry-'));
 const check=endpoint.setup(project);
 const discover=()=>discoverAgent(project,endpoint.goal,{id:'fixture',generation:'1'});
 assert.deepEqual(discover().selection.writePaths,['services/harbor/ferry.cjs']);
 check();
 writeFileSync(join(project,'services/harbor/ferry.cjs'),'module.exports=()=>{};');
 assert.throws(discover,/local changes/);
});
