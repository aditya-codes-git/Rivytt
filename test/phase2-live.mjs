// Explicit manual subscription pilot. Synthetic data only. One two-attempt build and one two-attempt follow-up.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {goal} from './phase2-fixture.mjs';

const [installed,provider]=process.argv.slice(2);
assert.ok(['codex','antigravity'].includes(provider)&&process.env.RIVYTT_PHASE2_SUBSCRIPTION===provider+'-4');
assert.ok(installed&&installed.endsWith('Rivytt.exe'));
for(const key of ['OPENAI_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY','ANTHROPIC_API_KEY'])delete process.env[key];
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const profiles=read(join(process.env.APPDATA,'Rivytt','profiles.json'));
const selected=Object.entries(profiles).filter(([,p])=>p.provider===provider&&(provider!=='codex'||p.credentials==='file')).at(-1);
assert.ok(selected,'No bound subscription');
const [idKey,profile]=selected;
const root=mkdtempSync(join(tmpdir(),'rv-p2-live-'));
console.log({provider,root});
execFileSync(process.execPath,['test/p02-setup.mjs',root]);
const data=join(root,'smoke-user-data'),registry=join(data,'profiles.json'),setup=join(root,'setup.json'),result=join(root,'result.json');
const {id}=read(setup);
writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'ledger',goal,live:provider}));
// Reference the existing managed login. Do not copy any credential files.
const {home,credentials,launcher,account}=profile;
writeFileSync(registry,JSON.stringify({[idKey]:{home,credentials,launcher,account,provider,name:'Pilot'}}));
try{
 execFileSync(resolve(installed),[],{timeout:960000,windowsHide:true,env:{...process.env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
}finally{writeFileSync(registry,'{}');}
const db=new DatabaseSync(join(data,'desktop-effects.sqlite'),{readOnly:true});
const calls=db.prepare("SELECT count(*) AS n FROM agent_steps_v1 WHERE task=? AND kind='provider'").get(id).n;
db.close();
const report=read(result);
console.log({provider,calls,packaged:report.packaged,passed:report.passed,ledger:report.ledger?.attempts,csv:report['ledger-csv']?.attempts,stage:report.passed?undefined:report.state});
assert.ok(report.packaged&&report.passed&&report.dialogs===0&&calls<=4&&calls===report.ledger.attempts+report['ledger-csv'].attempts);
