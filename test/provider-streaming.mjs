import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {channel} from 'node:diagnostics_channel';
import {CodexSessionHost} from '../src/planner/session-host.ts';
import {generateGoogle} from '../src/antigravity.ts';
import historyPacket from '../desktop/context-history.cjs';

const [exe,...flags]=process.argv.slice(2);
assert.ok(exe,'Pass installed Rivytt.exe or --dev');
const live=flags.includes('--live'),dev=exe==='--dev';
const fixtureSamples=Number(flags.find(flag=>flag.startsWith('--samples='))?.split('=')[1]||1);
assert.ok(Number.isSafeInteger(fixtureSamples)&&fixtureSamples>=1&&fixtureSamples<=24);
const profiles=live?Object.values(JSON.parse(readFileSync(join(process.env.APPDATA,'Rivytt','profiles.json'),'utf8'))):[];
const prompt='Discuss 16 fictional café menu items, each with a short description. End with STREAM_END on its own line.';
for(const [kind,provider] of [['antigravity','Antigravity'],['codex','Codex']]){
  if(flags.includes('--antigravity')&&kind!=='antigravity'||flags.includes('--codex')&&kind!=='codex')continue;
  const root=mkdtempSync(join(tmpdir(),'rivytt-streaming-'));
  execFileSync(process.execPath,['test/p02-setup.mjs',root]);
  const setup=join(root,'setup.json'),result=join(root,'result.json'),file=join(root,'smoke-user-data','profiles.json');
  const account=JSON.parse(readFileSync(file,'utf8'))[kind==='codex'?'codex':'google'];
  let liveProfile;
  if(live){
    const selected=profiles.filter(profile=>profile.provider===kind&&(kind!=='codex'||profile.credentials==='file')).at(-1);
    assert.ok(selected,'Connect '+provider+' with a subscription');
    liveProfile=selected;
    writeFileSync(file,JSON.stringify({pilot:liveProfile}),{mode:0o600});
  }else{
    account.launcher.args=kind==='codex'?[resolve('test/p02-provider.mjs'),'ok']:[resolve('test/p02-google.mjs'),join(root,'requests.txt'),'--stream-demo'];
    writeFileSync(file,JSON.stringify({pilot:account}));
  }
  const {id}=JSON.parse(readFileSync(setup,'utf8'));
  writeFileSync(setup,JSON.stringify({id,phase2:true,kind:'streaming',provider,live,
    samples:live?(flags.includes('--once')?1:2):fixtureSamples,...(live&&{prompt})}));
  console.log(provider+' evidence '+root);
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/API_?KEY|SECRET|TOKEN|PASSWORD|NODE_OPTIONS/i.test(key)));
  execFileSync(dev?resolve('node_modules/electron/dist/electron.exe'):exe,dev?['desktop/main.cjs']:[],{timeout:370000,windowsHide:true,
    env:{...env,RIVYTT_DESKTOP_SMOKE:result,RIVYTT_WORKSPACE_SMOKE:'1',RIVYTT_DESKTOP_SETUP_FIXTURE:setup}});
  const report=JSON.parse(readFileSync(result,'utf8'));
  assert.equal(report.packaged,!dev);
  if(live&&!report.passed)throw Error(provider+' pilot stopped. '+(report.error||'Missing result'));
  assert.ok(report.passed,JSON.stringify(report));
  console.log(JSON.stringify(report.samples.length<=2?report:{provider,packaged:report.packaged,count:report.samples.length,p95:report.p95,passed:true}));
  if(!live||!flags.includes('--paired'))continue;
  const row=JSON.parse(readFileSync(join(root,'smoke-user-data','conversations-v1.json'),'utf8')).conversations[0];
  const host=kind==='codex'?new CodexSessionHost(liveProfile,liveProfile.launcher):undefined;
  try{
    for(const sample of report.samples){
      const index=row.messages.findIndex(message=>message.requestId===sample.requestId);
      const user=row.messages[index];
      assert.ok(user);
      const usual=kind==='codex'?'gpt-6.2-sol':'gemini-4-hydrogen';
      const options=[{}, {model:usual,effort:'medium'}].find(({model,effort})=>
        createHash('sha256').update(JSON.stringify(['ask',user.text,'pilot',model,effort,undefined])).digest('hex')===user.commandDigest);
      assert.ok(options,'Cannot match the installed model and effort');
      const {messages,budget}=historyPacket({...row,messages:[...row.messages.slice(0,index+1),{role:'assistant',status:'pending'}]},
        {id:'pilot',generation:user.recipientGeneration},user.contextKey,user.id);
      const context={project:row.name,messages,historyBudget:budget,
        historyPolicyKey:createHash('sha256').update(JSON.stringify(['pilot',user.contextKey])).digest('hex'),
        brief:{currentPlan:[],instruction:'Answer from available evidence. No edits.'},sources:[],note:'',
        citationFormat:'Reference supplied source IDs with Markdown links such as [S1](rivytt-source:S1). Never invent source IDs or paths.'};
      let dispatch,firstUsable;
      const start=performance.now(),signal=AbortSignal.timeout(120000);
      const observe=event=>{if(event.stage==='provider-start'&&dispatch===undefined)dispatch=performance.now()-start;};
      const update=()=>{firstUsable??=performance.now()-start;};
      const timing=channel('rivytt.timing');timing.subscribe(observe);
      try{
        const reply=host?await host.reply(context,{...options,signal,update}):
          (await generateGoogle(context,null,liveProfile.account,{...options,signal,update,launcher:liveProfile.launcher})).value;
        assert.match(reply.answer,/STREAM_END/);
        const direct={provider,connection:reply.session?.continuity||'independent',dispatchMs:Math.round(dispatch),
          firstUsableMs:firstUsable===undefined?null:Math.round(firstUsable),totalMs:Math.round(performance.now()-start)};
        console.log(JSON.stringify(direct));
        if(direct.connection===sample.connection&&Number.isFinite(sample.dispatchMs)&&Number.isFinite(dispatch))
          console.log(JSON.stringify({provider,connection:direct.connection,addedDispatchMs:Math.round(sample.dispatchMs-dispatch)}));
      }finally{timing.unsubscribe(observe);}
    }
  }finally{await host?.close();}
}
