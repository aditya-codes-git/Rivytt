import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const migration="CREATE TABLE effects(id TEXT PRIMARY KEY, task TEXT NOT NULL, action TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('intent','dispatched','settled','unknown')), at INTEGER NOT NULL) STRICT; CREATE INDEX task_state ON effects(task,state);";
const checksum=createHash('sha256').update(migration).digest('hex');
export function ledger(root){
 const db=new DatabaseSync(join(root,'desktop-effects.sqlite'));
 try{
  db.exec('PRAGMA busy_timeout=1000;PRAGMA synchronous=FULL;BEGIN IMMEDIATE');
  db.exec('CREATE TABLE IF NOT EXISTS versions(version INTEGER PRIMARY KEY,checksum TEXT NOT NULL) STRICT');
  const versions=db.prepare('SELECT * FROM versions').all();
  if(!versions.length){
   db.exec(migration);
   db.prepare('INSERT INTO versions VALUES(1,?)').run(checksum);
  }else if(versions.length!==1||versions[0].version!==1||versions[0].checksum!==checksum)throw Error('Unsupported desktop ledger migration');
  db.exec("UPDATE effects SET state='unknown' WHERE state='dispatched';DELETE FROM effects WHERE state='intent';COMMIT");
 }catch(error){db.close();throw error;}
 function apply({op,id,task,action}){
  if(op==='inspect')return db.prepare("SELECT action,at FROM effects WHERE task=? AND state='unknown' ORDER BY at DESC LIMIT 12").all(task);
  if(op==='intent'){
   db.prepare("INSERT INTO effects VALUES(?,?,?,'intent',?)").run(id,task,action,Date.now());return true;
  }
  const previous=op==='dispatched'?'intent':'dispatched';
  if(!['settled','dispatched','unknown'].includes(op))throw Error('Invalid receipt');
  const changed=db.prepare('UPDATE effects SET state=?,at=? WHERE id=? AND task=? AND state=?').run(op,Date.now(),id,task,previous);
  if(!changed.changes)throw Error('Stale receipt');
  return true;
 }
 return {apply,close:()=>db.close()};
}
if(process.send&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const store=ledger(process.argv[2]);
 process.on('message',input=>{
  try{process.send({seq:input.seq,value:store.apply(input)});}
  catch{process.send({seq:input.seq,error:true});}
 });
 process.on('disconnect',()=>{store.close();process.exit(0);});
}
