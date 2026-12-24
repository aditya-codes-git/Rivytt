import {starterCheck} from '../desktop/bootstrap.mjs';
export const appFiles={
  'index.html':'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Counter</title><link rel="stylesheet" href="styles.css"><script src="app.js" defer></script></head><body><h1>Counter</h1><output id="count" aria-live="polite">0</output><button id="add">Add one</button></body></html>',
  'styles.css':'body { font-family: sans-serif; padding: 2rem; color: #111; background: #fff; }',
  'app.js':"let count=Number(localStorage.getItem('counter')||0); const output=document.querySelector('#count'); output.textContent=String(count); document.querySelector('#add').addEventListener('click',()=>{count++;output.textContent=String(count);localStorage.setItem('counter',String(count));});",
  'README.md':'# Counter\nOpen index.html in your browser. Click Add one to increase the count. The count survives a reload. Run node --test checks/rivytt-browser.test.mjs for structural checks. Review behavior in a browser.\n',
};
export const starterProposal={version:1,questions:[],tasks:[{id:'app',goal:'Build an offline counter',acceptance:['Clicking Add one increases the visible count.','Reloading preserves the count.'],dependsOn:[],readPaths:[],checks:[starterCheck],edits:Object.entries(appFiles).map(([path,after])=>({path,after}))}]};
