import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {metadataServer,readMetadata} from '../desktop/metadata-mcp.mjs';
import {projectSkill,regressionScope,regression} from '../desktop/regression.mjs';

const counts={files:3,checks:1,excluded:2};
test('versioned stdio MCP round trip restricts counters, cancels and rejects arbitrary tools',async()=>{
 assert.deepEqual(await readMetadata(counts,AbortSignal.timeout(8000)),counts);
 await assert.rejects(readMetadata(counts,AbortSignal.abort()));
 assert.throws(()=>metadataServer({...counts,text:'private'}));
 const request=metadataServer(counts);
 const call=(id,method,params)=>request({id,method,params,jsonrpc:'2.0'});
 assert.throws(()=>call(1,'tools/list'));
 call(1,'initialize',{protocolVersion:'2025-06-18'});
 call(undefined,'notifications/initialized');
 assert.throws(()=>call(2,'tools/call',{name:'exec',arguments:{}}));
 assert.throws(()=>call(2,'tools/call',{name:'repository_counts',arguments:{path:'secret'}}));
 assert.deepEqual(call(2,'tools/call',{name:'repository_counts',arguments:{}}).result.structuredContent,counts);
 assert.throws(()=>call(3,'tools/call',{name:'repository_counts',arguments:{}}));
});
test('declarative skill can only prefill paths and changed checks invalidate a grant before execution',async()=>{
 const root=mkdtempSync(join(tmpdir(),'rv-skill-'));
 const paths={check:'app.test.cjs',source:'app.cjs'};
 const save=fields=>writeFileSync(join(root,'rivytt.skill.json'),JSON.stringify({version:1,...paths,...fields}));
 save({});
 assert.deepEqual(projectSkill(root,[]),paths);
 assert.throws(()=>projectSkill(root,['rivytt.skill.json']));
 for(const invalid of [{command:'build'},{grant:true},{version:2},{source:'../escape.js'}]){
   save(invalid);assert.throws(()=>projectSkill(root,[]));
 }
 for(const file of Object.values(paths))writeFileSync(join(root,file),'module.exports=1;');
 const binding=regressionScope(root,[],paths.check,paths.source);
 writeFileSync(join(root,paths.check),'module.exports=2;');
 await assert.rejects(regression(root,binding,[],new AbortController().signal),/expired|disabled/);
});
