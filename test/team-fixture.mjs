import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';

export const goal="Fix checkout totals. In service.cjs multiply unit price in cents by quantity. In ui.cjs format integer cents as 'N cents', except use '1 cent' for one. Keep the existing CommonJS function exports. Verify the checkout.";
export function projectFixture(project,{unitSuite=false}={}){
  mkdirSync(project);
  const files={
    'service.cjs':'module.exports = (unitPrice, quantity) => 0;\n',
    'ui.cjs':"module.exports = cents => 'incorrect';\n",
    'service.test.cjs':"require('node:test')('price times count',()=>require('node:assert/strict').equal(require('./service.cjs')(120,3),360));\n",
    'ui.test.cjs':"require('node:test')('format amount',()=>require('node:assert/strict').equal(require('./ui.cjs')(150),'150 cents'));\n",
    'integration.test.cjs':"const total=require('./service.cjs'),label=require('./ui.cjs'),assert=require('node:assert/strict');require('node:test')('checkout totals',()=>{for(const [p,n,s] of [[0,2,'0 cents'],[1,1,'1 cent'],[99,4,'396 cents']])assert.equal(label(total(p,n)),s)});\n",
    'unrelated.txt':'LOCAL_ONLY\n'
  };
  if(unitSuite)delete files['integration.test.cjs'];
  for(const [path,text] of Object.entries(files))writeFileSync(join(project,path),text,{flag:'wx'});
  return ()=>{
    assert.deepEqual(readdirSync(project).sort(),Object.keys(files).sort());
    for(const [path,text] of Object.entries(files))assert.equal(readFileSync(join(project,path),'utf8'),text);
  };
}

export function fixtureProfiles(dir,providers,fault){
  return Object.fromEntries(providers.map(provider=>{
    const home=join(dir,'login-profiles',provider);
    mkdirSync(home,{recursive:true});
    return [provider,{provider,name:provider==='codex'?'ChatGPT fixture':'Google fixture',credentials:'file',home,
      account:createHash('sha256').update(provider+'@example.invalid').digest('hex'),
      launcher:{executable:process.execPath,args:[resolve('test/team-peer.mjs'),join(dir,'requests.jsonl'),provider,fault]}}];
  }));
}
