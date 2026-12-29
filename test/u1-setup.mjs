import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import fixture from './t2-fixture.cjs';

const root=resolve(process.argv[2]),scenario=process.argv[3];
if(!['lookup','denied','stop','clarify','retry'].includes(scenario))throw Error('Choose a U1 demo');
execFileSync(process.execPath,['test/p02-setup.mjs',root]);
const file=path=>join(root,path);
const load=path=>JSON.parse(readFileSync(file(path)));
const save=(path,data)=>writeFileSync(file(path),JSON.stringify(data));
const project=file('safe-project');
fixture.setup(project);
if(scenario==='lookup'){
  // Both files fit the per-file limit, but the second requires a lookup.
  for(const name of ['subtotal.cjs','discount.cjs'])appendFileSync(join(project,name),'// '+ 'fixture '.repeat(540)+'\n');
}
writeFileSync(join(project,'unrelated.txt'),'LOCAL_ONLY');
const {codex}=load('smoke-user-data/profiles.json');
codex.launcher.args=[resolve('test/p03-provider.mjs'),file('capture'),'--t2-demo','--u1-'+scenario];
save('smoke-user-data/profiles.json',{codex});
const data=load('smoke-user-data/conversations-v1.json');
data.conversations[0].title='Invoice repair';
save('smoke-user-data/conversations-v1.json',data);
const {id}=load('setup.json');
save('setup.json',{u1:true,id,scenario,goal:fixture.goal});
