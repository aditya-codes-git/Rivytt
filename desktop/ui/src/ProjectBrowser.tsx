import {useEffect,useRef,useState} from 'react';
import './project-browser.css';

type Page='project'|'live'|'new'|'web';
export type WebState={id:string;url:string;title:string;loading:boolean;back:boolean;forward:boolean;error:string};
const privateServer='http://localhost:4173/';
const clean=(url:string)=>url.split('?')[0];
const shape={plus:'M12 5v14M5 12h14',close:'m7 7 10 10M17 7 7 17',expand:'M14 5h5v5M19 5l-5 5M10 19H5v-5m0 5 5-5',
  split:'M4 6h16v12H4zM12 6v12',back:'M19 12H5m6-6-6 6 6 6',forward:'M5 12h14m-6-6 6 6-6 6',
  reload:'M19 7v5h-5m5 0a7 7 0 1 0-2 5',go:'M5 12h14m-6-6 6 6-6 6',
  copy:'M9 9h11v11H9zM15 9V4H4v11h5'};
function BrowserIcon({name}:{name:keyof typeof shape}){
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shape[name]}/></svg>;
}

export function ProjectBrowser({id,name,deliveryId,saved,onClose,expanded,onExpand,visible}:{id:string;name:string;deliveryId?:string;saved:boolean;onClose:()=>void;expanded:boolean;onExpand:()=>void;visible:boolean}){
  const [tabs,setTabs]=useState([{id:0,history:[deliveryId?'project':'new'] as Page[],index:0}]);
  const [active,setActive]=useState(0),[address,setAddress]=useState(''),[url,setUrl]=useState(''),[error,setError]=useState('');
  const [revision,reload]=useState(0);
  const next=useRef(1),lease=useRef(''),previousDelivery=useRef(deliveryId);
  const projectAddress=useRef('');
  const addressField=useRef<HTMLInputElement>(null);
  const viewport=useRef<HTMLDivElement>(null);
  const webTabs=useRef(new Map<number,string>());
  const [web,setWeb]=useState<Record<string,WebState>>({});
  const tab=tabs.find(tab=>tab.id===active)??tabs[0],page=tab.history[tab.index];
  const endpoint=page==='project'?deliveryId:page==='live'?privateServer:undefined;
  const webId=page==='web'?webTabs.current.get(tab.id):undefined;
  const state=webId?web[webId]:undefined;
  const browser=window.rivyttDesktop.browser;
  useEffect(()=>window.rivyttDesktop.onBrowserState(value=>setWeb(previous=>({...previous,[value.id]:value}))),[]);
  useEffect(()=>()=>{for(const key of webTabs.current.values())void browser({id:key,op:'close'}).catch(()=>{});webTabs.current.clear();},[]);
  useEffect(()=>{
    if(!visible||!webId||!viewport.current)return;
    const node=viewport.current;
    let frame=0;
    const send=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const {x,y,width,height}=node.getBoundingClientRect();
        const covered=document.querySelector('dialog[open], .flyout-options, .app[data-resizing=true]');
        void browser({id:webId,op:'viewport',bounds:covered?null:{x,y,width,height}}).catch(()=>{});
      });
    };
    const size=new ResizeObserver(send),overlays=new MutationObserver(send);
    size.observe(node);
    overlays.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-resizing']});
    window.addEventListener('resize',send);send();
    return()=>{size.disconnect();overlays.disconnect();window.removeEventListener('resize',send);cancelAnimationFrame(frame);void browser({id:webId,op:'viewport',bounds:null}).catch(()=>{});};
  },[webId,visible]);
  useEffect(()=>{if(state?.url)setAddress(state.url);},[webId,state?.url]);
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
  async function navigateHistory(by:number){
    if(webId&&await browser({id:webId,op:by<0?'back':'forward'}))return;
    if(tab.index+by>=0&&tab.index+by<tab.history.length)move(by);
  }
  function addTab(){
    if(tabs.length>=12)return;
    const key=next.current++;
    setTabs(rows=>[...rows,{id:key,history:['new'],index:0}]);setActive(key);setAddress('');
    requestAnimationFrame(()=>addressField.current?.focus());
  }
  function closeTab(key:number){
    const native=webTabs.current.get(key);
    if(native){void browser({id:native,op:'close'}).catch(()=>{});webTabs.current.delete(key);}
    const left=tabs.filter(item=>item.id!==key);
    if(!left.length){setTabs([{id:0,history:[deliveryId?'project':'new'],index:0}]);setActive(0);onClose();return;}
    setTabs(left);
    if(active===key){setActive(left[0].id);setAddress('');}
  }
  function openWeb(value:string){
    try{
      const target=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value)?value:'https://'+value);
      if(!['http:','https:'].includes(target.protocol)||target.username||target.password)throw Error('Enter an HTTP or HTTPS address.');
      const key=webTabs.current.get(tab.id)||crypto.randomUUID();
      webTabs.current.set(tab.id,key);
      if(page!=='web')visit('web');
      setAddress(target.href);setError('');
      void browser({id:key,op:'navigate',url:target.href}).catch(reason=>setError((reason as Error).message));
    }catch{setError('Enter an HTTP or HTTPS address.');}
  }
  return <aside id="project-browser" hidden={!visible} className="project-browser" aria-label="Project browser">
    <div className="project-browser-tabs">
      <div role="tablist" aria-label="Browser tabs">{tabs.map(item=><div key={item.id} className="project-browser-tab" data-active={tab.id===item.id}>
        <button type="button" role="tab" aria-selected={tab.id===item.id} onClick={()=>{if(active!==item.id){setActive(item.id);setAddress('');}}}>{item.history[item.index]==='project'?name:item.history[item.index]==='live'?'Dev server':item.history[item.index]==='web'?web[webTabs.current.get(item.id)||'']?.title||'Web page':'New tab'}</button>
        <button type="button" aria-label="Close tab" title="Close tab" onClick={()=>closeTab(item.id)}><BrowserIcon name="close"/></button>
      </div>)}</div>
      <button type="button" aria-label="New tab" title="New tab" disabled={tabs.length>=12} onClick={addTab}><BrowserIcon name="plus"/></button>
      <button className="project-browser-expand" type="button" aria-label={expanded?'Split view':'Expand browser'} title={expanded?'Split view':'Expand browser'} onClick={onExpand}><BrowserIcon name={expanded?'split':'expand'}/></button>
      <button type="button" aria-label="Collapse browser pane" title="Collapse browser pane" aria-expanded={visible} onClick={onClose}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M15.5 6v12"/></svg></button>
    </div>
    <form className="project-browser-toolbar" onSubmit={event=>{
      event.preventDefault();
      const value=addressField.current?.value.trim()||'';
      if(projectAddress.current&&projectAddress.current===value){visit('project');return;}
      if(/^http:\/\/(?:localhost|127\.0\.0\.1):4173\/?$/.test(value)){visit('live');return;}
      openWeb(value);
    }}>
      <button type="button" aria-label="Back" title="Back" disabled={!tab.index&&!state?.back} onClick={()=>void navigateHistory(-1)}><BrowserIcon name="back"/></button>
      <button type="button" aria-label="Forward" title="Forward" disabled={tab.index===tab.history.length-1&&!state?.forward} onClick={()=>void navigateHistory(1)}><BrowserIcon name="forward"/></button>
      <button type="button" aria-label="Reload" title="Reload" disabled={!endpoint&&!webId} onClick={()=>webId?void browser({id:webId,op:'reload'}):reload(value=>value+1)}><BrowserIcon name="reload"/></button>
      <input ref={addressField} aria-label="Project URL" value={address} placeholder="Enter a URL" spellCheck={false} onFocus={event=>event.target.select()} onChange={event=>setAddress(event.target.value)}/>
      <button type="submit" aria-label="Go to address" title="Go to address"><BrowserIcon name="go"/></button>
      <button type="button" aria-label="Copy URL" title="Copy URL" disabled={!url&&!state?.url} onClick={()=>void window.rivyttDesktop.copyText(state?.url||(page==='live'?privateServer:clean(url))).catch(()=>setError('Could not copy the address.'))}><BrowserIcon name="copy"/></button>
    </form>
    {error&&<p className="project-browser-status" role="status">{error}</p>}
    {page==='web'?<>{state?.error&&<p role="status" className="project-browser-status">{state.error}</p>}<div className="project-browser-native" ref={viewport}/></>:
    page==='new'||!endpoint?<div className="project-browser-empty">
      <strong>Open</strong>
      <div className="project-browser-shortcuts">
        <button type="button" disabled={!deliveryId} onClick={()=>visit('project')}>Latest result</button>
        <button type="button" onClick={()=>visit('live')}>Dev server</button>
      </div>
    </div>:url?<iframe className="chat-app-preview" title={saved?'Project page':'Private project preview'} src={url} sandbox="allow-scripts allow-same-origin allow-forms"/>:
      !error&&<p className="project-browser-status" role="status">Opening project…</p>}
  </aside>;
}
