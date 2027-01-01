import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync, fork } from 'node:child_process';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { validateCommand } from '../desktop/commands.cjs';
import retireSessionHosts from '../desktop/session-retirement.cjs';
import Conversations from '../desktop/conversations.cjs';
import workspace from '../desktop/workspace.cjs';

test('versioned turn commands reject malformed and unsupported input while legacy commands remain usable', () => {
  execFileSync(process.execPath, ['desktop/command-types.mjs', '--check']);
  const command = { version: 1, action: 'send', id: 'conversation', requestId: randomUUID(), mode: 'ask', text: 'Question', profile: 'one' };
  assert.deepEqual(validateCommand(command), command);
  for (const change of [{ version: 2 }, { version: null }, { requestId: 'a'.repeat(36) }, { mode: 'shell' }, { native: 'yes' }, { effort: 'invented' }, { text: 'a'.repeat(4097) }, { unexpected: true }]) assert.throws(() => validateCommand({ ...command, ...change }));
  const { version, ...legacy } = command;
  assert.equal(validateCommand(legacy).version, 1);
  assert.throws(() => validateCommand({ version: 1, action: 'interrupt', id: 'conversation', turnId: '' }));
});

test.before(()=>mkdirSync(resolve('.desktop'),{recursive:true}));

test('asynchronous preparation admits one send and rejects changed reuse of a request ID', async () => {
  const root = mkdtempSync(resolve('.desktop/p02-command-')), project = join(root, 'project'); mkdirSync(project);
  const conversations = new Conversations(join(root, 'conversations.json')), row = conversations.create(project);
  let release, dispatches = 0;
  const api = workspace({ conversations, profiles: () => ({ one: { account: 'fixture' } }), operation: async input => {
    if (input.action === 'repository') return new Promise(resolve => { release = () => resolve({ empty: false }); });
    if (input.action === 'chat') { dispatches++; return { answer: 'Fixture answer' }; }
    throw Error('Unexpected action');
  } });
  const build = api({ action: 'send', id: row.id, requestId: randomUUID(), mode: 'build', text: 'Build', profile: 'one' });
  await assert.rejects(api({ action: 'send', id: row.id, requestId: randomUUID(), mode: 'ask', text: 'Duplicate', profile: 'one' }), /still preparing/);
  release(); await assert.rejects(build, /empty folder/);
  const command = { version: 1, action: 'send', id: row.id, requestId: randomUUID(), mode: 'ask', text: 'Question', profile: 'one' };
  const result = await api(command); await api(command);
  assert.equal(result.messages[0].commandDigest, undefined);
  const delivery={question:result.messages[0].id,connection:'independent',partial:false};
  assert.deepEqual(result.messages.at(-1).delivery,delivery);
  assert.deepEqual(new Conversations(conversations.file).get(row.id).messages.at(-1).delivery,delivery);
  assert.equal(dispatches, 1);
  await assert.rejects(api({ ...command, text: 'Changed body' }), /different command/);
  const reopened = workspace({ conversations: new Conversations(conversations.file), profiles: () => ({ one: { account: 'fixture' } }) });
  await assert.rejects(reopened({ ...command, profile: 'other' }), /different command/);
});

test('account retirement waits for confirmed exit and blocks uncertain shutdown', async () => {
  const child = new EventEmitter(); child.exitCode = null; child.connected = true;
  child.send = () => { setTimeout(() => { child.exitCode = 0; child.emit('exit', 0); }, 20); };
  const hosts = new Map([['old', { sessionId: 'session', child }], ['other', { sessionId: 'other', child }]]);
  await retireSessionHosts(hosts, 'session', 'new');
  assert.equal(hosts.has('old'), false); assert.equal(hosts.has('other'), true);
  child.exitCode = null;
  hosts.set('retry', { sessionId: 'session', child, retiring: true });
  await retireSessionHosts(hosts, 'session', 'retry');
  assert.equal(hosts.has('retry'), false, 'A failed host cannot be reused under the same account key');
  const stuck = new EventEmitter(); stuck.exitCode = null; stuck.connected = true; stuck.send = () => {};
  hosts.set('stuck', { sessionId: 'session', child: stuck });
  await assert.rejects(retireSessionHosts(hosts, 'session', 'new', 20), { quarantined: true });
  assert.equal(hosts.has('stuck'), true);
  stuck.send = () => setImmediate(() => stuck.emit('message', { retired: true, quarantined: true }));
  await assert.rejects(retireSessionHosts(hosts, 'session', 'new', 100), { quarantined: true });
  assert.equal(stuck.listenerCount('exit'), 0);
});

