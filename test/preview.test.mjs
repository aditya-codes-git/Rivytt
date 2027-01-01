import test from 'node:test';
import assert from 'node:assert/strict';
import {grant,inlinePreview} from '../desktop/preview.cjs';
test('offline previews isolate sessions, content, methods, navigation and expiry',async()=>{
  let clock=0;
  const bundle={'index.html':'sample','styles.css':'','app.js':''};
  const a=grant(bundle,()=>clock),b=grant(bundle);
  const get=(url,method='GET')=>a.respond({url,method});
  assert.equal(await get(a.url).text(),'sample');
  assert.equal(await get(a.url,'HEAD').text(),'');
  assert.equal(get(a.url).headers.get('cache-control'),'no-store');
  assert.equal(get(a.url,'POST').status,403);
  for(const url of [a.url+'?secret',a.url+'/../app.js',b.url,'file:///x','https://example.org'])assert.equal(get(url).status,403);
  clock=900000;assert.equal(get(a.url).status,403);
  b.revoke();assert.equal(b.allowed(b.url),false);
});

test('private API bounds requests, rejects redirect-like routes and revokes outstanding replies',async()=>{
 const bundle={'index.html':'page','styles.css':'','app.js':''};
 let called=0;
 const session=grant(bundle,Date.now,async(path,body)=>{
   called++;
   assert.equal(path,'/api/demo');assert.equal(body,'{}');
   return '{"ok":true}';
 });
 const request=(path,body)=>new Request(new URL(path,session.url),{method:'POST',headers:{'content-type':'application/json'},body});
 for(const [url,body] of [['/api/demo?x=1','{}'],['/api/../app.js','{}'],['/api/demo','x'.repeat(8193)]]){
   assert.equal((await session.respond(request(url,body))).status,403);
 }
 assert.equal(called,0);
 const response=await session.respond(request('/api/demo','{}'));
 assert.deepEqual(await response.json(),{ok:true});assert.equal(called,1);
 session.revoke();
 assert.equal((await session.respond(request('/api/demo','{}'))).status,403);
});

test('saved browser revisions share a project origin and reject stale leases and other projects',async()=>{
 const cleared=[];
 const previews=inlinePreview(origin=>cleared.push(origin));
 const files={'index.html':'first','styles.css':'','app.js':''};
 const first=previews.open(files,'todo-a');
 const second=previews.open({...files,'index.html':'second'},'todo-a');
 assert.notEqual(first,second);
 assert.equal(new URL(first).host,new URL(second).host);
 previews.close(first);
 assert.equal(previews.page(first),false);
 assert.equal(await previews.respond({url:second,method:'GET'}).text(),'second');
 const another=previews.open(files,'todo-b');
 assert.notEqual(new URL(second).host,new URL(another).host);
 assert.equal(previews.allows(second),false);
 const draft=previews.open(files);
 assert.notEqual(new URL(draft).host,new URL(first).host);
 previews.close(draft);
 assert.equal(cleared.length,1);
});
