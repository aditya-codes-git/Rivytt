import {useEffect,useRef,useState} from 'react';
import './project-browser.css';

type Page='project'|'live'|'new';
const privateServer='http://localhost:4173/';
const clean=(url:string)=>url.split('?')[0];

export function ProjectBrowser({id,name,deliveryId,saved,onClose,expanded,onExpand}:{id:string;name:string;deliveryId?:string;saved:boolean;onClose:()=>void;expanded:boolean;onExpand:()=>void}){
  const [tabs,setTabs]=useState([{id:0,history:[deliveryId?'project':'new'] as Page[],index:0}]);
  const [active,setActive]=useState(0),[address,setAddress]=useState(''),[url,setUrl]=useState(''),[error,setError]=useState('');
  const [revision,reload]=useState(0);
  const next=useRef(1),lease=useRef(''),previousDelivery=useRef(deliveryId);
  const projectAddress=useRef('');
  const addressField=useRef<HTMLInputElement>(null);
  const tab=tabs.find(tab=>tab.id===active)??tabs[0],page=tab.history[tab.index];
  const endpoint=page==='project'?deliveryId:page==='live'?privateServer:undefined;
  const release=(value:string)=>void window.rivyttDesktop.workspace({action:'inline-preview-close',url:value}).catch(()=>{});
  useEffect(()=>()=>{if(lease.current){release(lease.current);lease.current='';}},[]);
  useEffect(()=>{
    if(previousDelivery.current===deliveryId)return;
    previousDelivery.current=deliveryId;
    if(deliveryId)setTabs(rows=>rows.map(item=>item.id===0&&item.history[item.index]==='new'?{...item,history:['project'],index:0}:item));
  },[deliveryId]);
  useEffect(()=>{
    if(!endpoint){
      if(lease.current)release(lease.current);
      lease.current='';setUrl('');setError('');
      return;
    }
    let pending=true;
    setError('');
    const command=page==='project'?{action:'inline-preview',id,deliveryId:endpoint}:{action:'browser-live',id,url:endpoint};
    void window.rivyttDesktop.workspace(command).then(value=>{
      if(typeof value!=='string'||!/^rivytt-preview:\/\/[a-z0-9-]{1,63}\/index\.html(?:\?view=[0-9a-f-]{36})?$/.test(value))throw Error('Invalid browser address');
      if(!pending){release(value);return;}
      lease.current=value;
      setUrl(value);
      if(page==='project')projectAddress.current=clean(value);
      setAddress(page==='live'?privateServer:clean(value));
    }).catch(reason=>{if(pending)setError((reason as Error).message||'Preview unavailable');});
    return()=>{pending=false;};
  },[endpoint,id,page,revision]);
  function visit(destination:Page){
    if(page===destination){reload(value=>value+1);return;}
    setAddress(destination==='live'?privateServer:'');
    setTabs(rows=>rows.map(item=>item.id===tab.id?{...item,history:[...item.history.slice(0,item.index+1),destination],index:item.index+1}:item));
  }
  function move(by:number){setTabs(rows=>rows.map(item=>item.id===tab.id?{...item,index:item.index+by}:item));}
  function addTab(){
    const key=next.current++;
    setTabs(rows=>[...rows,{id:key,history:['new'],index:0}]);setActive(key);setAddress('');
    requestAnimationFrame(()=>addressField.current?.focus());
  }
  function closeTab(key:number){
    const left=tabs.filter(item=>item.id!==key);
    if(!left.length){onClose();return;}
    setTabs(left);
    if(active===key){setActive(left[0].id);setAddress('');}
  }
  return <aside className="project-browser" aria-label="Project browser">
    <div className="project-browser-tabs">
      <div role="tablist" aria-label="Browser tabs">{tabs.map(item=><div key={item.id} className="project-browser-tab" data-active={tab.id===item.id}>
        <button type="button" role="tab" aria-selected={tab.id===item.id} onClick={()=>{if(active!==item.id){setActive(item.id);setAddress('');}}}>{item.history[item.index]==='project'?name:item.history[item.index]==='live'?'Dev server':'New tab'}</button>
        <button type="button" aria-label="Close tab" onClick={()=>closeTab(item.id)}>×</button>
      </div>)}</div>
      <button type="button" aria-label="New tab" onClick={addTab}>+</button>
      <button className="project-browser-expand" type="button" onClick={onExpand}>{expanded?'Split view':'Expand'}</button>
      <button type="button" aria-label="Close browser" onClick={onClose}>×</button>
    </div>
    <form className="project-browser-toolbar" onSubmit={event=>{
      event.preventDefault();
      const value=address.trim();
      if(projectAddress.current&&projectAddress.current===value){visit('project');return;}
      if(/^http:\/\/(?:localhost|127\.0\.0\.1):4173\/?$/.test(value)){visit('live');return;}
      setError('Open the latest verified result or this project’s private localhost:4173 server.');
    }}>
      <button type="button" aria-label="Back" disabled={!tab.index} onClick={()=>move(-1)}>‹</button>
      <button type="button" aria-label="Forward" disabled={tab.index===tab.history.length-1} onClick={()=>move(1)}>›</button>
      <button type="button" aria-label="Reload" disabled={!endpoint} onClick={()=>reload(value=>value+1)}>↻</button>
      <input ref={addressField} aria-label="Project URL" value={address} placeholder="Enter a project URL" spellCheck={false} onChange={event=>setAddress(event.target.value)}/>
      <button type="button" disabled={!url} onClick={()=>void window.rivyttDesktop.copyText(page==='live'?privateServer:clean(url)).catch(()=>setError('Could not copy the address.'))}>Copy URL</button>
    </form>
    {error&&<p className="project-browser-status" role="status">{error}</p>}
    {page==='project'&&endpoint&&<span className="project-browser-status">{saved?'Saved project':'Private preview'}</span>}
    {page==='new'||!endpoint?<div className="project-browser-empty">
      <strong>Open a project page</strong>
      <button type="button" disabled={!deliveryId} onClick={()=>visit('project')}>Open latest result</button>
      <button type="button" onClick={()=>visit('live')}>Open private dev server</button>
    </div>:url?<iframe className="chat-app-preview" title="Project page" src={url} sandbox="allow-scripts allow-same-origin allow-forms"/>:
      !error&&<p className="project-browser-status" role="status">Opening project…</p>}
  </aside>;
}
