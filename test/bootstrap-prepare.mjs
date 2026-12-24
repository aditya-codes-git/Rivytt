import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {starterProposal} from './bootstrap-fixture.mjs';
const root=mkdtempSync(resolve('.desktop/bootstrap-native-')),owner=join(root,'owner'),data=join(root,'smoke-user-data');
mkdirSync(owner);mkdirSync(data);
const profiles=Object.fromEntries(['Personal ChatGPT','Second ChatGPT','Google fixture'].map((name,index)=>['fixture-'+index,{
  name,provider:index===2?'antigravity':'codex',home:join(data,'login-profiles','fixture-'+index),account:String(index+1).repeat(64),credentials:'file',plan:index===2?'Google OAuth':'plus',verifiedAt:Date.now(),
}]));
writeFileSync(join(data,'profiles.json'),JSON.stringify(profiles));
writeFileSync(join(root,'fixture.json'),JSON.stringify({repository:owner,proposal:starterProposal,bootstrap:true,appearance:true,axePath:resolve('node_modules/axe-core/axe.min.js')}));
writeFileSync('.desktop/verification/bootstrap-native-path.txt',root);
console.log(root);
