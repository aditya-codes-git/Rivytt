import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fork,spawn} from 'node:child_process';
import {once} from 'node:events';

test('run validation waits for a transient SQLite lock and runtime reports persistent contention without a stack', {timeout:15000},async t=>{
 const path=join(mkdtempSync(join(tmpdir(),'rivytt-lock-')),'run.sqlite');
 const db=new DatabaseSync(path);
 t.after(()=>db.close());
 db.exec('PRAGMA application_id=0x52565954; PRAGMA user_version=2; CREATE TABLE sample(n INTEGER); BEGIN EXCLUSIVE');
 const child=spawn(process.execPath,['--input-type=module','-e',
  "import {assertSchedulerDatabase} from './src/ops/archive.ts';assertSchedulerDatabase(process.argv[1])",path],{stdio:'ignore'});
 const exit=once(child,'exit');
 setTimeout(()=>db.exec('COMMIT'),700).unref();
 assert.equal((await exit)[0],0);
 db.exec('BEGIN EXCLUSIVE');
 const runtime=fork('desktop/runtime.mjs',['db',path],{silent:true});
 const done=once(runtime,'exit');
 const [message]=await once(runtime,'message');
 assert.deepEqual(message,{startupFailure:'database-busy'});
 assert.equal((await done)[0],1);
 db.exec('ROLLBACK');
});
