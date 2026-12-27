import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import fixture from './t2b-fixture.cjs';
import {projectRepository,snapshotFolder,applyFolder} from '../desktop/folder.mjs';
import {discoverAgent,guidedScope} from '../desktop/project.mjs';
import {parseScope,compileDraft} from '../src/planner/draft.ts';
import {submitGit} from '../src/git/cli.ts';

const language=process.argv[2];
assert.ok(['go','python'].includes(language));
const root=mkdtempSync(resolve('.desktop/delivery-')),project=join(root,'owner'),dir=join(root,'private'),state=join(dir,'run');
mkdirSync(project);mkdirSync(dir);
const f=fixture(language,language==='python'),unchanged=f.setup(project);
const {selection}=discoverAgent(project,f.goal,{id:'fixture',generation:'one'});
const repo=projectRepository(snapshotFolder(project,dir));
const scope=parseScope({...guidedScope(selection),quality:{requirements:[f.goal],contractChecks:[f.check],frozenPaths:[],maxRepairs:2}},repo);
const draft=compileDraft(repo,f.goal,scope,f.proposal,'fixture');
console.log(root);
submitGit(state,draft.repository,draft.plan,draft);
function call(action,args=[],code=0){
 const r=spawnSync(process.execPath,['src/cli.ts','git',action,'--state',state,...args],{encoding:'utf8',timeout:210000,windowsHide:true});
 assert.equal(r.status,code,r.stderr||r.stdout);return JSON.parse(r.stdout);
}
assert.equal(call('work',[],3).state,'review_required');
const review=call('review',['--task','invoice']),file=join(dir,'receipt.json');
for(const edit of f.proposal.tasks[0].edits)assert.ok(review.diff.includes(edit.path));
writeFileSync(file,JSON.stringify({task:'invoice',commit:review.commit,packetHash:review.packetHash,reviewer:'Fixture reviewer',verdict:'approved',notes:'Compared the two invoice edits against the expected fixture.'}));
call('review',['--task','invoice','--receipt',file]);
const gate=call('work',[],3);
assert.equal(gate.state,'approval_required');
call('approve',['--commit',gate.commit]);
const published=call('work');
unchanged();
applyFolder(dir,state,project,published.commit);
for(const edit of f.proposal.tasks[0].edits)assert.equal(readFileSync(join(project,edit.path),'utf8'),edit.after);
console.log(language,'passed');
