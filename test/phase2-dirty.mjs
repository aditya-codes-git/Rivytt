import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export const goal='Fix the ferry availability endpoint. Respond with status 409 when no seats remain.';
const dir='services/harbor/',path=dir+'ferry.cjs',check=dir+'ferry.test.cjs';
const handler="module.exports=(req,res)=>{res.writeHead(req.seats>0?200:409);res.end();};\n";
export const proposal={version:1,questions:[],tasks:[{id:'ferry',goal,acceptance:['Unavailable ferry returns conflict'],readPaths:[path],checks:[check],edits:[{path,after:handler}],dependsOn:[]}]};
export function setup(project){
 const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:project,windowsHide:true});
 const put=(name,text)=>writeFileSync(join(project,name),text);
 mkdirSync(join(project,dir),{recursive:true});
 put(path,handler.replace('409','200'));
 put(check,`const test=require('node:test'),assert=require('node:assert/strict'),endpoint=require('./ferry.cjs');
for(const seats of [0,1])test('remaining '+seats,()=>endpoint({seats},{writeHead:code=>assert.equal(code,seats?200:409),end(){}}));`);
 put('notes.txt','before');put('package.json','{"private":true,"workspaces":["services/*"]}');
 put(dir+'package.json','{"name":"harbor","scripts":{"test":"node --test"}}');
 git('init','-q','-b','main');git('config','core.autocrlf','false');git('add','.');
 git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','Initial');
 put('notes.txt','staged');git('add','notes.txt');put('notes.txt','working');put('local.txt','untracked');
 const snapshot=()=>[path,check,'notes.txt','local.txt','package.json',dir+'package.json','.git/index','.git/HEAD'].map(p=>createHash('sha256').update(readFileSync(join(project,p))).digest('hex')).concat(git('show-ref').toString());
 const original=snapshot();
 return ()=>assert.deepEqual(snapshot(),original);
}
