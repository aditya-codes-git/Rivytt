import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Accounts} from './Accounts';
import {ProjectPermission} from './AutoGoal';
import type {AccountSyncAction, AccountSyncStatus, Desktop} from './types';
import './settings-page.css';

type Setter = (value:boolean)=>void;
export type SettingsPageProps = React.ComponentProps<typeof Accounts> & {
  initial:'settings'|'accounts'|'sync';
  theme:'dark'|'light';
  setTheme:(theme:'dark'|'light')=>void;
  effects:boolean; setEffects:Setter;
  formatted:boolean; setFormatted:Setter;
  connected:boolean; setConnected:Setter;
  rangeContext:boolean; setRangeContext:Setter;
  projectId?:string; goalRefresh:number;
  notice?:string;
  onClose:()=>void; onAutomations:()=>void;
  onVoice:()=>void; onRestored:()=>Promise<void>;
  chatCount:number; onDeleteChats:()=>void;
};
const api=window.rivyttDesktop;
const categories=[
  ['General','appearance theme dark light animations motion messages markdown format assistant replies sessions'],
  ['Account & Sync','rivytt google login chat backup restore cloud'],
  ['Agents','accounts chatgpt google codex antigravity sign in login profiles connect rename'],
  ['Permissions','project automations approval context sharing source files ranges privacy execution'],
  ['Dictation','microphone offline whisper audio speech voice setup'],
  ['Shortcuts','keyboard navigation key bindings commands'],
  ['This computer','tools readiness cli installation ollama node git local models advanced policy'],
  ['Storage','backup restore recovery delete all chats clear history']
] as const;
type Section=typeof categories[number][0];
const icons={
  'Account & Sync':'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  General:'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h12m4 0h2 M7 4h4v4H7z M15 10h4v4h-4z M13 16h4v4h-4z',
  Agents:'M12 7V3H9M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM8 12v3m8-3v3M1 12v3m22-3v3',
  Permissions:'M12 2 4 5v6c0 5 3 9 8 11 5-2 8-6 8-11V5zM8 12l3 3 5-6',
  Dictation:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 1 0 14 0v-1M12 19v3m-4 0h8',
  Shortcuts:'M3 5h18q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V6q0-1 1-1ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  'This computer':'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 17v4m-5 0h10',
  Storage:'M4 6a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0Zm0 0v12a8 3.5 0 1 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
  Search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  Back:'M20 12H4m7-7-7 7 7 7',
  Close:'M6 6l12 12M6 18 18 6'
};
function Glyph({name}:{name:keyof typeof icons}){
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

function Group({title,children}:{title:string;children:React.ReactNode}){
  return <section className="settings-group"><h2>{title}</h2><div className="settings-rows">{children}</div></section>;
}
type RowProps={title:string;hint?:string};
function Row({title,hint,children}:RowProps&{children?:React.ReactNode}){
  return <div className="setting-row"><div>{title}{hint&&<small>{hint}</small>}</div>{children}</div>;
}
function AccountSync(){
  const [status,setStatus]=useState<AccountSyncStatus>();
  const [active,setActive]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    let current=true;
    const refresh=()=>void api.accountSync('status').then(value=>{if(current)setStatus(value);},()=>{if(current)setError('Could not open Rivytt account settings.');});
    refresh();
    const timer=setInterval(refresh,1000);
    return()=>{current=false;clearInterval(timer);};
  },[]);
  async function act(action:AccountSyncAction){
    setActive(true);setError('');
    try{setStatus(await api.accountSync(action));}
    catch{setError('Could not complete the Rivytt account action. Try again.');}
    finally{setActive(false);}
  }
  const disabled=active||!status||status.busy;
  return <>
    <Group title="Rivytt account">
      <Row title={status?.signedIn ? status.email || 'Signed in' : 'Sign in to Rivytt'}
        hint={status?.pending ? 'Finish signing in in your browser.' : 'Use a Rivytt account to back up and restore chats.'}>
        <button type="button" disabled={disabled} onClick={()=>void act(status?.signedIn?'sign-out':status?.pending?'cancel':'sign-in')}>
          {status?.signedIn?'Sign out':status?.pending?'Cancel sign-in':'Continue with Google'}
        </button>
      </Row>
    </Group>
    {status?.signedIn&&<Group title="Chat backup">
      <Row title="Back up chats" hint="Replace this account’s cloud backup with chats from this device.">
        <button type="button" disabled={disabled} onClick={()=>void act('backup')}>Back up now</button>
      </Row>
      <Row title="Restore chats" hint="Add standalone copies from your backup. Local chats are kept.">
        <button type="button" disabled={disabled} onClick={()=>void act('restore')}>Restore chats</button>
      </Row>
    </Group>}
    {(error||status?.notice)&&<p role="status">{error||status?.notice}</p>}
  </>;
}

