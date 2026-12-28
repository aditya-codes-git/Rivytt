// Disposable subscription protocol peers. No network or real credentials.
import {appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import fixture from './t11-fixture.cjs';

const [capture,mode]=process.argv.slice(2);
const google=process.argv.includes('--google'),email=google?'synthetic-google@example.invalid':'fixture@example.invalid';
const emit=value=>console.log(JSON.stringify(value));
if(process.argv.includes('--version'))console.log(google?'agy 0.0.0':'codex-cli 0.0.0');
else if(process.argv.includes('login'))console.log(google?'Signed in as '+email+' (Google OAuth).':'Logged in using ChatGPT');
else if(process.argv.includes('app-server')){
 createInterface({input:process.stdin}).on('line',line=>{
   const message=JSON.parse(line);
   if(message.id===0)emit({id:0,result:{}});
   if(message.id===1)emit({id:1,result:{account:{type:'chatgpt',email,planType:'plus'}}});
 });
}else{
 for(const name of ['GEMINI_API_KEY','OPENAI_API_KEY','GOOGLE_API_KEY','GOOGLE_APPLICATION_CREDENTIALS'])if(process.env[name])throw Error('Unexpected API credential environment');
 let raw='';for await(const chunk of process.stdin)raw+=chunk;
 const input=google?JSON.parse(raw).message.content:raw;
 const path=input.includes('# analytics fixture')?'analytics.py':'login.cjs';
 appendFileSync(capture+'.routes',JSON.stringify({provider:google?'antigravity':'codex',path,bytes:Buffer.byteLength(input)})+'\n');
 if(mode==='capacity'||mode==='late'){
   emit({type:'thread.started'});emit({type:'turn.started'});
   if(mode==='late')emit({type:'item.completed',item:{id:'late',type:'agent_message',text:'{}'}});
   emit({type:'turn.failed',error:{code:'usage_limit_reached',message:'Usage limit reached'}});
   process.exitCode=1;
 }else{
   const proposal=await fixture.generate(input,capture,[]);
   if(google){
     emit({event:'init',init:{permission_mode:'strict'}});
     emit({event:'result',result:{status:'SUCCESS',response:JSON.stringify(proposal),structured_output:proposal}});
   }else{
     emit({type:'thread.started'});emit({type:'turn.started'});
     emit({type:'item.completed',item:{id:'proposal',type:'agent_message',text:JSON.stringify(proposal)}});
     emit({type:'turn.completed'});
   }
 }
}
