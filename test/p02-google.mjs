import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const state=process.argv[2];
if(process.argv.includes('--version')){console.log('1.6.3');process.exit(0);}
if(process.argv.includes('login')){console.log('Signed in as fixture@example.invalid (Google OAuth).');process.exit(0);}
for(const name of ['CODEX_HOME','OPENAI_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY'])if(process.env[name])throw Error('Unexpected credential environment');
let input='';for await(const chunk of process.stdin)input+=chunk;
const count=(existsSync(state)?Number(readFileSync(state,'utf8')):0)+1;writeFileSync(state,String(count));
console.log(JSON.stringify({event:'init',init:{permission_mode:'strict'}}));
setTimeout(()=>console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:JSON.stringify({answer:'Google fixture answer.'})}})),count===2?10000:700);
