import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {discoverRepair,validateExecutionContext} from '../desktop/project.mjs';
import workspace from '../desktop/workspace.cjs';
import Conversations from '../desktop/conversations.cjs';

const recipient={id:'one',generation:'initial'};
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'r1-'));
  function pair(name){
    writeFileSync(join(root,name+'.cjs'),'module.exports=0;');
    writeFileSync(join(root,name+'.test.cjs'),"require('./"+name+".cjs')");
  }
  pair('calendar');
  return {root,pair};
}
test('local discovery requires unique evidence and respects exclusions',()=>{
  const {root,pair}=fixture();
  const find=(goal,excluded)=>discoverRepair(root,goal,recipient,excluded);
  assert.deepEqual(find('fix leap years').selection.writePaths,['calendar.cjs']);
  assert.equal(find('fix',['calendar.cjs']),null);
  assert.equal(find('fix',['calendar.test.cjs']),null);
  pair('parser');
  assert.equal(find('fix'),null);
  assert.equal(find('fix both parser and calendar'),null);
  assert.deepEqual(find('fix parser').selection.checks,['parser.test.cjs']);
  writeFileSync(join(root,'parser.test.cjs'),"require('./calendar.cjs')");
  assert.equal(find('fix parser'),null);
});
test('repair review pins account, source and independent test',()=>{
  for(const path of ['calendar.cjs','calendar.test.cjs']){
    const {root}=fixture(),{selection,grant}=discoverRepair(root,'repair',recipient);
    validateExecutionContext(root,selection,grant,recipient);
    assert.throws(()=>validateExecutionContext(root,selection,grant,{...recipient,generation:'changed'}));
    writeFileSync(join(root,path),'changed');
    assert.throws(()=>validateExecutionContext(root,selection,grant,recipient));
  }
});
test('decline, ambiguity and account replacement dispatch no provider and save no grant',async()=>{
  for(const scenario of ['decline','ambiguous','swap']){
    const {root,pair}=fixture();
    if(scenario==='ambiguous')pair('parser');
    const conversations=new Conversations(join(tmpdir(),randomUUID()+'.json')),row=conversations.create(root);
    const profiles={one:{account:'first',name:'Fixture'}};
    let reviews=0;
    const call=workspace({conversations,profiles:()=>profiles,operation:async m=>{
      assert.equal(m.action,'repair-discovery');
      return discoverRepair(root,m.goal,m.recipient,m.excluded);
    },confirm:async(title,detail)=>{
      reviews++;
      assert.match(title,/Fixture/);assert.match(detail,/calendar\.test\.cjs/);assert.match(detail,/calendar\.cjs/);
      if(scenario==='swap')profiles.one={account:'second'};
      return scenario==='swap';
    }});
    const send=call({version:1,action:'send',id:row.id,requestId:randomUUID(),mode:'repair',text:'Fix leap years',profile:'one'});
    if(scenario==='swap')await assert.rejects(send,/changed/);
    else assert.equal((await send).contextSuggestion.checks.length,scenario==='ambiguous'?0:1);
    assert.equal(reviews,scenario==='ambiguous'?0:1);
    assert.equal(row.executionGrant,undefined);assert.equal(row.messages.length,0);
  }
});
