import {useEffect,useRef,useState} from 'react';
import type {CheckCommand} from './turn-command.generated';
import './private-check.css';
import type {Conversation} from './types';

type Review={token:string;paths:string[];check:string;profile:{image:string;executable:string}};
type Result={output:string;status:string;receipt:{environment:string;elapsedMs:number}};
const send=<T,>(command:CheckCommand)=>window.rivyttDesktop.workspace(command) as Promise<T>;

export function PrivateCheck({id,files,checks,last}:{last:Conversation['lastCheck'];id:string;files:string[];checks:string[]}){
  const tests=checks.filter(path=>/\.(test|spec)\.[cm]?js$/i.test(path));
  const [check,setCheck]=useState(tests[0]||''),[paths,setPaths]=useState<string[]>([]);
  const [rights,setRights]=useState<Review>(),[result,setResult]=useState<Result>();
  const [status,setStatus]=useState(''),[error,setError]=useState('');
  const lock=useRef(false);
  useEffect(()=>()=>{if(lock.current)void send({action:'check-stop',version:1,id}).catch(()=>{});},[id]);
  async function submit(){
    if(lock.current)return;
    lock.current=true;setError('');setResult(undefined);setRights(undefined);
    setStatus(rights?'Running in private workspace…':'Checking Docker and file access…');
    try{
      if(rights)setResult(await send<Result>({action:'check-run',version:1,id,token:rights.token}));
      else setRights(await send<Review>({action:'check-review',version:1,id,check,paths}));
    }catch(e){setError(e instanceof Error?e.message.replace(/^Error invoking remote method '[^']+': Error: /,''):'Check unavailable');}
    finally{lock.current=false;setStatus('');}
  }
  if(!tests.length)return <p className="small">Add a .test.js or .spec.js file to run a private Node check.</p>;
  return <section className="private-check">
    <h3>Run check</h3>
    <p className="small">Local only · No AI account required · Diagnostic output cannot approve delivery.</p>
    {last&&!status&&!result&&<details><summary>Last check · {last.status==='unconfirmed'?'Outcome unknown. Review before retrying.':last.status}</summary>
      <p>{last.check} · {new Date(last.at).toLocaleString()}</p><small>Input {last.digest}<br/>Environment {last.environment}</small></details>}
    <label>Node test<select disabled={!!status} value={check} onChange={e=>{setCheck(e.target.value);setRights(undefined);setResult(undefined);setPaths([]);setError('');}}>
      {tests.map(path=><option key={path}>{path}</option>)}</select></label>
    <details><summary>Additional inputs ({paths.length}/24)</summary>
      <div className="check-picker">{files.filter(p=>p!==check).map(path=><label key={path}>
        <input type="checkbox" checked={paths.includes(path)} disabled={!!status||paths.length>=24&&!paths.includes(path)}
          onChange={e=>{setRights(undefined);setResult(undefined);setError('');setPaths(e.target.checked?[...paths,path]:paths.filter(p=>p!==path));}}/>{path}</label>)}</div>
    </details>
    {rights&&<div><strong>Approve for one run within 60 seconds</strong>
      <p>Read selected copies only. No host mounts, external network or child processes. 256 MiB · 30 seconds · 32 KiB output.</p>
      <code>{rights.profile.executable} --permission --allow-fs-read=/work ./{rights.check}</code>
      <ul>{rights.paths.map(p=><li key={p}>{p}</li>)}</ul><small>{rights.profile.image}</small></div>}
    <div className="actions">{status?<button type="button" onClick={()=>{setStatus('Stopping…');void send({action:'check-stop',version:1,id}).then(()=>{if(lock.current)setStatus('Stopping…');},()=>setError('Could not request stop'));}}>Cancel</button>:
      <button type="button" className="primary" onClick={()=>void submit()}>{rights?'Approve and run':'Review access'}</button>}</div>
    <span role="status">{status}</span>
    {error&&<p role="alert">{error}</p>}
    {result&&<div><strong>{result.status==='exited'?'Exit code 0':'Check failed'} · {result.receipt.elapsedMs} ms</strong>
      <p>Project changes · None. Private copies discarded.</p><pre>{result.output||'No output'}</pre><small>Environment {result.receipt.environment}</small></div>}
  </section>;
}
