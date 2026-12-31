import {browserProposal} from '../desktop/bootstrap.mjs';
export const goal='Build an offline expense tracker with editable expenses, date and category filters, totals and persistent data. Make it work on mobile.';
export const tipGoal='Build an offline tip calculator. Split a bill between people. Put the calculation in src/split.js and layout in styles/grid.css.';
export const todoGoal=`Build a complete, offline to-do list app from scratch in this folder. Use plain HTML, CSS, and JavaScript. It should open directly from index.html without installing anything.

- Add tasks with Enter or an Add button. Trim whitespace and reject empty tasks.
- Edit, delete, complete, and reopen tasks.
- Filter by All, Active, and Completed. Show the remaining task count.
- Save tasks and their completion status in localStorage so they survive a page reload.
- Make it clean and responsive, with readable typography, visible keyboard focus, and useful empty states.

Create the files, run the app, and verify the main flows. Fix any failures you find. In chat, give me a short summary, how to open the app, and which checks actually passed.`;
function todo(){
 const $=id=>document.getElementById(id);
 const tasks=JSON.parse(localStorage.getItem('tasks')||'[]');
 let filter='all',editing;
 function render(){
  localStorage.setItem('tasks',JSON.stringify(tasks));
  $('task-count').textContent=tasks.filter(task=>!task.done).length+' remaining';
  const rows=tasks.filter(task=>filter==='all'||task.done===(filter==='completed')).map(task=>{
   const row=document.createElement('li');
   row.textContent=task.title;
   for(const [action,label,run] of [
    ['toggle',task.done?'Reopen':'Complete',()=>{task.done=!task.done;}],
    ['edit','Edit',()=>{editing=task;$('task-input').value=task.title;}],
    ['remove','Delete',()=>{tasks.splice(tasks.indexOf(task),1);if(editing===task)editing=undefined;}]
   ]){
    const button=document.createElement('button');button.dataset[action]='';button.textContent=label;
    button.onclick=()=>{run();render();};row.append(button);
   }
   return row;
  });
  $('task-list').replaceChildren(...rows);
  $('empty').hidden=rows.length>0;
 }
 $('task-form').onsubmit=event=>{
  event.preventDefault();
  const title=$('task-input').value.trim();if(!title)return;
  if(editing)editing.title=title;else tasks.push({title,done:false});
  editing=undefined;$('task-input').value='';render();
 };
 for(const name of ['all','active','completed'])$('filter-'+name).onclick=()=>{filter=name;render();};
 render();
}
function calculator(){
 const $=id=>document.getElementById(id);
 $('calculate').onclick=()=>{
  const n=+$('people').value;
  $('error').textContent=n>0?'':'Enter a positive number of people';
  $('share').textContent=n>0?(+$('bill').value*(100+ +$('percent').value)/100/n).toFixed(2):'';
 };
}
function ledger(){
 const $=id=>document.getElementById(id),val=id=>$(id).value;
 const entries=JSON.parse(localStorage.getItem('entries')||'[]');
 let edit=-1;
 function render(){
  localStorage.setItem('entries',JSON.stringify(entries));
  const list=entries.filter(e=>(!val('filter')||e.category===val('filter'))&&(!val('from')||e.date>=val('from'))&&(!val('to')||e.date<=val('to')));
  $('rows').replaceChildren();
  $('empty').hidden=list.length>0;
  $('total').textContent=(list.reduce((sum,e)=>sum+e.cents,0)/100).toFixed(2);
  for(const e of list){
   const row=document.createElement('li');
   row.textContent=[e.date,e.category,(e.cents/100).toFixed(2)].join(' ');
   for(const action of ['edit','remove']){
    const button=document.createElement('button');
    button.dataset[action]='';button.textContent=action;
    button.onclick=()=>{
     if(action==='remove'){entries.splice(entries.indexOf(e),1);edit=-1;render();}
     else{edit=entries.indexOf(e);$('date').value=e.date;$('amount').value=e.cents/100;$('category').value=e.category;}
    };
    row.append(button);
   }
   $('rows').append(row);
  }
  if($('export'))$('export').onclick=()=>{
   const escape=x=>{if(/^[=+@-]/.test(x))x="'"+x;return /[,"\n]/.test(x)?'"'+x.replaceAll('"','""')+'"':x;};
   $('csv').value=['date,category,amount',...list.map(e=>[e.date,escape(e.category),(e.cents/100).toFixed(2)].join(','))].join('\n');
  };
 }
 $('save').onclick=()=>{
  const cents=Math.round(100*Number(val('amount'))),date=val('date'),category=val('category').trim();
  if(!date||!category||!(cents>0)){$('error').textContent='Invalid expense';return;}
  $('error').textContent='';
  entries[edit<0?entries.length:edit]={date,category,cents};edit=-1;render();
 };
 for(const id of ['filter','from','to'])$(id).oninput=render;
 render();
}
export function proposal(input){
 if(input.includes('Build a complete, offline to-do list app')){
  if(!input.includes('#task-input'))throw Error('Missing to-do behavior contract');
  return browserProposal({
   html:'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Tasks</title><link rel="stylesheet" href="styles.css"><script src="app.js" defer></script><body><h1>Tasks</h1><form id="task-form"><label for="task-input">Task</label> <input id="task-input"> <button id="task-save">Add</button></form><p><button id="filter-all">All</button> <button id="filter-active">Active</button> <button id="filter-completed">Completed</button></p><output id="task-count"></output><ul id="task-list"></ul><p id="empty">No tasks</p></body></html>',
   css:'body{margin:1rem;font:16px system-ui}input{max-width:45%}li{overflow-wrap:anywhere}button{margin:.2rem}',
   js:'('+todo.toString()+')();',readme:'Open index.html. Add a task, filter it, and reload to verify saving.'});
 }
 if(input.includes('offline badge maker')){
  const fixed=input.includes('expected result missing');
  return browserProposal({
   html:'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Badges</title><link rel="stylesheet" href="styles.css"><script src="app.js" defer></script><body><input aria-label="Name"><select aria-label="Team"><option>Blue</option><option>Green</option></select><button>Create</button><output></output></body></html>',
   css:'body{font:16px sans-serif}output{display:block;padding:1rem}',
   js:'const find=x=>document.querySelector(x);find("button").onclick=()=>find("output").textContent=find("input").value+" "+'+(fixed?'find("select").value':'"Blue"')+';',
   readme:'Open index.html and create badges for different teams.'});
 }
 const tip=input.includes('tip calculator'),csv=input.includes('Add #export');
 const body=tip?'<main><input id="bill"><input id="percent"><input id="people"><button id="calculate">Calculate</button><output id="share"></output></main>':
 '<input id="amount"><input id="category"><input type="date" id="date"><button id="save">Save</button><section><input id="filter"><input type="date" id="from"><input type="date" id="to"></section><p id="empty">No expenses</p><ul id="rows"></ul><output id="total"></output>'+(csv?'<button id="export">Export</button><textarea id="csv"></textarea>':'');
 let js='('+(tip?calculator:ledger).toString()+')();';
 if(!csv&&!input.includes('combined filters at'))js=js.replace("e.category===val('filter')","true");
 const plan=browserProposal({html:'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Local tools</title><link rel="stylesheet" href="styles.css"><script src="app.js" defer></script><body><p id="error"></p>'+body+'</body></html>',
 css:'body {font:16px system-ui;max-width:640px;margin:auto} input,button,output {margin:4px;display:block}',js,readme:'Open index.html locally and test the inputs in your browser.'});
 if(tip){
  const edits=plan.tasks[0].edits;
  edits[0].after=edits[0].after.replace('<script','<link rel="stylesheet" href="styles/grid.css"><script src="src/split.js" defer></script><script');
  edits.push({path:'src/split.js',after:js},{path:'styles/grid.css',after:'main{display:grid;gap:5px}'});
  edits[2].after='document.title="Bill calculator";';
 }
 return plan;
}
