import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
export const goal='Fix ticket cost to multiply by three. Capitalize the label too.';
const files={'label.cjs':"module.exports='ticket';",'cost.cjs':'module.exports=n=>n+3;',
 'ticket.test.cjs':"const test=require('node:test'),assert=require('node:assert/strict'),label=require('./label.cjs'),cost=require('./cost.cjs');test('ticket',()=>{assert.equal(label.toLowerCase(),'ticket');assert.equal(cost(4),12)});"};
export const proposal={version:1,questions:[],tasks:[{id:'ticket',goal,acceptance:['Correct ticket price'],readPaths:['label.cjs','cost.cjs'],checks:['ticket.test.cjs'],edits:[{path:'label.cjs',after:"module.exports='Ticket';"},{path:'cost.cjs',after:'module.exports=n=>n*3;'}],dependsOn:[]}]};
export function setup(project){
 for(const [path,body] of Object.entries(files))writeFileSync(join(project,path),body,{flag:'wx'});
 return ()=>{for(const [path,body] of Object.entries(files))assert.equal(readFileSync(join(project,path),'utf8'),body);};
}