function Toggle({title,hint,value,onChange,disabled}:RowProps&{value:boolean;onChange:Setter;disabled?:boolean}){
  return <label className="setting-row">
    <span>{title}{hint&&<small>{hint}</small>}</span>
    <input aria-label={title} type="checkbox" role="switch" checked={value} disabled={disabled} onChange={e=>onChange(e.currentTarget.checked)}/>
  </label>;
}

const shortcuts=[
  ['Search commands and tasks','Ctrl + P'],['Focus composer','Ctrl + K'],['Choose agent and model','Ctrl + Shift + M'],['Send message','Enter'],['New line','Shift + Enter'],
  ['Chat','Alt + 1'],['Changes','Alt + 2'],['Checks','Alt + 3'],['Board','Alt + 4'],['Workspace','Alt + 5'],['Dismiss','Esc']
];

export function SettingsPage(props:SettingsPageProps){
  const {initial,projectId,goalRefresh,onClose,job,working}=props;
  const dialog=useRef<HTMLDialogElement>(null), content=useRef<HTMLDivElement>(null);
  const [section,setSection]=useState<Section>(initial==='accounts'?'Agents':initial==='sync'?'Account & Sync':'General');
  const [search,setSearch]=useState('');
  const [readiness,setReadiness]=useState<Awaited<ReturnType<Desktop['readiness']>>>();
  const terms=search.toLowerCase().trim().split(/\s+/);
  const results=categories.filter(([name,tags])=>terms.every(term=>(name.toLowerCase()+' '+tags).includes(term)));
  const current=results.some(([name])=>name===section)?section:results[0]?.[0];
  useLayoutEffect(()=>{
    const panel=dialog.current!;
    panel.showModal();
    return ()=>panel.close();
  },[]);
  useEffect(()=>{content.current?.scrollTo(0,0);},[current]);
  function choose(name:Section){
    setSection(name);setSearch('');
  }
  return <dialog className="settings-page modal" ref={dialog} aria-label="Settings" onCancel={onClose}
    onKeyDown={event=>{
      if(event.key==='Escape'){
        event.stopPropagation();
        if(search){event.preventDefault();setSearch('');}
      }else if(event.ctrlKey||event.metaKey)event.stopPropagation();
    }}>
    <aside className="settings-rail">
      <div className="settings-brand"><img src="./rivytt-glass.png" alt=""/>Rivytt</div>
      <label className="settings-search"><Glyph name="Search"/>
        <input type="search" aria-label="Search settings" placeholder="Search settings" value={search} onChange={event=>setSearch(event.target.value)}
          onKeyDown={event=>{if(event.key==='Enter'&&current){event.preventDefault();choose(current);content.current?.focus();}}}/>
      </label>
      <nav className="settings-nav" aria-label="Settings categories">
        {results.map(([name])=><button key={name} aria-current={current===name?'page':undefined} onClick={()=>choose(name)}><Glyph name={name}/>{name}</button>)}
      </nav>
      <button type="button" className="settings-back" onClick={onClose}><Glyph name="Back"/>Back</button>
    </aside>
    <section className="settings-surface">
      <header><h1>{current||'Settings'}</h1><button aria-label="Close dialog" title="Close settings" onClick={onClose}><Glyph name="Close"/></button></header>
      <div className="settings-scroll" ref={content} tabIndex={0} role="region" aria-label={current||'Search results'}>
        <div className="settings-content">
          {props.notice&&<p role="status">{props.notice}</p>}
          {!current&&<p role="status">No settings found. Try another search.</p>}
          {current==='General'&&<>
            <Group title="Appearance">
              <Row title="Theme"><select aria-label="Color theme" id="color-theme" value={props.theme} onChange={event=>props.setTheme(event.target.value as 'dark'|'light')}>
                <option value="dark">Dark</option><option value="light">Light</option>
              </select></Row>
              <Toggle title="Interface animations" hint="Follows your reduced motion preference." value={props.effects} onChange={props.setEffects}/>
            </Group>
            <Group title="Chat">
              <Toggle title="Format assistant replies" hint="Show Markdown, code blocks and tables." value={props.formatted} onChange={props.setFormatted}/>
              <Toggle title="Use connected Codex threads" hint="Supported versions stream replies and keep the thread open." value={props.connected} onChange={props.setConnected} disabled={working}/>
            </Group>
          </>}
          {current==='Account & Sync'&&<AccountSync/>}
          {current==='Agents'&&<Accounts profiles={props.profiles} setProfiles={props.setProfiles} job={job} working={working}/>}
          {current==='Permissions'&&<>
            <Group title="Source sharing">
              <Toggle title="Use line ranges for discussion context" hint="Turn off to share whole files. Changes require fresh approval." value={props.rangeContext} onChange={props.setRangeContext} disabled={working}/>
              {projectId&&<ProjectPermission key={projectId} id={projectId} refresh={goalRefresh} disabled={working}/>}
            </Group>
            <Group title="Project">
              <Row title="Automations" hint={!projectId?'Open a project to manage its automations.':undefined}>
                <button disabled={!projectId||working} onClick={props.onAutomations}>Manage automations</button>
              </Row>
            </Group>
          </>}
          {current==='Dictation'&&<Group title="Voice input">
            <Row title="Local transcription" hint="Set up Whisper on this computer."><button onClick={props.onVoice} disabled={working}>Voice setup</button></Row>
            <Row title="Dictate a request" hint="Use the microphone in the composer. Review the transcript before sending."/>
          </Group>}
          {current==='Shortcuts'&&<Group title="Keyboard shortcuts">
            {shortcuts.map(([action,keys])=><Row key={action} title={action}><kbd>{keys}</kbd></Row>)}
          </Group>}
          {current==='This computer'&&<>
            <Group title="Local tools">
              <Row title="Installed tools" hint="Check command line tools and local models.">
                <button disabled={working} onClick={()=>void job('Checking local tools…',async()=>setReadiness(await api.readiness()))}>Check readiness</button>
              </Row>
              {readiness&&<div role="status">
                <Row title="Git"><span>{readiness.git?'Ready':'Install Git for Windows'}</span></Row>
                <Row title="Antigravity"><span>{readiness.antigravity?'Ready':'Install Antigravity CLI (agy)'}</span></Row>
                <Row title="Codex"><span>{readiness.codex?'Ready':'Install Codex CLI'}</span></Row>
                <Row title="Node"><span>{readiness.node}</span></Row>
                <Row title="Ollama"><span>{readiness.ollama.join(', ')||'No local models detected'}</span></Row>
              </div>}
            </Group>
            <Group title="Advanced">
              <Row title="Local jobs" hint="Scheduler policies control local jobs. Chat uses the selected account.">
                <button disabled={working} onClick={()=>void job('Opening policy tools…',async()=>{await api.advanced();})}>Open legacy policy tools</button>
              </Row>
              <Row title="Updates" hint="Unsigned build. Automatic updates are off."/>
            </Group>
          </>}
          {current==='Storage'&&<><Group title="Chat history">
            <Row title="Delete all chats" hint="Clears local chat history. Projects, files and cloud backups stay available.">
              <button className="delete-chat-history" disabled={working||!props.chatCount} onClick={props.onDeleteChats}>Delete all chats</button>
            </Row>
          </Group><Group title="Recovery">
            <Row title="Backups" hint="Verify a backup before restoring saved runs.">
              <button disabled={working} onClick={()=>void job('Verifying backup…',async()=>{if((await api.restore())?.restored)await props.onRestored();})}>Restore verified backup</button>
            </Row>
          </Group></>}
        </div>
      </div>
    </section>
  </dialog>;
}