test('source approval cannot move to a different profile with the same account identity', async () => {
  const root = mkdtempSync(resolve('.desktop/p02-recipient-'));
  const conversations = new Conversations(join(root, 'conversations.json')), row = conversations.create(root);
  row.contextGrant = { recipient: { id: 'one', generation: createHash('sha256').update(JSON.stringify({ provider: 'codex', account: 'fixture' })).digest('hex') } };
  const api = workspace({ conversations, profiles: () => ({ one: { account: 'fixture' }, two: { account: 'fixture' } }),
    operation: () => { throw Error('Source must never be dispatched'); } });
  await assert.rejects(api({ version: 1, action: 'send', id: row.id, requestId: randomUUID(), profile: 'two', mode: 'ask', text: 'Question' }), /Approve context/);
});

test('persistent host rejects only the overlapping trace and accepts immediate follow-ups', {timeout:15000}, async t => {
  const root = mkdtempSync(resolve('.desktop/p02-handoff-'));
  const child = fork(resolve('desktop/operation.mjs'), [], {execArgv:[], windowsHide:true, stdio:['ignore','ignore','ignore','ipc']});
  t.after(() => { if(child.connected)child.disconnect(); child.kill(); });
  const request = {action:'chat-capabilities',persistent:true,profile:{
    home:root,credentials:'file',account:createHash('sha256').update('fixture@example.invalid').digest('hex'),
    launcher:{executable:process.execPath,args:[resolve('test/p02-provider.mjs'),'ok','--slow-auth']}
  }};
  const replies = await new Promise((done,fail) => {
    const seen = [];
    child.on('error',fail);
    child.on('message',msg => {
      if(!msg.result && !msg.error)return;
      seen.push(msg);
      if(msg.error && msg.traceId!=='overlap')return fail(Error(msg.error));
      if(seen.length===22)return done(seen);
      if(msg.result)child.send({...request,traceId:'next-'+seen.length});
    });
    child.send({...request,traceId:'first'});
    child.send({...request,traceId:'overlap'});
  });
  assert.equal(replies[0].traceId,'overlap');
  assert.match(replies[0].error,/busy/);
  assert.equal(replies[1].traceId,'first');
  assert.equal(new Set(replies.map(r=>r.traceId)).size,replies.length);
});

test('disabling connected turns still runs the existing buffered CLI route', { timeout: 15000 }, async t => {
  const root = mkdtempSync(resolve('.desktop/p02-fallback-'));
  const child = fork(resolve('desktop/operation.mjs'), [], { execArgv: [], windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  t.after(() => { if (child.connected) child.disconnect(); child.kill(); });
  const result = await new Promise((resolveResult, reject) => {
    child.once('error', reject);
    child.on('message', reply => {
      if (reply.error) reject(Error(reply.error));
      else if (reply.result) resolveResult(reply.result);
    });
    child.send({ action: 'chat', persistent: false, native: false, repository: root,
      profile: { home: root, credentials: 'file', account: createHash('sha256').update('fixture@example.invalid').digest('hex'),
        launcher: { executable: process.execPath, args: [resolve('test/p03-provider.mjs'), join(root, 'capture.txt')] } },
      messages: [{ role: 'user', text: 'Explain the fixture' }], selection: { readPaths: [], writePaths: [] } });
  });
  assert.match(result.answer, /Validation/);
  assert.equal(result.session, undefined);
});

test('interrupted native reply keeps observed continuity without persisting a provider thread in its receipt', async () => {
  const root=mkdtempSync(resolve('.desktop/s1-command-')), project=join(root,'project');mkdirSync(project);
  const conversations=new Conversations(join(root,'history.json')),row=conversations.create(project);
  const ready=Promise.withResolvers();
  const api=workspace({conversations,profiles:()=>({one:{account:'fixture'}}),operation:async(input,options)=>{
    assert.equal(input.action,'chat');
    options.onProgress({session:{continuity:'warm',model:'fixture',threadId:'private'}});
    options.onProgress({text:'Partial'});
    ready.resolve();
    await new Promise(resolve=>options.signal.addEventListener('abort',resolve,{once:true}));
    options.onProgress({text:'Late response'});
    throw Error('stopped');
  }});
  const requestId=randomUUID();
  const pending=api({version:1,action:'send',id:row.id,mode:'ask',text:'Original',profile:'one',requestId});
  await Promise.race([ready.promise,pending]);
  await api({version:1,action:'interrupt',id:row.id,turnId:requestId});
  const result=await pending;
  const [question,reply]=result.messages;
  assert.equal(reply.status,'interrupted');
  assert.doesNotMatch(reply.text,/Late response/);
  assert.deepEqual(reply.delivery,{question:question.id,connection:'warm',partial:true});
  assert.deepEqual(new Conversations(conversations.file).get(row.id).messages.at(-1).delivery,reply.delivery);
});
