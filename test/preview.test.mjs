import test from 'node:test';
import assert from 'node:assert/strict';
import {grant} from '../desktop/preview.cjs';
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
