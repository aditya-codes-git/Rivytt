import assert from 'node:assert/strict';
import {appendFileSync,existsSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {createInterface} from 'node:readline';
import {browserProposal} from '../desktop/bootstrap.mjs';

const [provider,log]=process.argv.slice(2);
const google=provider==='antigravity';
if(process.argv.includes('--version')){
  console.log(google?'1.6.3':'codex-cli 0.0.0');
  process.exit(0);
}
if(process.argv.includes('login')){
  console.log(google?'Signed in as fixture@example.invalid (Google OAuth).':'Logged in using ChatGPT');
  process.exit(0);
}
if(process.argv.includes('models')){
  console.log('gemini-fixture-medium\tFixture Gemini (Medium)');
  process.exit(0);
}
if(process.argv.includes('app-server')){
  createInterface({input:process.stdin}).on('line',line=>{
    const {id,method}=JSON.parse(line);
    if(method==='initialize')console.log(JSON.stringify({id,result:{}}));
    if(method==='account/read')console.log(JSON.stringify({id,result:{account:{type:'chatgpt',email:'fixture@example.invalid'}}}));
  });
}else{
  for(const key of ['OPENAI_API_KEY','GOOGLE_API_KEY','GEMINI_API_KEY'])assert.equal(process.env[key],undefined);
  let input='';
  for await(const chunk of process.stdin)input+=chunk;
  const context=JSON.parse((google?JSON.parse(input).message.content:input).trimEnd().split('\n').at(-1));
  const request=context.request||context.messages.at(-1).text;
  const packet=context.projectHandoff,prior=packet?.priorUserMessages;
  assert.doesNotMatch(JSON.stringify(context),/PRIVATE_CANARY/);
  if(prior)assert.doesNotMatch(JSON.stringify(context),/ASSISTANT_CANARY/);
  appendFileSync(log,JSON.stringify({provider,request,packet})+'\n');
  if(process.argv.includes('--queue-fixture')&&request.startsWith('Discuss an offline recipe organizer')){
    for(let i=0;i<600&&!existsSync(log+'.release');i++)await delay(50);
    assert.ok(existsSync(log+'.release'),'Queue fixture was not released');
  }
  let reply;
  if(request.startsWith('Discuss')||request.startsWith('Keep version')){
    reply=google?'We can plan a small recipe organizer. ASSISTANT_CANARY':'Planned a small recipe organizer. ASSISTANT_CANARY';
    if(!google)reply={answer:reply};
  }else if(request==='Build it.'){
    assert.equal(packet.lastVerifiedSave,undefined);
    assert.deepEqual(prior,[
      'Discuss an offline recipe organizer with ingredient search and favorites.',
      'Keep version one simple. Save recipes across reload, use neutral colors, and do not create files yet.',
    ]);
    const html='<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Recipes</title><link rel="stylesheet" href="styles.css"><script src="app.js" defer></script><body><h1>Recipes</h1><form><label>Recipe <input id="recipe" required></label><button>Add</button></form><label>Search ingredient <input id="search"></label><ul id="recipes"></ul></body></html>';
    const css='body{margin:1rem;font:16px system-ui;color:#191919;background:#eee}button{margin:4px}';
    const js='('+recipes.toString()+')();';
    const readme='Open index.html, add a recipe, search for an ingredient and mark favorites. Recipes are stored in this browser.';
    reply={html,css,js,readme,finalReply:'Added recipe entry, ingredient search and persistent favorites.'};
    if(!google)reply=browserProposal(reply);
  }else{
    assert.equal(request,'Rename the Recipes heading to My Recipes. Keep existing recipes.');
    assert.match(packet.lastVerifiedSave,/^[a-f0-9]{40,64}$/);
    assert.ok(prior.includes('Keep version one simple. Save recipes across reload, use neutral colors, and do not create files yet.'));
    const path='index.html',before=context.sources.find(file=>file.path===path).text;
    reply={version:1,questions:[],finalReply:'Renamed the heading and preserved stored recipes.',
      tasks:[{id:'heading',goal:'Rename Recipes',acceptance:['Heading is My Recipes'],dependsOn:[],readPaths:[path],
        checks:['checks/rivytt-browser.test.mjs'],edits:[{path,after:before.replace('<h1>Recipes</h1>','<h1>My Recipes</h1>')}]}]};
  }
  if(google){
    console.log(JSON.stringify({event:'init',init:{permission_mode:'strict'}}));
    console.log(JSON.stringify({event:'result',result:{status:'SUCCESS',response:typeof reply==='string'?reply:JSON.stringify(reply)}}));
  }else {
    for(const item of [{type:'thread.started'},{type:'turn.started'},
      {type:'item.completed',item:{id:'answer',type:'agent_message',text:JSON.stringify(reply)}},{type:'turn.completed'}])console.log(JSON.stringify(item));
  }
}

function recipes(){
  const list=JSON.parse(localStorage.getItem('recipes')||'[]');
  const field=id=>document.getElementById(id);
  function render(){
    localStorage.setItem('recipes',JSON.stringify(list));
    const term=field('search').value.toLowerCase();
    field('recipes').replaceChildren(...list.filter(row=>row.name.toLowerCase().includes(term)).map(row=>{
      const item=document.createElement('li'),button=document.createElement('button');
      button.textContent=row.favorite?'Remove favorite':'Favorite';
      button.onclick=()=>{row.favorite=!row.favorite;render();};
      item.append(row.name,button);
      return item;
    }));
  }
  document.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const name=field('recipe').value.trim();
    if(name){list.push({name,favorite:false});field('recipe').value='';render();}
  };
  field('search').oninput=render;
  render();
}
