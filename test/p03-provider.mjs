// Offline provider peer that records exactly what generation receives.
import {writeFileSync,appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
if(process.argv.includes('--version')){console.log('codex-cli 0.0.0');process.exit(0);}
const capture=process.argv[2];appendFileSync(capture+'.calls','call\n');
if(process.argv.includes('login'))console.log('Logged in using ChatGPT');
else if(process.argv.includes('app-server'))createInterface({input:process.stdin}).on('line',line=>{const message=JSON.parse(line);if(message.id===0)console.log(JSON.stringify({id:0,result:{}}));if(message.id===1)console.log(JSON.stringify({id:1,result:{account:{type:'chatgpt',email:'fixture@example.invalid',planType:'plus'}}}));});
else{
 let input='';for await(const chunk of process.stdin)input+=chunk;
 writeFileSync(capture,input);
 const delay=process.argv.includes('--hold-revocation')&&input.includes('Hold while revoking')?10000:0;
 const language=['python','go'].find(name=>process.argv.includes('--'+name));
 const response=language?(await import('./t2b-fixture.cjs')).default(language,language==='python').proposal:process.argv.includes('--t2-demo')?(await import('./t2-fixture.cjs')).default.proposal:process.argv.includes('--auto-demo')?(input.includes('counter website')?(await import('./bootstrap-fixture.mjs')).starterProposal:{answer:'Read-only fixture answer.'}):{answer:'Validation is in [S1](rivytt-source:S1).'};
 setTimeout(()=>{for(const value of [{type:'thread.started'},{type:'turn.started'},{type:'item.completed',item:{id:'answer',type:'agent_message',text:JSON.stringify(response)}},{type:'turn.completed'}])console.log(JSON.stringify(value));},delay);
}
