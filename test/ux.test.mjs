import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {suggestRanges} from '../desktop/context.mjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

test('project overview suggests useful entry files locally and omits sensitive content',()=>{
 const root=mkdtempSync(resolve('.desktop/ux/overview-'));
 writeFileSync(join(root,'README.md'),'# Tasks\nA task tracking application.\n');writeFileSync(join(root,'package.json'),'{"name":"tasks"}');writeFileSync(join(root,'app.js'),'export const application = true;');writeFileSync(join(root,'.env'),'TOKEN=never-send');writeFileSync(join(root,'innocent.md'),'const password="dummy-secret-not-for-model";');
 const result=suggestRanges(root,'What is this project about? Explain it in short.');
 assert.equal(result.ranges[0].path,'README.md');assert.ok(result.ranges.some(range=>range.path==='package.json'));assert.ok(result.ranges.some(range=>range.path==='app.js'));assert.ok(!JSON.stringify(result).includes('never-send'));assert.ok(!JSON.stringify(result).includes('dummy-secret'));assert.ok(result.searchedBytes<=8388608);
});

test('navigation separates projects with identical names and never implies a passed run',()=>{
 const root=mkdtempSync(resolve('.desktop/ux/navigation-'));const store=new Conversations(join(root,'history.json'));
 for(const name of ['one','two']){const project=join(root,name,'app');mkdirSync(project,{recursive:true});const row=store.create(project);row.turn={status:name==='one'?'complete':'waiting'};}
 const items=store.list();assert.equal(items[0].name,items[1].name);assert.notEqual(items[0].projectKey,items[1].projectKey);assert.deepEqual(new Set(items.map(item=>item.status)),new Set(['ready','working']));assert.ok(!items.some(item=>item.status==='passed'));
});

test('identical account identity under a different profile never inherits approval status',async()=>{
 const root=mkdtempSync(resolve('.desktop/ux/recipient-'));const store=new Conversations(join(root,'history.json')),row=store.create(root),profile={name:'Fixture',provider:'codex',account:'same'};
 const api=workspace({conversations:store,profiles:()=>({one:profile,two:profile}),operation:async input=>{if(input.action==='context-current')return true;if(input.action==='context-approve')return {id:'grant',hash:'fixture',revision:input.revision,recipient:input.recipient,ranges:[],excluded:[],note:'',bytes:0};throw Error('Unexpected action');}});
 await api({action:'context-approve',id:row.id,profile:'one',revision:0,selection:{ranges:[],excluded:[]}});
 assert.equal((await api({action:'context-state',id:row.id,profile:'one'})).approved,true);assert.equal((await api({action:'context-state',id:row.id,profile:'two'})).approved,false);
});
