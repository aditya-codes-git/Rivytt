import {Automations} from './Automations';
import {Commands} from './Commands';
import {suggestedMode} from './mode';

import {SelectiveReview} from './SelectiveReview';
import {LocalEditor} from './LocalEditor';
import {taskAttention,boardState,rankAttention} from './task-view';
import {watchTranscript} from './watch-transcript';
import React, { useEffect, useRef, useState,useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import type { Conversation, Desktop, Packet, Plan, Profile, Recent, Repository, Run, Selection,ProviderCapabilities } from './types';
import './theme.css';
import './workspace.css';
import './orchestrator-workspace.css';
import {TaskSummary,TaskFiles,TaskBrowser,WorkSummary,TaskBoard} from './WorkspacePanels';
import {plannedFiles} from './task-view';
import { DependencyMap } from './DependencyMap';
import { runTitle, runGuidance } from './run-state';
import { SourceControl } from './SourceControl';
import {SettingsPage} from './SettingsPage';
import {Flyout} from './Flyout';
import './desktop-shell.css';
import { AccountPicker } from './AccountPicker';
import {PermissionPicker,type PermissionMode} from './PermissionPicker';
import { MessageView } from './MessageView';
import { ChangeDiff } from './ChangeDiff';
import {ContextSelection} from './ContextSelection';
import {ProjectNavigation} from './ProjectNavigation';
import type {SavedProject} from './types';
import {PaneResizer} from './PaneResizer';
import type {ContextRange} from './types';
import type {TurnCommand,ContextCommand,QueueCommand} from './turn-command.generated';
type SendCommand = Extract<TurnCommand, {action:'send'}>;
type ProjectKind = 'folder'|'git'|'create'|'standalone';

import {PrivateCheck} from './PrivateCheck';
const api: Desktop = window.rivyttDesktop;
const compactNavigation = window.matchMedia('(max-width: 900px)');
const overlayInspector = window.matchMedia('(max-width: 1240px)');
document.documentElement.dataset.theme=localStorage.getItem('rivytt-theme')==='light'?'light':'dark';
import {AutoGoal,goalCall,type Submission} from './AutoGoal';
import {DevPreview} from './DevPreview';
const AdvancedWorkspace=React.lazy(()=>import('./AdvancedWorkspace').then(m=>({default:m.AdvancedWorkspace})));
const TaskTerminal=React.lazy(()=>import('./TaskTerminal').then(m=>({default:m.TaskTerminal})));
const turnCall = <T,>(command:TurnCommand) => api.workspace(command) as Promise<T>;
const contextCall = <T,>(command:ContextCommand) => api.workspace(command) as Promise<T>;
function TurnElapsed({start}:{start:number}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const tick=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(tick);},[]);
  return <small aria-live="off">{Math.max(0,Math.floor((now-start)/1000))}s</small>;
}
const call = <T,>(action:string, data:Record<string,unknown> = {}) => api.workspace({action,...data}) as Promise<T>;
const label = (value?:string) => (value || 'Waiting').replaceAll('_',' ').replace(/^./, letter => letter.toUpperCase());
const emptySelection:Selection = {readPaths:[],writePaths:[],checks:[],newPaths:[]};
const paths:Record<string,string> = {
  back:'m15 5-7 7 7 7',forward:'m9 5 7 7-7 7',search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',board:'M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z',
  menu:'M4 6h16M4 12h16M4 18h16',
  plus:'M12 5v14M5 12h14', chat:'M4 4h16v12H9l-5 4V4Z', folder:'M3 6h7l2 2h9v12H3V6Z',
  agent:'M8 4h8v4h4v12H4V8h4V4Zm0 9h.01M16 13h.01M8 17h8', file:'M6 3h8l4 4v14H6V3Zm8 0v5h4M9 12h6M9 16h6',
  check:'m5 12 4 4L19 6', settings:'M4 7h16M4 17h16M8 4v6M16 14v6', close:'m6 6 12 12M6 18 18 6',
  send:'M12 20V4m-7 7 7-7 7 7',
  bell:'M18 9a6 6 0 0 0-12 0c0 5-2 6-3 8h18c-1-2-3-3-3-8M10 20q2 3 4 0',
  dial:'M4 18a10 10 0 1 1 16 0M12 14l5-6M11 15a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  clock:'M17 5a9 9 0 1 0 3 11M12 7v5l3 2M20 2v6M17 5h6',
  shield:'M12 3 4 6v5q0 6 8 10 8-4 8-10V6ZM9 12l2 2 4-5',
  gear:'M10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5L7 6l2-1ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0', chevron:'m9 6 6 6-6 6', branches:'M6 3v12a3 3 0 0 0 3 3h9M15 15l3 3-3 3M6 9h9a3 3 0 0 0 3-3V3',
  pause:'M8 5v14M16 5v14', play:'m8 4 12 8-12 8V4Z', stop:'M6 6h12v12H6V6Z', history:'M4 4v6h6M4 10a8 8 0 1 1 0 5M12 7v5l3 2',
  panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM10 4v16', expand:'m8 3-5 5M3 3h5M3 3v5m13 13 5-5M21 21h-5M21 21v-5', warning:'m12 3 10 18H2L12 3Zm0 6v5m0 3v.01',
};
function Icon({name,size=20}:{name:string;size?:number}) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.file}/></svg>; }
function Button({icon,children,...props}:React.ButtonHTMLAttributes<HTMLButtonElement>&{icon?:string}) {return <button type="button" title={typeof children==='string'?children:props['aria-label']} aria-label={typeof children==='string'?children:undefined} {...props}>{icon && <Icon name={icon}/>} {children!==undefined&&<span className="button-label">{children}</span>}</button>;}

function App() {
  const setConversation=(current:Conversation|null)=>setConversationState(previous=>{
    if(current&&previous?.id===current.id&&current.sourceEpoch&&previous.sourceEpoch===current.sourceEpoch&&(previous.viewSequence||0)>(current.viewSequence||0))return previous;
    return current;
  });
  const [list,setList] = useState<Recent[]>([]), [legacy,setLegacy] = useState<Recent[]>([]), [profiles,setProfiles] = useState<Profile[]>([]);
  const [projects,setProjects]=useState<SavedProject[]>([]);
  const listVersion=useRef(0);
  const [conversation,setConversationState] = useState<Conversation|null>(null), [repo,setRepo] = useState<Repository|null>(null), [run,setRun] = useState<Run|null>(null);
  const [selection,setSelection] = useState<Selection>(emptySelection), [text,setText] = useState(()=>localStorage.getItem('rivytt-home-draft')||''), [mode,setMode] = useState<SendCommand['mode']>('ask'), [profile,setProfile] = useState('');
  const homeDraft=useRef(text);
  const [help,setHelp]=useState(false);
  const [projectPicker,setProjectPicker]=useState<'browse'|'send'|null>(null);
  const [autoTask,setAutoTask]=useState('home'),[goalRefresh,setGoalRefresh]=useState(0);
  const auto=autoTask===(conversation?.id??'home')&&!conversation?.importedScheduler&&!conversation?.standalone;
  const [pinVersion,refreshPin]=useState(0);
  const policy='auto' as const;
  const [homePermission,setHomePermission]=useState<PermissionMode>('auto');
  const homePermissionChosen=useRef(false);
  const steering=useRef(false);
  const canSteer=conversation?.busy&&conversation.turn?.status==='waiting'&&conversation.turn.steerable;
  const autoPin=auto?(conversation&&localStorage.getItem('rivytt-account:'+conversation.id)||profile):'';
  const [dictating,setDictating]=useState(false);
  const [verifiedRepair,setVerifiedRepair]=useState<{task:string;id:string}|null>(null);
  const voiceOwner=useRef('');
  useEffect(()=>()=>{
    if(voiceOwner.current){voiceOwner.current='';void api.voice('cancel').catch(()=>{});}
  },[conversation?.id]);
  async function dictate(action:'open'|'settings'){
    if(dictating)return;
    const id=conversation?.id??'home';
    voiceOwner.current=id;setDictating(true);
    try{
      const result=await api.voice(action);
      if(!result||voiceOwner.current!==id||(selected.current??'home')!==id)return;
      if(action==='settings'){setNotice(result);return;}
      if(text.length+result.length+1>4096){setNotice('Transcript too long for this draft. Shorten it and try again.');return;}
      setText(previous=>previous===text?[text.trimEnd(),result].filter(Boolean).join(' '):previous);
      requestAnimationFrame(()=>document.getElementById('composer')?.focus());
    }catch(error){if(voiceOwner.current===id)setNotice(cleanError(error));}
    finally{voiceOwner.current='';setDictating(false);}
  }
  const [tab,setTab] = useState('Summary'), [inspector,setInspector] = useState(false), [wide,setWide] = useState(false), [loading,setLoading] = useState(''), [notice,setNotice] = useState('');
  const [compact,setCompact] = useState(compactNavigation.matches);
  const [navigationOpen,setNavigationOpen] = useState(false);
  useEffect(()=>{
    const update=()=>{setCompact(compactNavigation.matches);setNavigationOpen(false);};
    const closeOverlay=(event:MediaQueryListEvent)=>{if(event.matches)setInspector(false);};
    compactNavigation.addEventListener('change',update);
    overlayInspector.addEventListener('change',closeOverlay);
    return ()=>{compactNavigation.removeEventListener('change',update);overlayInspector.removeEventListener('change',closeOverlay);};
  },[]);
  const [modal,setModal] = useState<'accounts'|'settings'|'sync'|'history'|'automations'|null>(null), [query,setQuery] = useState(''), [packet,setPacket] = useState<Packet|null>(null), [gate,setGate] = useState<unknown>();
  const [messageCount,setMessageCount] = useState(100), [activity,setActivity] = useState(false), [effects,setEffects] = useState(localStorage.getItem('rivytt-effects') !== 'off');
  const [theme,setTheme] = useState<'dark'|'light'>(localStorage.getItem('rivytt-theme')==='light'?'light':'dark');
  const [formatted,setFormatted]=useState(localStorage.getItem('rivytt-formatted')!=='off');
  const [rangeContext,setRangeContext]=useState(localStorage.getItem('rivytt-range-context')!=='off');
  const [sendState,setSendState]=useState('');
  const [centerView,setCenterView]=useState<'Chat'|'Changes'|'Checks'|'Board'|'Workspace'>('Chat'),[taskQuery,setTaskQuery]=useState('');
  const history=useRef<{ids:string[];at:number}>({ids:[],at:-1}),historyBusy=useRef(false);const [,refreshHistory]=useState(0);
  const [capture,setCapture]=useState<{id:string;png:string}|null>(null);
  const [deliveryPreview,setDeliveryPreview]=useState<{id:string;png:string}|null>(null);
  const [palette,setPalette]=useState(false);
  const [pins,setPins]=useState<string[]>(()=>{
    try{const ids=JSON.parse(localStorage.getItem('rivytt-pins')||'[]');return Array.isArray(ids)?ids.filter(id=>typeof id==='string').slice(0,100):[];}catch{return [];}
  });
  useEffect(()=>{localStorage.setItem('rivytt-pins',JSON.stringify(pins));},[pins]);
  useEffect(()=>{
    const show=(e:KeyboardEvent)=>{
      if(e.key.toLowerCase()==='p'&&(e.ctrlKey||e.metaKey)&&!e.altKey){
        e.preventDefault();if(!document.querySelector('dialog[open]'))setPalette(true);
      }
    };
    window.addEventListener('keydown',show);return ()=>window.removeEventListener('keydown',show);
  },[]);
  const [editorLocked,setEditorLocked]=useState(false);
  const [filePreview,setFilePreview]=useState<ContextRange|null>(null),[fileReading,setFileReading]=useState(false);const fileRequest=useRef(0);
  const [preflight,setPreflight]=useState(false),[preflightError,setPreflightError]=useState(''),[reviewRequest,setReviewRequest]=useState(0),[contextReset,setContextReset]=useState(0);
  const savedWidth=(name:string,fallback:number,min:number,max:number)=>{const value=Number(localStorage.getItem(name));return Number.isFinite(value)&&value>=min&&value<=max?value:fallback;};
  const [navigationWidth,setNavigationWidth]=useState(()=>savedWidth('rivytt-navigation-width',232,200,340)),[detailsWidth,setDetailsWidth]=useState(()=>savedWidth('rivytt-details-width',360,320,520)),[resizing,setResizing]=useState(false);
  useEffect(()=>{localStorage.setItem('rivytt-navigation-width',String(navigationWidth));},[navigationWidth]);
  useEffect(()=>{localStorage.setItem('rivytt-details-width',String(detailsWidth));},[detailsWidth]);
  const sending=useRef(false);
  const scopeDirty=useRef(false),[contextDirty,setContextDirty]=useState(false),[citation,setCitation]=useState<ContextRange|null>(null);
  const markContextDirty=useCallback((value:boolean)=>{scopeDirty.current=value;setContextDirty(value);},[]);
  const activeRequest=useRef('');
  const submitted=useRef<{id:string;requestId:string;body:string}|null>(null);
  function acknowledgePrompt(current:Conversation){
    const draft=submitted.current;
    if(!draft||current.id!==draft.id||!current.messages.some(m=>m.role==='user'&&m.requestId===draft.requestId))return;
    submitted.current=null;
    const key='rivytt-draft:'+draft.id;
    if(localStorage.getItem(key)===draft.body)localStorage.removeItem(key);
    if(selected.current===draft.id)setText(old=>old===draft.body?'':old);
  }
  React.useLayoutEffect(()=>{if(conversation)acknowledgePrompt(conversation);},[conversation]);
  const activeTiming=useRef<{requestId:string;record:(stage:string)=>void;partial:boolean;received?:boolean}|null>(null);
  useEffect(()=>{const trace=activeTiming.current;
    if(trace&&conversation?.turn?.id===trace.requestId&&conversation.busy&&conversation.turn.output==='live'&&!trace.partial){trace.partial=true;requestAnimationFrame(()=>{trace.record('partial-response-frame');requestAnimationFrame(()=>trace.record('partial-painted'));});}
  },[conversation?.viewSequence,conversation?.turn?.output,conversation?.busy]);
  const [capabilities,setCapabilities]=useState<ProviderCapabilities|null>(null),[chosenModel,setModel]=useState(''),[chosenEffort,setEffort]=useState<SendCommand['effort']|''>('');
  const [connected,setConnected]=useState(localStorage.getItem('rivytt-connected')!=='off');
  const catalogAccount=profiles.find(item=>item.id===(auto?autoPin:profile));
  const defaultModel=catalogAccount?.provider!=='antigravity'
    ?capabilities?.models.find(item=>item.id==='gpt-6.2-sol'&&item.efforts.includes('medium'))
    :undefined;
  const model=chosenModel||defaultModel?.id||'';
  const effort=chosenEffort||((model==='gpt-6.2-sol'&&defaultModel)?'medium':'');
  const useNative=connected||Boolean(model);
  const catalogKey=catalogAccount?JSON.stringify([catalogAccount.id,catalogAccount.verifiedAt]):'';
  const [catalogRetry,retryCatalog]=useState(0);
  useEffect(()=>{setModel('');setEffort('');},[catalogKey]);
  useEffect(()=>{
    setCapabilities(null);
    if(!catalogAccount||conversation?.importedScheduler||!auto&&mode!=='ask')return;
    let disposed=false;
    void turnCall<ProviderCapabilities>({version:1,action:'provider-capabilities',profile:catalogAccount.id,requestId:crypto.randomUUID()}).then(value=>{
      if(!disposed)setCapabilities(value);
    },()=>{
      if(!disposed)setCapabilities({version:1,transport:'unknown',continuity:'reconstructed',versionLabel:'unknown',models:[],reason:'Could not load models. Retry, or check this account in Settings.'});
    });
    return()=>{disposed=true;};
  },[catalogKey,catalogRetry,Boolean(conversation?.importedScheduler),auto||mode==='ask']);
  const [sidebarCollapsed,setSidebarCollapsed] = useState(localStorage.getItem('rivytt-sidebar-collapsed')==='true');
  const [sidebarView,setSidebarView]=useState<'projects'|'source'>('projects'),[sourceWorking,setSourceWorking]=useState(false);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('rivytt-theme',theme);void api.windowTheme(theme).catch(error=>setNotice(cleanError(error)));},[theme]);
  useEffect(()=>{const saved=localStorage.getItem('rivytt-account:'+(conversation?.id||''))||localStorage.getItem('rivytt-last-account');setProfile(saved&&profiles.some(item=>item.id===saved)?saved:profiles.length===1?profiles[0].id:'');},[conversation?.id,profiles.map(item=>item.id).join(',')]);
  useEffect(()=>{localStorage.setItem('rivytt-sidebar-collapsed',String(sidebarCollapsed));},[sidebarCollapsed]);
  useEffect(()=>{localStorage.setItem('rivytt-formatted',formatted?'on':'off');},[formatted]);
  const chatScroll=useRef(0);
  const selected = useRef<string|null>(null), scroller = useRef<HTMLDivElement>(null), nearBottom = useRef(true);
  const openCitation=useCallback((messageId:string,sourceId:string)=>{const id=selected.current;if(!id)return;void contextCall<ContextRange>({version:1,action:'context-citation',id,messageId,sourceId}).then(value=>{if(selected.current===id)setCitation(value);},error=>setNotice(cleanError(error)));},[]);
  const refreshChats = async () => {
    const version=++listVersion.current;
    const [items,savedProjects]=await Promise.all([call<Recent[]>('list'),call<SavedProject[]>('projects')]);
    if(listVersion.current===version){setList(items);setProjects(savedProjects);}
  };
  const refreshList=async()=>{await Promise.all([refreshChats(),api.recent().then(setLegacy)]);};
  const job = async (title:string, action:()=>Promise<void>) => {const version=++jobVersion.current;setLoading(title);setNotice('');try{await action();}catch(error){if(version===jobVersion.current)setNotice(cleanError(error));}finally{if(version===jobVersion.current)setLoading('');}};
  const taskLoad=useRef(0),jobVersion=useRef(0);
  const [openDiffs,setOpenDiffs]=useState<string[]>([]);
  const [reviewFocus,setReviewFocus]=useState('');
  const [optionsTask,setOptionsTask]=useState('');
  const optionsVisible=!auto||optionsTask===conversation?.id;
  const centeredComposer=centerView==='Chat'&&!conversation?.messages.length&&!conversation?.hasRun;
  const composer=useRef<HTMLFormElement>(null);
  const composerLayout=useRef<{centered:boolean;top:number;animation?:Animation}|null>(null);
  React.useLayoutEffect(()=>{
    const node=composer.current?.querySelector('.composer-shell');
    if(!node||centerView!=='Chat'||!node.getClientRects().length)return;
    const previous=composerLayout.current;
    const changed=previous&&previous.centered!==centeredComposer;
    const running=previous?.animation?.playState==='running';
    if(changed)previous?.animation?.cancel();
    if(running&&!changed)return;
    const top=node.getBoundingClientRect().top;
    composerLayout.current={centered:centeredComposer,top};
    if(changed&&effects&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&Math.abs(previous.top-top)>8){
      composerLayout.current.animation=node.animate([{translate:`0 ${previous.top-top}px`},{translate:'0 0'}],
        {duration:200,easing:'cubic-bezier(.2,.75,.25,1)'});
    }
  });
  function rememberView(id:string){
    const focused=document.activeElement as HTMLElement|null;
    const focus=focused?.id==='composer'?'composer':focused?.closest('.inspector')?'inspector':focused?.closest('#main-panel-Changes')?'changes':'tab';
    localStorage.setItem('rivytt-workspace:'+id,JSON.stringify({
      center:centerView==='Board'?'Chat':centerView,tab,inspector,navigationWidth,detailsWidth,focus,openDiffs,
      scroll:centerView==='Chat'?scroller.current?.scrollTop||0:chatScroll.current
    }));
  }
  function focusView(id:string,version:number,selector:string){
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(selected.current===id&&taskLoad.current===version&&!document.querySelector('dialog[open]'))
        document.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
    }));
  }
  async function load(id:string,record=true,restoreFocus=true){
    if(conversation&&selected.current===conversation.id&&id!==conversation.id)rememberView(conversation.id);
    const version=++taskLoad.current;
    selected.current=id;
    let current:Conversation;
    try{current=await call<Conversation>('get',{id});}
    catch(error){
      if(taskLoad.current===version)selected.current=conversation?.id||null;
      throw error;
    }
    if(taskLoad.current!==version)return;
    let saved:Record<string,unknown>={};
    try{saved=JSON.parse(localStorage.getItem('rivytt-workspace:'+id)||'{}')||{};}catch{/* Fall back to defaults. */}
    const center=current.standalone?'Chat':saved.center==='Changes'||saved.center==='Checks'||saved.center==='Workspace'&&!current.importedScheduler?saved.center:'Chat';
    const restoredTab=typeof saved.tab==='string'?saved.tab:localStorage.getItem('rivytt-pane:'+id)||'Summary';
    if(record&&history.current.ids[history.current.at]!==id){
      history.current={ids:[...history.current.ids.slice(0,history.current.at+1),id],at:history.current.at+1};
      refreshHistory(value=>value+1);
    }
    markContextDirty(false);setReviewFocus('');setModel('');setEffort('');setCitation(null);setFilePreview(null);fileRequest.current++;setFileReading(false);setCenterView(center);
    setPartner('');setRun(null);setRepo(null);setPacket(null);setGate(undefined);setMessageCount(100);
    setOpenDiffs(Array.isArray(saved.openDiffs)?saved.openDiffs.filter((path):path is string=>typeof path==='string').slice(0,40):[]);
    chatScroll.current=typeof saved.scroll==='number'?Math.max(0,saved.scroll):0;
    nearBottom.current=!chatScroll.current;
    if(typeof saved.navigationWidth==='number')setNavigationWidth(Math.max(200,Math.min(340,saved.navigationWidth)));
    if(typeof saved.detailsWidth==='number')setDetailsWidth(Math.max(320,Math.min(520,saved.detailsWidth)));
    setAutoTask((localStorage.getItem('rivytt-auto:'+id)??(current.messages.length?'off':'on'))==='on'?id:'');
    setConversation(current);setMode(current.hasRun?'plan':'ask');setPreflight(false);setNavigationOpen(false);
    setInspector(!current.standalone&&!overlayInspector.matches&&saved.inspector===true);
    setSelection(current.contextSuggestion||current.selection);
    const savedDraft=localStorage.getItem('rivytt-draft:'+id)||'';
    const prior=current.messages.at(-2);
    // Older versions kept the submitted prompt after a failed turn. Edit prompt restores it.
    const duplicate=current.messages.at(-1)?.status==='error'&&prior?.role==='user'&&prior.text===savedDraft;
    setText(duplicate?'':savedDraft);setTab(restoredTab);
    const discovered=await call<Repository|null>('repository',{id});
    if(taskLoad.current!==version)return;
    setRepo(discovered);
    if(!current.hasRun&&localStorage.getItem('rivytt-auto:'+id)!=='on'){
      const manual=localStorage.getItem('rivytt-mode:'+id) as SendCommand['mode']|null;
      setMode(manual&&['ask','plan','split','repair','node','build','vite','http'].includes(manual)?manual:discovered?.empty?'build':'ask');
    }
    if(current.hasRun){
      const snapshot=await call<Run>('snapshot',{id});
      if(taskLoad.current!==version)return;
      setRun(snapshot);
    }
    const target=saved.focus==='inspector'&&saved.inspector&&!overlayInspector.matches?'#workspace-inspector [role=tab][aria-selected=true]':
      center==='Changes'?'#changes-heading':center==='Checks'?'#checks-heading':saved.focus==='tab'?'#main-tab-Chat':'#composer';
    if(restoreFocus&&center!=='Workspace')focusView(id,version,target);
  }
  useEffect(()=>{
    const id=conversation?.id;
    if(!id)return;
    const persist=()=>{if(selected.current===id&&centerView!=='Board')rememberView(id);};
    document.addEventListener('visibilitychange',persist);
    return()=>document.removeEventListener('visibilitychange',persist);
  },[conversation?.id,centerView,tab,inspector,navigationWidth,detailsWidth,openDiffs]);
  const [homeReady,setHomeReady]=useState(false);
  useEffect(()=>{
    if(!homeReady||loading)return;
    if(!selected.current&&!document.querySelector('dialog[open]'))document.getElementById('composer')?.focus();
    setHomeReady(false);
  },[homeReady,loading]);
  useEffect(()=>{void job('Opening workspace…',async()=>{
    await refreshList();
    const accounts=await api.profiles();setProfiles(accounts);if(accounts.length===1)setProfile(accounts[0].id);
    const resume=localStorage.getItem('rivytt-resume-workspace');
    if(resume){
      try{await load(resume);}
      catch{localStorage.removeItem('rivytt-resume-workspace');}
    }
    if(!selected.current)setHomeReady(true);
  });},[]);
  useEffect(()=>{
    if(!conversation||selected.current!==conversation.id)return;
    if(centerView==='Workspace'){
      localStorage.setItem('rivytt-resume-workspace',conversation.id);
      rememberView(conversation.id);
    }else localStorage.removeItem('rivytt-resume-workspace');
  },[conversation?.id,centerView,tab,inspector,navigationWidth,detailsWidth]);
  useEffect(()=>{
    const watcher=watchTranscript(()=>selected.current,(id,cursor)=>call('transcript-sync',{id,cursor}),current=>{
      const trace=activeTiming.current;
      if(trace&&!trace.received&&!trace.partial&&current.turn?.id===trace.requestId&&current.busy&&current.turn.output==='live'){
        trace.received=true;trace.record('partial-received');
      }
      setConversation(current);
    });
    let listTimer:ReturnType<typeof setTimeout>|undefined;
    const refreshAttention=()=>{
      clearTimeout(listTimer);
      listTimer=setTimeout(()=>void refreshChats().catch(()=>{}),180);
    };
    const unsubscribe=api.onConversationChanged?.(id=>{
      if(id==='!core-paused')setNotice('Recovery paused after repeated Core exits. Restart Rivytt.');
      else if(id==='!core-restarting')setNotice('Core reconnecting. Inspect Recovery in Checks before retrying.');
      else if(id==='!github-change'||id==='!chat-restore')refreshAttention();
      else if(!id.startsWith('!')){watcher.changed(id);refreshAttention();}
    });
    return()=>{clearTimeout(listTimer);watcher.stop();unsubscribe?.();};
  },[]);
  useEffect(()=>{const stable=Boolean(run&&(run.git?.published||run.git?.cancelled||['failed','unresolved','cancelled'].includes(run.state)||(!run.git&&run.state==='passed')));
    if(!conversation || (!conversation.hasRun && !conversation.busy && !loading && conversation.delivery?.state!=='running') || (stable&&!loading&&conversation.delivery?.state!=='running'))return;
    const id=conversation.id;let stopped=false,inFlight=false;
    let dirty=false;
    const refresh=async()=>{if(stopped)return;if(inFlight){dirty=true;return;}inFlight=true;
      try{const current=await call<Conversation>('get',{id});if(stopped||selected.current!==id)return;setConversation(current);
        if(current.hasRun){const snapshot=await call<Run>('snapshot',{id});if(!stopped&&selected.current===id)setRun(snapshot);}
      }catch(error){if(!stopped)setNotice(cleanError(error));}finally{inFlight=false;if(dirty&&!stopped){dirty=false;void refresh();}}
    };
    const unsubscribe=api.onConversationChanged?.(name=>{if(name===id&&conversation.delivery?.state==='running'||name==='!runtime'&&conversation.hasRun)void refresh();});
    const timer=setInterval(refresh,api.onConversationChanged?5000:1500);
    return()=>{stopped=true;clearInterval(timer);unsubscribe?.();};
  },[conversation?.id,conversation?.hasRun,conversation?.delivery?.state,conversation?.busy,Boolean(loading),run?.git?.published,run?.state]);
  const lastMessage=conversation?.messages.at(-1);
  const transcriptMarker=useRef({id:'',content:undefined as string|undefined,count:0,delivery:undefined as string|undefined});
  React.useLayoutEffect(()=>{
    const next={id:conversation?.id||'',count:conversation?.messages.length||0,
      content:lastMessage?.text,delivery:conversation?.delivery?.state};
    const prior=transcriptMarker.current;
    transcriptMarker.current=next;
    const changed=prior.id===next.id&&(next.count>prior.count||next.content!==prior.content||next.delivery==='complete'&&prior.delivery!=='complete');
    if(prior.id!==next.id)setActivity(false);
    if(centerView!=='Chat'){if(changed)setActivity(true);return;}
    const node=scroller.current;
    if(!node)return;
    node.scrollTop=nearBottom.current?node.scrollHeight:chatScroll.current;
    if(changed)setActivity(!nearBottom.current);
  },[centerView,conversation?.id,conversation?.messages.length,lastMessage?.text,conversation?.turn?.output,
    conversation?.delivery?.stage,conversation?.delivery?.state,conversation?.decision?.nonce,deliveryPreview?.png,loading]);
  useEffect(()=>{document.documentElement.dataset.effects=effects?'on':'off';localStorage.setItem('rivytt-effects',effects?'on':'off');},[effects]);
  useEffect(()=>{
    if(conversation?.id)localStorage.setItem('rivytt-draft:'+conversation.id,text);
    else{homeDraft.current=text;localStorage.setItem('rivytt-home-draft',text);}
  },[conversation?.id,text]);
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key==='k'){event.preventDefault();setCenterView('Chat');requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('#composer')?.focus());}if(event.key==='Escape'){setModal(null);setPacket(null);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const handoff=useRef('');
  function openHome(deleted=false){
    if(working&&!deleted)return;
    if(!conversation&&centerView==='Chat'){setSidebarView('projects');setNavigationOpen(false);document.getElementById('composer')?.focus();return;}
    if(conversation&&!deleted)rememberView(conversation.id);
    setSelection(emptySelection);setReviewFocus('');setPreflight(false);setOptionsTask('');setModel('');setEffort('');setPacket(null);setGate(undefined);setPartner('');
    ++taskLoad.current;
    selected.current=null;handoff.current='';
    setConversation(null);setRepo(null);setRun(null);setNotice('');setAutoTask('home');setMode('ask');
    setInspector(false);setCenterView('Chat');setNavigationOpen(false);setSidebarView('projects');localStorage.removeItem('rivytt-resume-workspace');
    markContextDirty(false);setText(homeDraft.current);
    requestAnimationFrame(()=>{if(!document.querySelector('dialog[open]'))document.getElementById('composer')?.focus();});
  }
  function deleteHistory(scope:'chat'|'project'|'all',id?:string){
    void job('Deleting chats…',async()=>{
      const result=await call<string[]|null>('history-delete',{version:1,scope,id});
      if(!result)return;
      const removed=new Set(result);
      const draftKey=/^rivytt-(?:account|advanced|auto|context-draft|draft|editor-layout|mode|pane|side-draft|workspace):([0-9a-f-]{36})(?:$|:|-)/i;
      for(const key of Object.keys(localStorage)){
        const match=draftKey.exec(key);
        if(match&&removed.has(match[1]))localStorage.removeItem(key);
      }
      setPins(old=>old.filter(pin=>!removed.has(pin)));
      const {ids,at}=history.current;
      history.current={ids:ids.filter(item=>!removed.has(item)),at:ids.slice(0,at+1).filter(item=>!removed.has(item)).length-1};
      refreshHistory(value=>value+1);
      if(selected.current&&removed.has(selected.current))openHome(true);
      await refreshChats();
      setNotice(scope==='project'?'Project removed from Rivytt.':result.length===1?'Chat deleted.':`${result.length} chats deleted.`);
    });
  }
  async function newTask(from?:string,kind?:ProjectKind,resume=false,projectKey?:string){
    const draft=!conversation||conversation.standalone&&kind!=='standalone'?text:'';
    await job('Opening task…',async()=>{const result=await call<{conversation:Conversation;repository:Repository|null}|null>('new',{from,kind,projectKey});if(!result)return;
    if(conversation&&selected.current===conversation.id)rememberView(conversation.id);
    if(!conversation&&(homePermissionChosen.current||result.conversation.permissionMode==='auto')){
      result.conversation=await call<Conversation>('permissions-set',{version:1,id:result.conversation.id,mode:homePermission});
    }
    if(!conversation){homePermissionChosen.current=false;setHomePermission('auto');}
    const id=result.conversation.id;
    const version=++taskLoad.current;
    selected.current=id;
    markContextDirty(false);
    if(profile)localStorage.setItem('rivytt-account:'+id,profile);
    if(conversation&&!draft){setModel('');setEffort('');}
    const nextAuto=(auto||!!conversation)&&!result.conversation.standalone;
    if(nextAuto)localStorage.setItem('rivytt-auto:'+id,'on');
    setReviewFocus('');setPreflight(false);setGate(undefined);setPartner('');setAutoTask(nextAuto?id:'');setOptionsTask('');setOpenDiffs([]);setProjectPicker(null);
    const nextMode=nextAuto||result.conversation.standalone?'ask':result.repository?.empty&&(!draft.trim()||mode!=='ask')?'build':mode==='plan'?'plan':'ask';
    localStorage.setItem('rivytt-mode:'+id,nextMode);
    if(!conversation){homeDraft.current='';localStorage.removeItem('rivytt-home-draft');}
    if(resume&&draft.trim())handoff.current=id;
    nearBottom.current=true;chatScroll.current=0;setSidebarView('projects');setInspector(false);
    setConversation(result.conversation);setRepo(result.repository);setSelection(emptySelection);setRun(null);setPacket(null);setText(draft);setMode(nextMode);setNavigationOpen(false);setTab('Summary');setCenterView('Chat');history.current={ids:[...history.current.ids.slice(0,history.current.at+1),id],at:history.current.at+1};refreshHistory(value=>value+1);await refreshList();focusView(id,version,'#composer');});}
  function chooseMode(next:SendCommand['mode']|'auto'){
    if(!conversation){
      setAutoTask(next==='auto'?'home':'');
      setMode(next==='auto'?'ask':next);
      return;
    }
    const id=conversation.id;
    localStorage.setItem('rivytt-auto:'+id,next==='auto'?'on':'off');
    setAutoTask(next==='auto'?id:'');
    setOptionsTask('');
    if(next==='auto'){setMode('ask');return;}
    setMode(next);
    localStorage.setItem('rivytt-mode:'+id,next);
  }
  async function continueWithoutFiles(){
    if(!conversation||!profile||loading)return;const id=conversation.id,account=profile;setLoading('Confirming empty context…');setPreflightError('');
    try{const state=await contextCall<{conversation:Conversation}>({version:1,action:'context-state',id,profile:account});
      const current=await contextCall<Conversation>({version:1,action:'context-approve',id,profile:account,revision:state.conversation.contextRevision||0,selection:{ranges:[],excluded:state.conversation.contextExcluded||[],note:'',wholeFiles:!rangeContext}});
      if(selected.current!==id)return;localStorage.removeItem('rivytt-context-draft:'+id+':'+account+':'+(rangeContext?'ranges':'whole'));markContextDirty(false);setConversation(current);setContextReset(value=>value+1);setPreflight(false);
    }catch(error){setPreflightError(cleanError(error));return;}finally{setLoading('');}
    await send(true);
  }
  function beginTiming(requestId:string){
    const start=performance.now();
    activeRequest.current=requestId;
    const record=(stage:string)=>{
      const ms=performance.now()-start;
      try{
        const rows=JSON.parse(localStorage.getItem('rivytt-ui-timing')||'[]');
        localStorage.setItem('rivytt-ui-timing',JSON.stringify([...rows,{version:1,requestId,stage,ms}].slice(-100)));
      }catch{/* Diagnostics cannot block sending. */}
    };
    activeTiming.current={requestId,record,partial:false};
    const painted=new Promise<void>(resolve=>{
      const fallback=window.setTimeout(resolve,100);
      requestAnimationFrame(()=>{
        record('acknowledged-frame');
        requestAnimationFrame(()=>{record('acknowledgement-painted');window.clearTimeout(fallback);resolve();});
      });
    });
    return {record,painted};
  }
  async function send(withoutFiles=false,correction?:{id:string;text:string},workerStop?:string){
    const body=workerStop?'Stop '+workerStop:correction?.text??text;
    if(canSteer&&conversation?.turn&&body.trim()&&!correction){
      if(steering.current)return;
      steering.current=true;
      try{
        const next=await call<Conversation>('steer',{version:1,id:conversation.id,turnId:conversation.turn.id,requestId:crypto.randomUUID(),text:body});
        if(selected.current===next.id){setConversation(next);setText(v=>v===body?'':v);}
      }catch(error){setNotice(cleanError(error));}
      finally{steering.current=false;}
      return;
    }
    if(workerStop||dictating||!body.trim()||sending.current||loading||conversation?.busy)return;
    if(!conversation){setNotice('');setProjectPicker('send');return;}
    const explicitAccount=auto?autoPin:profile;
    if(explicitAccount&&!profiles.some(item=>item.id===explicitAccount)){
      setNotice('Selected account unavailable. Choose an account before sending.');
      document.getElementById('account')?.focus();
      return;
    }
    if(!explicitAccount&&!conversation.importedScheduler){
      setNotice('Choose an account before sending.');
      document.getElementById('account')?.focus();
      return;
    }
    if(explicitAccount===profile&&model&&useNative&&(auto||mode==='ask')&&!capabilities?.models.some(item=>item.id===model)){
      setNotice('Selected model unavailable. Choose a listed model.');
      document.getElementById('account')?.focus();
      return;
    }
    if(auto&&!correction){
      if(scopeDirty.current){setNotice('Review unsaved changes in Context before sending.');openPanel('Context');return;}
      const id=conversation.id,requestId=crypto.randomUUID(),{record,painted}=beginTiming(requestId);
      submitted.current={id,requestId,body};
      sending.current=true;
      try{
        await job('Reviewing goal…',async()=>{
          await painted;
          const result=await goalCall<Submission>({action:'goal-submit',version:1,deliver:true,policy,id,text:body,requestId,...(autoPin&&autoPin===profile&&model&&useNative?{model,effort:effort||undefined}:{}),...(autoPin&&{pin:autoPin})});
          record('response-received');
          if(result.conversation)acknowledgePrompt(result.conversation);
          if(selected.current!==id)return;
          if(result.reason){
            setNotice(result.reason);
            if(!profiles.length&&result.reason.startsWith('Connect the selected'))setModal('accounts');
            return;
          }
          if(result.conversation){
            setConversation(result.conversation);
            requestAnimationFrame(()=>record('response-frame'));
            if(result.localPreview){setText(old=>old===body?'':old);}
            await refreshList();
          }
        });
      }finally{sending.current=false;activeRequest.current='';setGoalRefresh(v=>v+1);}
      return;
    }
    if(!profile){if(!profiles.length)setModal('accounts');setNotice('Choose a Google or ChatGPT account before sending.');document.querySelector<HTMLButtonElement>('#account')?.focus();return;}
    const approved=Boolean(conversation.context?.recipient.id===profile&&!scopeDirty.current);
    if(mode==='ask'&&!conversation.standalone&&!conversation.importedScheduler&&!withoutFiles&&!approved&&(scopeDirty.current||conversation.contextRequired||!repo?.empty)){setPreflightError('');setPreflight(true);return;}
    if(scopeDirty.current&&!withoutFiles){setNotice('Review and approve your context changes before sending.');openPanel('Context');return;}const id=conversation.id;
    const requestId=correction?.id??crypto.randomUUID(),{record}=beginTiming(requestId);
    submitted.current=correction?null:{id,requestId,body};
    sending.current=true;setSendState(mode==='repair'?'Checking repair scope locally…':'Checking the request and selected account…');
    try{await job(mode==='plan'?'Preparing your plan…':'Waiting for the selected account…',async()=>{const current=await turnCall<Conversation>({version:1,action:'send',id,text:body,mode,profile,requestId,correction:correction?.id,...(mode==='split'?{partner:partner||profile}:{}),...(mode==='ask'&&useNative?{model:model||undefined,effort:effort||undefined}:{}),native:useNative});record('response-received');acknowledgePrompt(current);
      if(selected.current===id){setConversation(current);requestAnimationFrame(()=>record('response-frame'));if(current.contextSuggestion){setSelection(current.contextSuggestion);markContextDirty(true);openPanel('Context');setNotice(mode==='split'?'Review 2–4 files and their matching tests in order. Optionally add one integration test. Nothing was sent.':mode==='repair'?(current.contextSuggestion.checks.length?'Repair cancelled. Review the suggested files or choose others. Nothing was sent.':'Choose one independent Node test and the files to fix. No unique match was found. Nothing was sent.'):'Suggested context is ready. Review and approve it, then send your request. No source was sent to a model.');}else{if(current.plan?.plan)setTab('Plan');}}await refreshList();});}finally{sending.current=false;activeRequest.current='';setSendState('');requestAnimationFrame(()=>{
      if(selected.current===id&&(!document.activeElement||document.activeElement===document.body))document.getElementById('composer')?.focus();
    });}}
  async function control(control:string,commit?:string){if(!conversation)return;const id=conversation.id;await job('Recording action…',async()=>{const current=await call<Conversation>('control',{id,control,commit});const snapshot=await call<Run>('snapshot',{id});if(selected.current===id){setConversation(current);setRun(snapshot);}});}
  const stopping=useRef<string|null>(null);
  async function interrupt(){
    const id=conversation?.id,turnId=sending.current?activeRequest.current:conversation?.turn?.id;
    if(!id||!turnId||stopping.current===turnId)return;
    stopping.current=turnId;
    const trace=activeTiming.current;
    if(trace?.requestId===turnId)trace.record('stop-requested');
    setSendState('Stopping…');
    if(trace?.requestId===turnId)trace.record('stop-fenced');
    try{
      const current=await turnCall<Conversation>({version:1,action:'interrupt',id,turnId});
      if(trace?.requestId===turnId)trace.record('stop-confirmed');
      if(selected.current!==id||activeRequest.current&&activeRequest.current!==turnId)return;
      setConversationState(previous=>previous?.id===id&&previous.busy&&previous.turn?.id===turnId&&previous.sourceEpoch===current.sourceEpoch&&(previous.viewSequence||0)<=(current.viewSequence||0)?current:previous);
    }catch(error){if(selected.current===id)setNotice(cleanError(error));}
    finally{if(stopping.current===turnId){stopping.current=null;setSendState('');}}
  }
  useEffect(()=>{
    if(!conversation||handoff.current!==conversation.id||loading)return;
    handoff.current='';
    void send();
  },[conversation?.id,loading]);
  useEffect(()=>{
    const id=conversation?.id;
    if(!id||!conversation?.messages.some(message=>message.workspaceRepair)){setVerifiedRepair(null);return;}
    let active=true;
    const update=()=>void call<{repair?:{id:string}}>('dev',{version:1,id,op:'status'}).then(value=>{
      if(active)setVerifiedRepair(value.repair?{task:id,id:value.repair.id}:null);
    }).catch(()=>{if(active)setVerifiedRepair(null);});
    update();
    const unsubscribe=api.onConversationChanged?.(task=>{if(task===id)update();});
    return()=>{active=false;unsubscribe?.();};
  },[conversation?.id,conversation?.messages.length]);
  function editSelection(next:Selection){setSelection(next);if(scopeDirty.current)return;markContextDirty(true);const id=conversation?.id;if(id)void contextCall<Conversation>({version:1,action:'context-revoke',id}).then(current=>{if(selected.current===id)setConversation(current);},error=>setNotice(cleanError(error)));}
  async function folderAction(restore=false){if(!conversation||!run?.git?.published)return;const id=conversation.id,commit=run.git.published;
    await job(restore?'Restoring folder backup…':'Applying verified folder changes…',async()=>{try{await call(restore?'folder-restore':'folder-apply',{id,commit});}
      finally{const current=await call<Conversation>('get',{id});if(selected.current===id)setConversation(current);}});}
  async function moveHistory(direction:number){if(historyBusy.current||loading||conversation?.busy||sourceWorking)return;const next=history.current.at+direction,id=history.current.ids[next];if(!id)return;historyBusy.current=true;history.current.at=next;refreshHistory(value=>value+1);try{await job('Opening task…',()=>load(id,false));}finally{historyBusy.current=false;}}
  async function openLocalFile(path:string){if(!conversation)return;const id=conversation.id,request=++fileRequest.current;setFileReading(true);try{const value=await contextCall<ContextRange>({version:1,action:'context-preview',id,requestId:crypto.randomUUID(),range:{path,startLine:1}});if(selected.current===id&&request===fileRequest.current)setFilePreview(value);}catch(error){if(selected.current===id&&request===fileRequest.current)setNotice(cleanError(error));}finally{if(request===fileRequest.current)setFileReading(false);}}
  function openCenter(view:'Chat'|'Changes'|'Checks'|'Board'|'Workspace'){
    if(centerView==='Chat')chatScroll.current=scroller.current?.scrollTop||0;
    if(view==='Workspace'&&centerView!==view)setInspector(false);
    setCenterView(view);
  }
  function openPanel(name:string){setReviewFocus('');if(conversation&&['Summary','Browser','Files','Terminal'].includes(name))localStorage.setItem('rivytt-pane:'+conversation.id,name);setTab(name);setInspector(true);setNavigationOpen(false);if(compact)setSidebarView('projects');}
  function closeDetails(){
    setInspector(false);
    document.querySelector<HTMLButtonElement>('.topbar [aria-controls="workspace-inspector"]')?.focus();
  }
  function toggleNavigation(){
    if(!compact){setSidebarCollapsed(previous=>!previous);return;}
    setInspector(false);
    setSidebarView('projects');
    setNavigationOpen(previous=>!previous);
  }
  useEffect(()=>{
    if(!navigationOpen&&!(inspector&&centerView!=='Board'&&overlayInspector.matches))return;
    const dismiss=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
      if(navigationOpen){
        setNavigationOpen(false);
        document.querySelector<HTMLButtonElement>('.topbar [aria-controls="project-sidebar"]')?.focus();
      }else closeDetails();
    };
    document.addEventListener('keydown',dismiss);
    return ()=>document.removeEventListener('keydown',dismiss);
  },[navigationOpen,inspector,centerView]);
  async function refreshAfterGit(){
    const id=selected.current;
    if(!id)return;
    const current=await call<Conversation>('get',{id});
    const repository=await call<Repository|null>('repository',{id});
    if(selected.current!==id)return;
    setConversation(current);
    setRepo(repository);
    if(!scopeDirty.current)setSelection(current.contextSuggestion||current.selection);
    if(mode==='build'&&!repository?.empty)setMode('ask');
    await refreshList();
  }
  const openReview=(task:string)=>job('Loading exact review packet…',async()=>{if(conversation){const id=conversation.id,value=await call<Packet>('review-packet',{id,task});if(selected.current===id)setPacket(value);}});
  const delivery=conversation?.delivery;
  useEffect(()=>{
    if(!conversation?.id||!conversation.browserApp||delivery?.state!=='complete'||
       conversation.folderApplication?.state==='restored')return;
    const id=delivery.id;
    let live=true;
    void call<string|null>('delivery-preview',{id:conversation.id,deliveryId:id}).then(png=>{
      if(live)setDeliveryPreview(png&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)?{id,png}:null);
    }).catch(()=>{if(live)setDeliveryPreview(null);});
    return ()=>{live=false;};
  },[conversation?.id,conversation?.browserApp,conversation?.folderApplication?.state,delivery?.id,delivery?.state]);
  const decision=conversation?.decision;
  async function answerDecision(answer:'once'|'remember'|'cancel'){
    if(!conversation||!decision)return;
    try{
      const next=await call<Conversation>('delivery-decision',{version:1,id:conversation.id,nonce:decision.nonce,decision:answer});
      if(selected.current===next.id)setConversation(next);
    }catch(error){setNotice(cleanError(error));}
  }
  const working=Boolean(decision||loading||conversation?.busy||sourceWorking||delivery?.state==='running');
  useEffect(()=>{
    const navigate=(event:KeyboardEvent)=>{
      if(!event.altKey||event.ctrlKey||event.metaKey||document.querySelector('dialog[open]')||working)return;
      const view=({1:'Chat',2:'Changes',3:'Checks',4:'Board',5:'Workspace'} as const)[event.key as '1'|'2'|'3'|'4'|'5'];
      if(!view||!conversation||conversation.standalone&&view!=='Chat'&&view!=='Board'||view==='Workspace'&&conversation.importedScheduler)return;
      event.preventDefault();openCenter(view);
      requestAnimationFrame(()=>document.querySelector<HTMLElement>(view==='Workspace'?'#advanced-heading':view==='Board'?'#board-search':view==='Checks'?'#checks-heading':view==='Chat'?'#composer':'#changes-heading')?.focus());
    };
    window.addEventListener('keydown',navigate);return ()=>window.removeEventListener('keydown',navigate);
  },[working,conversation?.id,centerView]);
  const availableTabs=[{id:'Summary',name:'Summary'},
    ...(conversation&&!conversation.importedScheduler&&!conversation.standalone?[
      ...(!repo?.empty?[{id:'Files',name:'Files'}]:[]),
      {id:'Browser',name:'Browser'},
      {id:'Terminal',name:'Terminal'},
    ]:[]),
    ...(conversation&&(conversation.messages.length>0||['Context','Agents','Plan'].includes(tab)||Boolean(conversation.plan?.plan))?
      Array.from(new Set([...(conversation.messages.length?['Agents']:[]),...(conversation.plan?.plan?['Plan']:[]),...(['Context','Agents','Plan'].includes(tab)?[tab]:[])])).map(id=>({id,name:id==='Agents'?'Activity':id})):[])];
  const currentTab=availableTabs.some(item=>item.id===tab)?tab:'Summary';
  useEffect(()=>{
    const id=conversation?.id;
    if(!id||currentTab!=='Browser')return;
    let active=true;
    void call<string|null>('preview-capture',{id}).then(png=>{if(active)setCapture(png?{id,png}:null);}).catch(()=>{});
    return ()=>{active=false;};
  },[currentTab,conversation?.id,conversation?.viewSequence,conversation?.browserApp]);
  const contextReady=Boolean(conversation?.context?.recipient.id===profile&&!contextDirty);
  const approvedPaths=contextReady?[...new Set(conversation?.context?.ranges.map(range=>range.path))]:[];
  const lastStatus=useRef(new Map<string,{status?:string;at:number}>());
  useEffect(()=>{
    if(!conversation)return;
    const row=list.find(item=>item.id===conversation.id);
    if(row)lastStatus.current.set(row.id,{status:taskAttention(row,conversation,run).status,at:row.updatedAt});
  },[conversation,run,list]);
  const boardItems=list.map(item=>{
    const saved=lastStatus.current.get(item.id);
    return item.id!==conversation?.id&&saved?.at===item.updatedAt?{...item,status:saved.status}:taskAttention(item,conversation,run);
  })
    .sort((a,b)=>rankAttention(a)-rankAttention(b)||b.updatedAt-a.updatedAt);
  async function openBlocker(id:string){
    const target=boardItems.find(item=>item.id===id)?.blocker;
    await load(id,true,false);
    if(selected.current!==id)return;
    if(target==='GitHub'){setSidebarView('source');setSidebarCollapsed(false);setNavigationOpen(true);}
    else if(target==='Checks'||target==='Recovery')openCenter('Checks');
    else if(target==='Review plan'){openCenter('Chat');openPanel('Plan');}
    else if(target==='Resume split')setMode('split');
    const selector=target==='Checks'||target==='Recovery'?'#checks-heading':target==='GitHub'?'.source-control details input':target==='Resume split'?'.mode-hint':target==='Review plan'?'.plan-card button':'#composer';
    focusView(id,taskLoad.current,selector);
  }
  const hint=conversation&&!conversation.hasRun&&repo&&!repo.discussionOnly?suggestedMode(text,repo.empty===true):null;
  const needs=boardItems.filter(item=>boardState(item)==='attention').length;
  const activeCount=boardItems.filter(item=>boardState(item)==='working').length;
  useEffect(()=>{void call('attention-summary',{version:1,needs,working:activeCount}).catch(()=>{});},[needs,activeCount]);
  const chatMessages=(conversation?.messages||[]).filter(message=>message.role!=='system'&&
    !message.deliveryRunId&&!(delivery&&message.kind==='plan'&&message.revision===conversation?.revision)&&
    !(message.status==='pending'&&conversation?.turn?.output!=='live'));
  const latest=conversation?.messages.at(-1);
  const question=conversation?.messages.at(-2);
  const revisable=latest?.status==='interrupted'&&latest.delivery&&question?.role==='user'&&latest.delivery.question===question.id?question:null;
  const taskStatus=working?(sourceWorking?'Updating Source Control…':conversation?.busy?conversation.turn?.stage||'Working…':loading||'Working…'):conversation?.turn?.status==='interrupted'?'Response stopped':conversation?.turn?.status==='error'?'Needs attention':conversation?.hasRun&&run?runTitle(run):conversation?.turn?.status==='complete'?'Reply ready':'Ready';
  const terminal=Boolean(run?.git?.published||run?.git?.cancelled||run?.cancelledAt||run?.git?.verdict==='failed'||run?.git?.steps.some(step=>step.conflict)||['failed','unresolved','cancelled'].includes(run?.state||''));
  const application=conversation?.folderApplication;
  const changesPanel=<>
    <h2 id="changes-heading" tabIndex={-1}>Review changes</h2>
    {application?.state==='complete'&&<p role="status">Applied to project · {application.files} {application.files===1?'file':'files'}</p>}
    {application?.state==='restored'&&<p role="status">Original files restored</p>}
    {conversation?.plan?.plan?.tasks.map(task=>{
      const files=task.edits||[];
      const edit=files.find(file=>openDiffs.includes(file.path))??files[0];
      if(!edit)return null;
      return <section className="change-task" key={task.id}>
        <h3>{conversation.plan!.intents[task.id]?.goal||task.id} <span>{files.length} {files.length===1?'file':'files'}</span></h3>
        <div className="diff-files" role="group" aria-label="Changed files">
          {files.map(file=><button key={file.path} type="button" title={file.path} aria-pressed={file===edit}
            onClick={()=>setOpenDiffs(paths=>[...paths.filter(path=>!files.some(candidate=>candidate.path===path)),file.path])}>{file.path}</button>)}
        </div>
        <ChangeDiff key={edit.path} edit={edit}/>
      </section>;
    })}
    {run?.git&&run.tasks.filter(task=>task.state==='passed').map(task=><Button className="review-task" key={task.id} icon="file" onClick={()=>void openReview(task.id)}>Review {task.id}</Button>)}
    {conversation?.folderMode&&run?.git?.published&&application?.state!=='restored'&&<Button disabled={working}
      onClick={()=>void folderAction(application?.state==='complete')}>{application?.state==='complete'?'Restore backup':'Apply verified changes'}</Button>}
    {!conversation?.plan&&!run&&<Empty icon="file" title="No changes yet" text="Changes appear here after a plan or verified run."/>}
  </>;
  const [reviewer,setReviewer]=useState('');
  const [partner,setPartner]=useState('');
  const [queueOpen,setQueueOpen]=useState(false);
  const [resetFor,setResetFor]=useState('');
  async function resetThread(){
    if(!conversation||working||conversation.turn?.id!==resetFor)return;
    const id=conversation.id,turnId=resetFor;
    setResetFor('');
    await job('Resetting thread…',async()=>{
      const row=await turnCall<Conversation>({action:'reset-thread',version:1,id,turnId});
      if(selected.current!==id)return;
      setConversation(row);setNotice('Thread reset. The next question starts without prior messages. Approved files stay selected.');
    });
  }
  const [unknown,setUnknown]=useState<Array<{action:string;at:number}>>([]);
  useEffect(()=>{
    let active=true;setUnknown([]);
    if(conversation&&centerView==='Checks')void call<typeof unknown>('recovery',{id:conversation.id}).then(items=>{if(active)setUnknown(items);},error=>{if(active)setNotice(cleanError(error));});
    return()=>{active=false;};
  },[conversation?.id,centerView]);
  const checksPanel=<><h2 id="checks-heading" tabIndex={-1}>Independent checks</h2>{!!unknown.length&&<section role="status"><h3>Recovery · inspect before retrying</h3><p>These operations have no confirmed outcome. Check your files and run history. Rivytt will not retry them automatically.</p>{unknown.map((item,i)=><p key={i}>{item.action} · {new Date(item.at).toLocaleString()}</p>)}</section>}{conversation&&repo&&<PrivateCheck last={conversation.lastCheck} key={conversation.id} id={conversation.id} files={repo.files} checks={repo.checks}/>}{run?.attempts.map(attempt=><section className="check-result" key={attempt.id}><h3>{attempt.task}</h3>{attempt.checks?.map(check=><p key={check.id}><span className={`badge ${check.status}`}>{label(check.status)}</span> {check.id}{check.reason&&` · ${check.reason}`}</p>)}</section>)}{run?.git?.candidate&&<Button onClick={()=>void job('Verifying integration evidence…',async()=>{const id=conversation!.id,evidence=await call('gate',{id});if(selected.current===id)setGate(evidence);})}>Inspect integration evidence</Button>}{gate!==undefined&&<pre>{JSON.stringify(gate,null,2)}</pre>}{!run&&!repo?.checks.length&&<Empty icon="check" title="Evidence appears after execution" text="A plan is not proof. Independent checks and review receipts are shown here when recorded."/>}</>;
  const localTask=conversation&&!conversation.importedScheduler&&!conversation.standalone;
  const recentProjects=Array.from(new Map(list.filter(item=>item.projectPath).map(item=>[item.projectKey,item])).values()).slice(0,6);
  function openSource(){setSidebarView('source');setSidebarCollapsed(false);setNavigationOpen(false);if(compact)setInspector(false);}
  function openSearch(){setPalette(true);setNavigationOpen(false);}
  function createTask(){if(localTask)void newTask(conversation.id);else openHome();}
  const [rivyttEmail,setRivyttEmail]=useState('');
  useEffect(()=>{
    let current=true;
    const refresh=()=>void api.accountSync('status').then(status=>{
      if(current)setRivyttEmail(status.signedIn?status.email||'':'');
    },()=>{});
    refresh();
    const timer=modal==='sync'||modal==='settings'?setInterval(refresh,1000):undefined;
    return()=>{current=false;clearInterval(timer);};
  },[modal]);
  return <div className="app" data-home={!conversation&&centerView==='Chat'} data-composer-centered={centeredComposer} data-view={centerView} data-navigation-open={compact&&navigationOpen} style={{'--saved-nav-width':navigationWidth+'px','--saved-detail-width':detailsWidth+'px'} as React.CSSProperties} data-resizing={resizing} data-wide={wide} data-inspector={inspector} data-rail={compact?!navigationOpen:sidebarCollapsed} data-sidebar-collapsed={sidebarCollapsed} data-sidebar-view={sidebarView}>
    <a className="skip" href="#composer">Skip to message</a>
    <header className="topbar"><div className="top-actions"><Button className="icon-only" icon="panel" aria-label={(compact?navigationOpen:!sidebarCollapsed)?'Collapse sidebar':'Expand sidebar'} aria-expanded={compact?navigationOpen:!sidebarCollapsed} aria-controls="project-sidebar" onClick={toggleNavigation}/><Button className="icon-only" icon="back" aria-label="Previous task" disabled={working||history.current.at<=0} onClick={()=>void moveHistory(-1)}/><Button className="icon-only" icon="forward" aria-label="Next task" disabled={working||history.current.at>=history.current.ids.length-1} onClick={()=>void moveHistory(1)}/></div>
      <Flyout label="View" trigger="View" align="below">
        <Button icon="search" onClick={openSearch}>Search</Button>
        <Button icon="board" onClick={()=>openCenter('Board')}>Task board</Button>
        <Button icon="branches" onClick={openSource}>Source Control</Button>
        <Button icon="gear" onClick={()=>setModal('settings')}>Settings</Button>
        <Button icon="menu" onClick={()=>void job('Opening menu…',()=>api.applicationMenu())}>Application menu</Button>
      </Flyout>
      <Flyout label="Help" trigger="Help" align="below">
        <Button onClick={()=>setHelp(true)}>Quick guide</Button>
        <Button onClick={()=>void dictate('settings')}>Voice setup</Button>
        <Button onClick={()=>setModal('accounts')}>Manage accounts</Button>
      </Flyout>
      <div className="topbar-spacer"/><Button className="icon-only" icon="panel" hidden={!conversation||conversation.standalone||centerView==='Board'} aria-label={inspector?'Hide inspector':'Show inspector'} aria-expanded={inspector} aria-controls="workspace-inspector" onClick={()=>{setNavigationOpen(false);if(compact)setSidebarView('projects');setInspector(previous=>!previous);}}/></header>
    <aside id="project-sidebar" className="sidebar" aria-label="Projects and conversations"><button className="wordmark home-link" type="button" onClick={()=>openHome()} disabled={working} aria-label="Rivytt home"><img src="./rivytt-glass.png" alt=""/><span>Rivytt</span></button>
      {sidebarView==='projects'?<nav className="rail-actions" aria-label="Workspace navigation">
        <div className="rail-find">
          <Icon name="search" size={16}/>
          <input aria-label="Find projects and tasks" id="task-search" type="search" placeholder="Search" value={taskQuery} onChange={event=>setTaskQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Escape'){setTaskQuery('');event.stopPropagation();}}}/>
          <button type="button" className="rail-search" aria-label="Commands and tasks" title="Commands and tasks (Ctrl+P)" onClick={openSearch}>Ctrl+P</button>
        </div>
        <Button icon="search" className="mini-search" onClick={openSearch}>Search</Button>
        <Button icon="board" aria-pressed={centerView==='Board'} onClick={()=>openCenter(centerView==='Board'?'Chat':'Board')}>Task board</Button>
        {localTask&&<Button icon="clock" onClick={()=>setModal('automations')}>Automations</Button>}
        <Button icon="branches" onClick={openSource}>Source Control</Button>
      </nav>:<Button icon="back" className="rail-back" onClick={()=>setSidebarView('projects')}>Projects</Button>}
      {sidebarView==='source'?<SourceControl issue={conversation?.githubLink?.issue} watch={conversation?.githubWatch} route={(value,owner,automatic)=>{
        if(owner&&!profiles.some(p=>p.id===owner)){setNotice('The assigned account is disconnected. Reconnect it before routing this issue.');setModal('accounts');return;}
        if(text.length+value.length+1>4096){setNotice('Save or shorten the current draft before adding this issue.');return;}
        setSidebarView('projects');openCenter('Chat');setMode('plan');
        if(automatic&&owner&&conversation){
          setAutoTask(conversation.id);
          localStorage.setItem('rivytt-auto:'+conversation.id,'on');
          localStorage.setItem('rivytt-account:'+conversation.id,owner);
          refreshPin(v=>v+1);
        }
        if(owner)setProfile(owner);setText(old=>[old,value].filter(Boolean).join('\n'));document.getElementById('composer')?.focus()}} key={conversation?.id||'empty'} id={conversation?.importedScheduler||conversation?.standalone?undefined:conversation?.id} disabled={Boolean(loading||conversation?.busy)} onBusy={setSourceWorking} onChanged={refreshAfterGit}/>:<ProjectNavigation search={taskQuery} pins={pins}
        onNew={createTask} onProject={()=>setProjectPicker('browse')}
        items={boardItems} projects={projects} current={conversation?.id} disabled={working} onOpen={id=>void job('Opening task…',()=>load(id))}
        onProjectChat={key=>void newTask(undefined,undefined,false,key)} onDelete={deleteHistory}/>}
      <div className="rail-footer">
        <button className="profile-avatar" aria-label="Rivytt account and sync" title={rivyttEmail||'Sign in to Rivytt'} onClick={()=>setModal('sync')}>
          {rivyttEmail?Array.from(rivyttEmail.trim())[0]?.toUpperCase():<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>}
        </button>
        <Button className="icon-only" icon="history" onClick={()=>setModal('history')} aria-label="Existing runs"/>
        <Button className="icon-only" icon="gear" onClick={()=>setModal('settings')} aria-label="Settings"/>
      </div>
    </aside>
    <span className="sr-only" role="status">{needs>0?`${needs} ${needs===1?'task needs':'tasks need'} attention. Open Notifications to review.`:''}</span>
    {!sidebarCollapsed&&<PaneResizer side="navigation" minWidth={sidebarView==='source'?290:200} value={sidebarView==='source'?Math.max(290,navigationWidth):navigationWidth} onChange={setNavigationWidth} onResizing={setResizing}/>}
    {inspector&&centerView!=='Board'&&<PaneResizer side="details" value={detailsWidth} onChange={setDetailsWidth} onResizing={setResizing}/>}
    {((compact&&navigationOpen)||(inspector&&centerView!=='Board'))&&<div className="workspace-scrim" aria-hidden="true" onClick={()=>{setNavigationOpen(false);if(inspector)closeDetails();}}/>}
    <main className="conversation-panel" aria-label="Agent conversation" aria-busy={Boolean(loading)}>
      {!conversation&&centerView==='Chat'&&<div className="home-tools">
        <Flyout align="end" label={needs?'Notifications, '+needs+' need attention':'Notifications'} trigger={<><Icon name="bell" size={16}/>{needs>0&&<i/>}</>}>
          <strong>Needs you</strong>
          {needs===0&&<p>All caught up</p>}
          {boardItems.filter(item=>boardState(item)==='attention').map(item=>
            <button type="button" key={item.id} disabled={working} onClick={()=>void job('Opening task…',()=>openBlocker(item.id))}>{item.title}</button>)}
        </Flyout>
      </div>}
      <header className="conversation-head"><div className="task-breadcrumb"><Button className="project-picker" icon="folder" onClick={()=>setProjectPicker('browse')} disabled={working}>{conversation?.name||'Choose project'}</Button><span className="breadcrumb-divider">/</span><h1 title={conversation?.title}>{centerView==='Board'?'Task board':conversation?.title.split(/(?<=[.!?])\s|\n/)[0]||'Your workspace'}</h1>{repo?.branch&&<span className="branch-label" title={repo.branch}><Icon name="branches" size={14}/>{repo.branch.replace(/^refs\/heads\//,'')}</span>}</div>{centerView!=='Board'&&conversation&&!conversation.importedScheduler&&!conversation.standalone&&<Button onClick={()=>setQueueOpen(true)}>{conversation.busy&&latest?.delivery?'Queue correction':'Queue'}{conversation.queue?.length?' ('+conversation.queue.length+')':''}</Button>}<Button className="board-toggle" icon="board"  aria-pressed={centerView==='Board'} onClick={()=>{if(centerView==='Chat')chatScroll.current=scroller.current?.scrollTop||0;setCenterView(view=>view==='Board'?'Chat':'Board');}}>{centerView==='Board'?'Back':'Board'}</Button></header>
      <div className="main-tabs" hidden={centerView==='Board'||conversation?.standalone} role="tablist" aria-label="Task views">{(['Chat','Changes','Checks',...(conversation&&!conversation.importedScheduler&&!conversation.standalone?['Workspace']:[])] as const).map(value=>{
        const name=value as 'Chat'|'Changes'|'Checks'|'Workspace';
        return <button key={name} id={'main-tab-'+name} data-main-tab={name} role="tab" aria-controls={'main-panel-'+name}
          aria-selected={centerView===name} tabIndex={centerView===name||(centerView==='Board'&&name==='Chat')?0:-1} onClick={()=>openCenter(name)}
          onKeyDown={event=>{
            if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
            event.preventDefault();
            const tabs=[...event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role=tab]')];
            const i=tabs.indexOf(event.currentTarget),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
            tabs[next].click();tabs[next].focus();
          }}>
          <Icon name={name==='Chat'?'chat':name==='Changes'?'branches':name==='Checks'?'check':'panel'} size={16}/>{name}
          {name==='Changes'&&plannedFiles(conversation).length>0&&<span className="tab-count">{plannedFiles(conversation).length}</span>}
        </button>;
      })}</div>
      {notice&&<div className={`notice ${/^(Context approved|Suggested context|Backup saved|Exported to)/.test(notice)?'':'error'}`} role={/^(Context approved|Suggested context|Backup saved|Exported to)/.test(notice)?'status':'alert'}><Icon name={/^(Context approved|Suggested context|Backup saved|Exported to)/.test(notice)?'check':'warning'}/>{notice}<Button className="icon-only" icon="close" aria-label="Dismiss notice" onClick={()=>setNotice('')}/></div>}
      <div className="message-scroll" id="main-panel-Chat" hidden={centerView!=='Chat'} role="tabpanel" aria-labelledby="main-tab-Chat" aria-live="polite" aria-relevant="additions" ref={scroller} onScroll={()=>{if(centerView!=='Chat')return;const node=scroller.current!;chatScroll.current=node.scrollTop;nearBottom.current=node.scrollHeight-node.scrollTop-node.clientHeight<100;if(nearBottom.current)setActivity(false);}}>
        {chatMessages.length>messageCount&&<Button onClick={()=>{const node=scroller.current,previous=node?.scrollHeight||0;setMessageCount(messageCount+100);requestAnimationFrame(()=>{if(node)node.scrollTop+=node.scrollHeight-previous;});}}>Load earlier messages</Button>}
        {conversation&&chatMessages.slice(-messageCount).map(message=><article key={message.id} className={`message ${message.role} ${message.status==='error'?'failed':''}`} data-message-kind={message.kind}>
          <div className="message-body">
            <span className="sr-only">{message.role==='user'?'You':'Assistant'}</span>
            {message.status==='interrupted'&&<p className="reply-state">Interrupted · incomplete</p>}
            {message.status==='error'&&message.text.includes('Invalid Antigravity response')?
              <div className="reply-error"><strong>Antigravity couldn’t complete this request</strong>
                <p>Rivytt couldn’t verify the reply. Edit your prompt or try another account.</p>
                <details><summary>Technical details</summary><MessageView text={message.text} formatted={false}/></details>
              </div>:<MessageView collapsed={message.role==='user'} text={message.text} formatted={formatted&&message.role==='assistant'} citations={message.sources?JSON.stringify(message.sources):undefined} messageId={message.id} onCitation={openCitation}/>}
            {message.id===latest?.id&&message.status==='error'&&!working&&<div className="reply-actions">
              {question?.role==='user'&&<Button disabled={Boolean(text)} title={text?'Save or clear your draft first':'Restore without sending'} onClick={()=>{
                setText(question.text);
                requestAnimationFrame(()=>document.getElementById('composer')?.focus());
              }}>Edit prompt</Button>}
              {(message.repair?.length||conversation.hasRun||conversation.lastCheck)?<Button onClick={()=>openCenter('Checks')}>Review checks</Button>:null}
            </div>}
            {revisable&&message.id===latest?.id&&!working&&<Button disabled={Boolean(text)} title={text?'Clear your draft before editing the interrupted question':'Restore the question without sending'} onClick={()=>{
              if(text||selected.current!==conversation.id)return;
              setMode('ask');setText(revisable.text);
              setNotice('Question restored. Check the selected account and context before sending.');
              requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('#composer')?.focus());
            }}>Edit question</Button>}
            {message.browserChecked&&!conversation.hasRun&&message.revision===conversation.revision&&<Button disabled={working} onClick={()=>void job('Opening checked preview…',async()=>{await call('preview-app',{id:conversation.id});})}>Open checked preview</Button>}
            {message.workspaceRepair&&verifiedRepair?.task===conversation.id&&verifiedRepair.id===message.workspaceRepair&&
              <Button className="review-result" icon="branches" disabled={working} onClick={()=>{openPanel('Browser');setReviewFocus(verifiedRepair.id);}}>Review repair</Button>}
            {!conversation.delivery&&message.plan?.plan&&message.revision===conversation.revision&&plannedFiles(conversation).length>0&&
              <Button className="review-result" icon="branches" disabled={working} onClick={()=>{openCenter('Changes');requestAnimationFrame(()=>document.getElementById('changes-heading')?.focus());}}>Review changes</Button>}
            {(!conversation.delivery||conversation.delivery.state==='attention')&&message.kind==='plan'&&message.plan?.plan&&(!message.browserChecked||!inspector||currentTab!=='Plan')&&<PlanCard draft={message.plan} current={message.revision===conversation.revision} canApprove={!conversation.hasRun&&message.revision===conversation.revision} working={working} onApprove={()=>void job('Creating private run and baseline evidence…',async()=>{const current=await call<Conversation>('approve-plan',{id:conversation.id,revision:conversation.revision});const snapshot=current.hasRun?await call<Run>('snapshot',{id:current.id}):null;if(selected.current===current.id){setConversation(current);if(snapshot){setRun(snapshot);setTab('Agents');setInspector(true);}}await refreshList();})}/>}
          </div></article>)}
        {decision&&<section className="execution-card" aria-label="Permission">
          <h2>{decision.title}</h2>
          <p style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{decision.details}</p>
          <div className="actions">
            <Button className="primary" onClick={()=>void answerDecision('once')}>Allow once</Button>
            {decision.remember&&<Button onClick={()=>void answerDecision('remember')}>Remember scope (5 uses or 1 hour)</Button>}
            <Button onClick={()=>void answerDecision('cancel')}>Cancel</Button>
          </div>
        </section>}
        {delivery&&conversation&&<section className="chat-delivery" aria-label="Delivery">
          <div role={delivery.state==='attention'?'alert':'status'}>{delivery.stop&&delivery.state==='running'?'Stopping…':conversation.folderApplication?.state==='restored'?'Original files restored':delivery.stage}</div>
          {delivery.state==='attention'&&<Button onClick={()=>openPanel('Agents')}>Inspect failure</Button>}
          {delivery.state==='complete'&&<>
            <p>{conversation.folderApplication?.state==='complete'&&delivery.starter?'Saved app in your project folder. Desktop and mobile checks passed. Open index.html in your browser to keep data between visits.':conversation.folderApplication?.state==='complete'?'Verified changes applied.':'Checks passed. Your original files are unchanged.'}</p>
            {deliveryPreview?.id===delivery.id&&conversation.folderApplication?.state!=='restored'&&
              <img className="chat-delivery-preview" src={deliveryPreview.png} alt="Screenshot from the verified desktop app preview"/>}
            <div className="actions">
              {conversation.browserApp&&<Button className="primary" disabled={working} onClick={()=>void job('Opening preview...',async()=>{await call('preview-app',{id:conversation.id});})}>Open app</Button>}
              <Button onClick={()=>openCenter('Changes')}>View changes</Button>
              <Button onClick={()=>openCenter('Checks')}>View checks</Button>
              {!conversation.browserApp&&!conversation.folderApplication&&<SelectiveReview key={conversation.id+':'+conversation.revision} conversation={conversation} disabled={working}
                submit={async(check,edits,note)=>{
                  const next=await contextCall<Conversation>({action:'local-draft',version:1,id:conversation.id,revision:conversation.revision,subset:true,check,edits,note});
                  await refreshList();
                  if(selected.current===conversation.id)await load(next.id);
                }}/>}
              {!conversation.browserApp&&conversation.folderMode&&conversation.folderApplication?.state!=='restored'&&<Button disabled={working||!run?.git?.published} onClick={()=>void folderAction(conversation.folderApplication?.state==='complete')}>{conversation.folderApplication?'Restore backup':'Apply to folder'}</Button>}
            </div>
          </>}
        </section>}
        {run&&!delivery&&<p className="chat-run-link"><Button onClick={()=>openPanel('Agents')}>Open run activity</Button></p>}
        {!decision&&(!delivery||delivery.state!=='running'&&conversation?.busy)&&(loading||sendState||conversation?.busy)&&<div className="working-note" role="status"><span className="activity-marker"/>{conversation?.busy?conversation.turn?.stage||loading:sendState||loading} {conversation?.turn?.startedAt&&conversation.busy&&<TurnElapsed start={conversation.turn.startedAt}/>}</div>}
      </div>
      <section className="center-detail" id="main-panel-Changes" role="tabpanel" aria-labelledby="main-tab-Changes" hidden={centerView!=='Changes'}>{changesPanel}</section>
      {conversation&&!conversation.importedScheduler&&
        <section className="center-detail advanced-center" id="main-panel-Workspace" hidden={centerView!=='Workspace'} role="tabpanel" aria-labelledby="main-tab-Workspace">
          {centerView==='Workspace'&&<React.Suspense fallback={<p role="status">Opening advanced workspace…</p>}>
            <AdvancedWorkspace key={conversation.id} task={conversation} profiles={profiles} items={boardItems} working={working}
              packets={run?.git?run.tasks.filter(item=>item.state==='passed').slice(0,12).map(item=>item.id):[]}
              onPacket={id=>void openReview(id)}
              onPreview={()=>openPanel('Browser')}
              onReview={id=>void job('Opening review…',async()=>{if(id!==conversation.id)await load(id,true,false);openCenter('Changes');requestAnimationFrame(()=>document.getElementById('changes-heading')?.focus());})}
              onChat={id=>void job('Opening discussion…',async()=>{if(id!==conversation.id)await load(id,true,false);openCenter('Chat');requestAnimationFrame(()=>document.getElementById('composer')?.focus());})}/>
          </React.Suspense>}
        </section>}
      <section className="center-detail" id="main-panel-Checks" role="tabpanel" aria-labelledby="main-tab-Checks" hidden={centerView!=='Checks'}>{checksPanel}</section>
      {centerView==='Board'&&<TaskBoard items={boardItems} current={conversation?.id} disabled={working} onOpen={id=>void job('Opening task…',()=>openBlocker(id))}/>}
      {activity&&centerView==='Chat'&&<Button className="new-activity" onClick={()=>{nearBottom.current=true;scroller.current?.scrollTo({top:scroller.current.scrollHeight});setActivity(false);}}>Jump to latest</Button>}
      <form ref={composer} hidden={centerView!=='Chat'} className="composer-area" onSubmit={event=>{event.preventDefault();void send();}}>
        {!conversation&&<h1 className="prompt-title">What should we build?</h1>}
        {centeredComposer&&conversation&&<div className="empty-thread"><h2>{conversation.standalone?'What would you like to ask?':repo?.empty?'What should we build?':'What should change?'}</h2>
          {!conversation.standalone&&!conversation.importedScheduler&&(!auto||!profiles.length)&&<div className="empty-thread-actions">
            {!auto&&<Button onClick={()=>{chooseMode('auto');document.getElementById('composer')?.focus();}} disabled={working}>Try Auto</Button>}
            {!profiles.length&&<Button icon="agent" onClick={()=>setModal('accounts')} disabled={working}>Connect AI account</Button>}
          </div>}
          {repo?.dirty&&mode!=='ask'&&<p className="warning">This task uses your latest commit. Uncommitted work stays in your checkout.</p>}</div>}
        {!working&&!canSteer&&auto&&conversation&&(optionsVisible||text.trim())&&<AutoGoal key={conversation.id} id={conversation.id} text={text} pin={autoPin} refresh={goalRefresh+pinVersion} disabled={working} showDetails={optionsVisible} notify={setNotice}/>}
        {(!conversation||!conversation.messages.length&&!conversation.hasRun&&!conversation.turn&&!conversation.delivery)&&<div className="composer-project-row" aria-label="Session location">
            {localTask&&<Button className="composer-project" icon="folder" disabled={working} onClick={()=>setProjectPicker('browse')}>{conversation.name}</Button>}
            {(!conversation||conversation.standalone)&&<Flyout className="project-origin" label="Choose a project" disabled={working}
              trigger={<><Icon name="folder" size={14}/><span>Standalone session</span></>}>
              {!conversation&&<Button icon="chat" onClick={()=>void newTask(undefined,'standalone')}>Start standalone chat</Button>}
              {recentProjects.map(item=><button key={item.id} type="button" title={item.projectPath} onClick={()=>void newTask(item.id)}>
                <Icon name="folder" size={15}/><span>{item.name}</span>
              </button>)}
              <Button icon="plus" onClick={()=>setProjectPicker('browse')}>New project</Button>
            </Flyout>}
        </div>}
        <div className="composer-shell">
          {approvedPaths.length>0&&<div className="composer-context-chips" aria-label="Approved files">
            {approvedPaths.slice(0,2).map(path=><Button type="button" key={path} icon="file" title={path}
              disabled={working} onClick={()=>openPanel('Context')}>{path}</Button>)}
            {approvedPaths.length>2&&<Button disabled={working} onClick={()=>openPanel('Context')}>+{approvedPaths.length-2} files</Button>}
          </div>}
          {conversation?.leadResume&&!conversation.hasRun&&!working&&<button type="button" className="mode-hint" disabled={!!text&&text!==conversation.leadResume.goal} onClick={()=>{if(conversation.leadResume!.auto){setAutoTask(conversation.id);localStorage.setItem('rivytt-auto:'+conversation.id,'on');}else setMode('split');setText(conversation.leadResume!.goal);document.getElementById('composer')?.focus()}}>{conversation.leadResume.auto?(conversation.plan?'Revise goal':'Resume goal'):'Resume split'} · {conversation.leadResume.verified}/{conversation.leadResume.total} verified</button>}
          {!auto&&hint&&hint.id!==mode&&!working&&<button className="mode-hint" type="button" onClick={()=>chooseMode(hint.id)}>Try {hint.name}</button>}
          {mode==='split'&&<div className="small"><label>Second worker <select value={partner} disabled={working} onChange={event=>setPartner(event.target.value)}><option value="">Same account · serial</option>{profiles.filter(p=>p.id!==profile).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label> One change per line. Use “After 1:” for a dependency.</div>}
          {auto&&<span className="sr-only" id="policy-help">Project permissions control approvals. Full access allows local work. Ask confirms changes. Approve for me uses scoped approvals. Bypass skips action confirmations.</span>}
          {canSteer&&conversation?.leadResume?.auto&&<details className="worker-controls">
            <summary>Manage workers</summary>
            <div className="worker-controls-list">
            {conversation.leadResume.tasks?.map(task=><div className="actions" key={task.path}>
              <button type="button" disabled={!!text} onClick={()=>{setText(task.path+': ');document.getElementById('composer')?.focus();}}>Revise {task.path}</button>
              {!task.verified&&<button type="button" aria-label={'Stop '+task.path} onClick={()=>void send(false,undefined,task.path)}>Stop</button>}
            </div>)}
            </div>
          </details>}
          <label className="sr-only" htmlFor="composer">Message Rivytt</label>
          <textarea id="composer" value={text} onChange={event=>setText(event.target.value)} placeholder={canSteer?'Refine this repair at the next checkpoint':conversation?'Message Rivytt…':'Ask anything, or choose a project to start building'} maxLength={canSteer?512:4096} readOnly={working&&!canSteer} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing&&event.keyCode!==229){event.preventDefault();if(!event.repeat)void send();}}}/>
          <div className="composer-toolbar">
            <Flyout label="Add" trigger={<Icon name="plus" size={16}/>} disabled={working}>
                {localTask&&<Button icon="file" onClick={()=>openPanel('Context')}>Choose project context</Button>}
                <Button icon="folder" onClick={()=>setProjectPicker('browse')}>Choose a project</Button>
                <Button icon="agent" onClick={()=>setModal('accounts')}>Manage accounts</Button>
                <Button icon="settings" onClick={()=>void dictate('settings')}>Voice setup</Button>
                {auto&&conversation&&<button type="button" aria-expanded={optionsVisible} onClick={()=>setOptionsTask(optionsVisible?'':conversation.id)}>{optionsVisible?'Hide task options':'Task options'}</button>}
              </Flyout>
            <AccountPicker profiles={profiles} value={auto?autoPin:profile} connection={capabilities} disabled={working} onManage={()=>setModal('accounts')}
              models={(auto?autoPin===profile:mode==='ask')?capabilities?.models:undefined} model={model} effort={effort} onRetry={()=>retryCatalog(v=>v+1)} onModel={value=>{setConnected(true);localStorage.setItem('rivytt-connected','on');setModel(value);setEffort('');}} onEffort={value=>setEffort(value as SendCommand['effort'])}
              onChange={id=>{
                if(conversation){
                  if(id)localStorage.setItem('rivytt-account:'+conversation.id,id);
                  else localStorage.removeItem('rivytt-account:'+conversation.id);
                }
                if(auto)refreshPin(v=>v+1);
                localStorage.setItem('rivytt-last-account',id);
                if(profile!==id){setCapabilities(null);setModel('');setEffort('');setProfile(id);}
              }}/>
            <span className="tool-spacer"/>
            <PermissionPicker value={conversation?.permissionMode||homePermission} disabled={working} onChange={next=>{
              if(!conversation){homePermissionChosen.current=true;setHomePermission(next);return;}
              const id=conversation.id;
              void job('Updating permissions…',async()=>{
                const value=await call<Conversation>('permissions-set',{version:1,id,mode:next});
                if(selected.current===id){
                  setConversation(value);
                  if(!value.standalone&&!value.importedScheduler){
                    localStorage.setItem('rivytt-auto:'+id,'on');setAutoTask(id);setOptionsTask('');
                  }
                }
              });
            }}/>
            {!conversation?.standalone&&<div className="task-options-controls" hidden={!optionsVisible||!conversation}>
              <label className="sr-only" htmlFor="mode">Request mode</label>
              <select title="Request mode · Review before sharing" id="mode" value={auto?'auto':mode} onChange={event=>chooseMode(event.target.value as SendCommand['mode']|'auto')} disabled={working}>
                {!conversation?.importedScheduler&&<option value="auto">Auto</option>}<option value="ask">Ask</option><option value="plan">Plan change</option>
                {repo&&<option value="node">{repo.empty?'Expense tracker · UI + API':'Locked Node project'}</option>}
                {repo&&!repo.empty&&<><option value="repair">Fix failing test</option><option value="split">Split tasks</option></>}
                {repo?.empty&&<><option value="build">Build browser app</option><option value="vite">Vite task list</option><option value="http">Node endpoint</option></>}
              </select>
            </div>}
            {conversation?.importedScheduler&&run?.localOnly&&<span className="composer-policy">Local only</span>}
            <button type="button" className="voice-open" aria-label="Dictate request" title="Dictate request" disabled={working||dictating} onClick={()=>void dictate('open')}>
              <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/></svg>
            </button>
            {canSteer&&text.trim()&&<Button className="primary" onClick={()=>void send()}>Queue correction</Button>}
            {delivery?.state==='running'&&conversation?<Button className="stop-turn" icon="stop" disabled={delivery.stop||delivery.stage==='Saving new files'}
              onClick={()=>void call<Conversation>('interrupt',{version:1,id:conversation.id,turnId:delivery.id}).then(next=>{if(selected.current===next.id)setConversation(next);},error=>setNotice(cleanError(error)))}>{delivery.stop?'Stopping…':'Stop build'}</Button>:
              conversation?.busy&&conversation.turn?<Button className="stop-turn" icon="stop" disabled={conversation.turn.status==='stopping'} onClick={()=>void interrupt()}>{conversation.turn.status==='stopping'?'Stopping…':'Stop response'}</Button>:
              <button className="send-button" type="submit" title="Send message" disabled={working||dictating||!text.trim()||Boolean(conversation?.importedScheduler&&run?.localOnly)} aria-label="Send message"><Icon name="send"/></button>}
          </div>
        </div>
        <div className="composer-foot"><div className="composer-context">
          {conversation&&!conversation.standalone&&optionsVisible&&<Button icon="file" disabled={working} onClick={()=>openPanel('Context')}>{contextReady?'Context approved':'Context'}</Button>}
          {conversation&&!auto&&mode==='ask'&&(capabilities||!connected)&&<details className="connection-note"><summary>Connection</summary><p>{connected&&capabilities?.transport==='codex-app-server'?'Connected Codex thread':capabilities?.reason||'Buffered replies'}</p>
            {conversation.turn&&!conversation.importedScheduler&&<Button disabled={working} onClick={()=>setResetFor(conversation.turn!.id)}>Reset chat thread</Button>}</details>}
        </div>{!conversation&&loading&&<span role="status">{loading}</span>}</div>
        {centeredComposer&&!text.trim()&&!working&&!conversation?.standalone&&<div className="composer-suggestions" aria-label="Starter prompts">
          {([
            ['Build an app','plus','Build an app that '],
            ['Fix a bug','fork','Fix the issue where '],
            ...(localTask?[['Explore code','search','Explain how this project is structured.']]:[]),
          ] as const).map(([name,icon,value])=><Button key={name} icon={icon==='fork'?'branches':icon} onClick={()=>{
            setText(value);document.getElementById('composer')?.focus();
          }}>{name}</Button>)}
        </div>}
      </form>
    </main>
    <aside id="workspace-inspector" className="inspector" aria-label="Workspace inspector" aria-hidden={!inspector||centerView==='Board'} inert={!inspector||centerView==='Board'}><div className="inspector-surface"><div className="inspector-controls"><span>Workspace</span><Button className="icon-only" icon="expand" aria-label={wide?'Narrow inspector':'Widen inspector'} onClick={()=>setWide(previous=>!previous)}/><Button className="icon-only" icon="close" aria-label="Close inspector" onClick={closeDetails}/></div>
      <div className="inspector-tabs" data-tab={currentTab} role="tablist" aria-label="Inspect workspace">{availableTabs.map(({id,name})=><button key={id} data-tabkey={id} role="tab" tabIndex={currentTab===id?0:-1} aria-selected={currentTab===id} onClick={()=>setTab(id)} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const buttons=[...event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role=tab]')];const index=buttons.indexOf(event.currentTarget);const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;setTab(buttons[next].dataset.tabkey!);buttons[next].focus();}}>{name}</button>)}</div>
      <div className="inspector-body" data-panel={currentTab} role="tabpanel" aria-label={availableTabs.find(item=>item.id===currentTab)?.name}>
        {currentTab==='Terminal'&&(conversation&&!conversation.importedScheduler&&!conversation.standalone?<React.Suspense fallback={<p role="status">Loading terminal…</p>}><TaskTerminal key={conversation.id} id={conversation.id}/></React.Suspense>:<p>Choose a local task to open a terminal.</p>)}
        {currentTab==='Summary'&&<TaskSummary conversation={conversation} run={run} repo={repo} profile={profiles.find(item=>item.id===profile)} status={taskStatus} onContext={()=>openPanel('Context')} onFiles={()=>openPanel('Files')} onChanges={()=>openCenter('Changes')} onChecks={()=>openCenter('Checks')} onActivity={()=>openPanel('Agents')} onPlan={()=>openPanel('Plan')}/>}
        {currentTab==='Files'&&<TaskFiles recipient={profile} conversation={conversation} repo={repo} disabled={working||fileReading} onContext={()=>openPanel('Context')} onOpen={path=>void openLocalFile(path)} onChanges={()=>openCenter('Changes')}/>}
        {currentTab==='Browser'&&conversation&&<DevPreview checks={repo?.checks||[]} key={conversation.id} id={conversation.id} profile={profile} focusRepair={reviewFocus} review={async()=>{
          const id=conversation.id,next=await call<Conversation>('get',{id});
          if(selected.current!==id)return;
          setConversation(next);openCenter('Chat');openPanel('Plan');await refreshList();
        }} correct={value=>{setMode('plan');setText(old=>[old,value].filter(Boolean).join('\n'));document.getElementById('composer')?.focus()}}/>}
        {currentTab==='Browser'&&conversation&&<section className="scope-summary"><p>Right-click an element in the preview to attach it here. Captures stay in memory and are never sent to a provider.</p>
          <button onClick={()=>void job('Reading capture…',async()=>{const id=conversation.id,png=await call<string|null>('preview-capture',{id});setCapture(png?{id,png}:null);})}>Refresh capture</button>
          {capture&&capture.id===conversation.id&&<><img width="100%" alt="Selected preview element" src={capture.png}/><button onClick={()=>void job('Removing capture…',async()=>{await call('preview-clear',{id:conversation.id});setCapture(null);})}>Remove capture</button></>}</section>}
        {fileReading&&currentTab==='Files'&&<p role="status">Loading local preview…</p>}
        {currentTab==='Browser'&&<TaskBrowser ready={Boolean(conversation?.browserApp&&run?.git?.published)} disabled={working} onPreview={()=>void job('Opening app preview…',async()=>{await call('preview-app',{id:conversation!.id});})}/>}
        {currentTab==='Context'&&(mode==='ask'&&conversation&&!conversation.importedScheduler&&!conversation.standalone?<ContextSelection key={conversation.id+':'+profile+':'+rangeContext+':'+contextReset} reviewRequest={reviewRequest} wholeFiles={!rangeContext} id={conversation.id} scopeVersion={conversation.contextRevision||0} profile={profile} query={text} disabled={working} onDirty={markContextDirty} onChanged={current=>{if(selected.current===current.id)setConversation(current);}}/>:<section className="execution-context"><div className="execution-context-scroll"><h2>Execution context</h2><p>Plans use whole committed files, or folder snapshots, with existing size limits. Approval belongs to the selected account.</p>{!repo?<p>Choose a project folder first.</p>:<>
          {conversation?.discovery&&<details open className="scope-summary"><summary>Local project scan</summary>
            <p>{conversation.discovery.omitted} excluded · {conversation.discovery.unsearched} unsearched</p>
            {conversation.discovery.dirty&&<p>Local edits may differ from committed execution inputs.</p>}
            {conversation.discovery.entries.map(line=><div key={line}>{line}</div>)}
            {conversation.discovery.references.map((line,i)=><div key={i}>{line}</div>)}
            {!!conversation.discovery.manifests.length&&<p>Detected scripts · never run automatically</p>}
            {conversation.discovery.manifests.map(line=><div key={line}>{line}</div>)}
          </details>}
          {!repo.empty&&<section className="scope-summary" aria-label="Proposed permissions"><strong>Review permissions</strong>
            {([['Edit',selection.writePaths],['Read',selection.readPaths],['Create',selection.newPaths],['Check',selection.checks]] as const).map(([name,paths])=>paths.length>0&&<div key={name}>{name} · {paths.join(', ')}</div>)}
            <p>Only approved sources go to your account. Package scripts require a supported private runner.</p>
          </section>}
          <p className="repo-path">{repo.root}</p><p className="small">{repo.kind==='folder'?'Folder mode · Verified results require approval before applying to your files.':'Git mode · Agent runs use committed source.'}</p>{!repo.empty&&!repo.checks.length&&<p className="warning">Auto repairs need a Node, Python or Go test. Ask / discuss works without checks.</p>}{repo.kind==='git'&&repo.dirty&&<p className="warning">Uncommitted changes are excluded.</p>}{repo.truncated&&<p className="warning">Large repository: guided inventory is limited.</p>}
          {mode==='node'?<div className="starter-context"><h3>{repo.empty?'Expense tracker · UI + API':'Offline Node workspace'}</h3>
            <p>{repo.empty?'Describe your tracker. Run node server.cjs after applying. The private preview uses the same logic offline.':'Name the module and its test. Rivytt follows relative imports and asks you to review the file list. Requires an npm v3 lockfile and no external packages.'}</p>
            <p>Node 24 in Docker · 3 requests maximum · No installs or downloads.</p></div>:repo.empty&&(mode==='vite'||mode==='http')?<div className="starter-context"><h3>{mode==='vite'?'TypeScript task list':'Node JSON endpoint'}</h3><p>{mode==='vite'?'Describe the task list. Rivytt builds it with pinned Vite and checks persistence after reload. First use needs package download approval.':'Describe the JSON response for GET /. Rivytt starts a private server and checks the response and health endpoint.'}</p><p>Requires Docker Desktop in Linux mode. Up to three requests. Review before applying.</p></div>:repo.empty?<div className="starter-context"><h3>Ready for a new app</h3><p>Describe what it should do in the message box. No file selection or test setup needed.</p><ul><li>HTML, CSS and JavaScript</li><li>Runs offline in your browser</li><li>No package installation or API key</li></ul><p>Rivytt creates four app files and an independent check in a private workspace. Your folder stays empty until you apply the result.</p><p className="small">Built-in checks cover structure and JavaScript syntax. Review app behavior before approving. Backend services and dependency-based frameworks need an existing project.</p></div>:<>          <label>Find files<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Filter project paths"/></label><div className="context-files">{repo.files.filter(path=>path.toLowerCase().includes(query.toLowerCase())).slice(0,200).map(path=><label key={path} className="context-row"><span>{path}</span><select aria-label={`Permission for ${path}`} disabled={working||conversation?.hasRun} value={selection.writePaths.includes(path)?'edit':selection.readPaths.includes(path)?'read':'none'} onChange={event=>editSelection({...selection,writePaths:[...selection.writePaths.filter(item=>item!==path),...(event.target.value==='edit'?[path]:[])],readPaths:[...selection.readPaths.filter(item=>item!==path),...(event.target.value==='read'?[path]:[])]})}><option value="none">Exclude</option><option value="read">Read</option><option value="edit">Edit</option></select></label>)}</div>
          <h3>Independent checks</h3><div className="check-picker">{repo.checks.map(path=><label key={path}><input type="checkbox" disabled={working||conversation?.hasRun} checked={selection.checks.includes(path)} onChange={event=>editSelection({...selection,checks:event.target.checked?[...selection.checks,path]:selection.checks.filter(item=>item!==path)})}/>{path}</label>)}</div>
          <label>New file paths<textarea value={selection.newPaths.join('\n')} disabled={working||conversation?.hasRun} rows={2} placeholder="One path per line" onChange={event=>editSelection({...selection,newPaths:event.target.value.split('\n')})}/></label><label className="check-label"><input type="checkbox" disabled={working||conversation?.hasRun} checked={Boolean(selection.allowDelete)} onChange={event=>editSelection({...selection,allowDelete:event.target.checked})}/>Allow selected file deletion</label>
          </> }</> }</div>{repo&&!repo.empty&&<footer className="context-approval"><p>{!profile?'Choose an AI account before approving.':`${selection.readPaths.length+selection.writePaths.length} source files · ${selection.checks.length} independent checks`}</p><Button className="primary" disabled={!conversation||working||conversation.hasRun||!profile} onClick={()=>void job('Validating context…',async()=>{const current=await contextCall<Conversation>({version:1,action:'context',id:conversation!.id,profile,selection:{...selection,newPaths:selection.newPaths.map(path=>path.trim()).filter(Boolean)}});if(selected.current!==current.id)return;setConversation(current);setSelection(current.selection);markContextDirty(false);setInspector(!overlayInspector.matches);setNotice('Context approved. Describe your change in the conversation.');})}>Approve selected context</Button><details><summary>Scope limits</summary><p className="small">Up to 24 source files and 16 checks. Individual source files have an 8 KiB limit.</p></details></footer>}</section>)}
        {currentTab==='Plan'&&conversation?.plan?.plan&&!conversation.hasRun&&<section className="scope-summary">
          <label>Independent review<select value={reviewer} disabled={working} onChange={event=>setReviewer(event.target.value)}>
            <option value="">Choose reviewer…</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
          <p>One fresh session. Review the file list before sharing edits. Findings never approve a run.</p>
          <button disabled={working||!profiles.some(p=>p.id===reviewer)} onClick={()=>void job('Reviewing changes…',async()=>{
            const current=await contextCall<Conversation>({version:1,action:'review-draft',requestId:crypto.randomUUID(),id:conversation.id,profile:reviewer,revision:conversation.revision});
            if(selected.current===current.id){setConversation(current);openCenter('Chat');}
          })}>Request review</button>
        </section>}
        {currentTab==='Plan'&&(conversation?.plan?.plan?<PlanCard draft={conversation.plan} current canApprove={false} working={working}/>:<Empty icon="branches" title="A plan starts with your request" text="Choose context, then send a request using Plan change."/>)}
        {currentTab==='Agents'&&<><h2>Activity</h2>
          {conversation?.browserApp&&delivery?.state==='complete'&&conversation.folderMode&&conversation.folderApplication?.state!=='restored'&&<Button disabled={working||!run?.git?.published} onClick={()=>void folderAction(conversation.folderApplication?.state==='complete')}>{conversation.folderApplication?'Restore backup':'Apply to folder'}</Button>}
          {conversation?.messages.some(message=>message.role==='system'||message.repair?.length||message.accountName)&&
            <details><summary>Run history</summary><ol className="run-history">
              {conversation.messages.filter(message=>message.role==='system'||message.repair?.length||message.accountName).slice(-messageCount).map(message=>
                <li key={message.id}>
                  <time dateTime={new Date(message.at).toISOString()}>{new Date(message.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>
                  {message.role==='system'?<p>{message.text}</p>:<p>{[message.accountName,message.model].filter(Boolean).join(' · ')}</p>}
                  {message.repair?.length?<ul>{message.repair.map((event,i)=><li key={i}>{event.stage}{event.ms!==undefined?' · '+event.ms+' ms':''}</li>)}</ul>:null}
                </li>)}
            </ol>{conversation.messages.length>messageCount&&<Button onClick={()=>setMessageCount(count=>count+100)}>Load older activity</Button>}</details>}
        {run&&!delivery&&conversation?.browserApp&&conversation.folderMode&&!run.git?.published&&!run.coordinator&&run.state==='passed'&&<Button className="primary" disabled={working} onClick={()=>void job('Finishing...',async()=>{const next=await call<Conversation>('finish-delivery',{version:1,id:conversation.id,revision:conversation.revision});if(selected.current===next.id)setConversation(next);})}>Finish this run</Button>}
        {run&&(!delivery||delivery.state==='attention'||delivery.state==='stopped')&&<section className="execution-card" aria-label="Verified run state"><div className="execution-title"><Icon name="branches"/><div><h2>{runTitle(run)}</h2><p>{run.summary.passed} of {run.summary.tasks} tasks checked · journal {run.cursor}</p></div><span className="badge">{run.coordinator?'Working':label(run.state)}</span></div>
          <progress max={Math.max(1,run.summary.tasks)} value={run.summary.passed} aria-label="Verified task progress"/>
          <WorkSummary run={run} onChanges={()=>openCenter('Changes')} onChecks={()=>openCenter('Checks')}/><p>{runGuidance(run)}</p><div className="actions"><Button className="primary" icon="play" hidden={terminal||run.coordinator||run.pausedAt!==null} disabled={working||terminal||run.coordinator||run.pausedAt!==null} onClick={()=>void control('start')}>Start work</Button>
            <Button icon="pause" hidden={terminal||!run.coordinator||run.pausedAt!==null||run.state==='passed'} disabled={working||terminal||run.pausedAt!==null||run.state==='passed'} onClick={()=>void control('pause')}>Pause</Button><Button icon="play" hidden={terminal||(run.pausedAt===null&&run.state!=='blocked')} disabled={working||terminal||(run.pausedAt===null&&run.state!=='blocked')} onClick={()=>void control('resume')}>Resume</Button>
            <Button icon="stop" className="danger" hidden={terminal} disabled={working||terminal} onClick={()=>void control('cancel')}>Cancel</Button></div>
          {run.git?.approval&&<div className="approval-strip"><strong>Verified commit {run.git.approval.commit.slice(0,10)}</strong><p>Private publication preserves your original checkout.</p><div className="actions"><Button disabled={working||run.git.approval.current} onClick={()=>void control('approve',run.git!.approval!.commit)}>Approve private publication</Button><Button disabled={working} onClick={()=>void control('reject',run.git!.approval!.commit)}>Reject</Button></div></div>}
          {run.git?.published&&<div className="success">Published private commit {run.git.published.slice(0,12)}. Export the result or back up this run from Existing runs.
            {conversation?.browserApp&&<Button disabled={working} onClick={()=>void job('Opening app preview…',async()=>{await call('preview-app',{id:conversation.id});})}>Preview browser app</Button>}
            {conversation?.folderMode&&<><p>{conversation.folderApplication?.state==='complete'?'Verified changes applied to your folder.':conversation.folderApplication?.state==='restored'?'Original folder files restored.':'Your folder stays unchanged until you apply this result.'}</p><div className="actions">
              <Button disabled={working||conversation.folderApplication?.state==='complete'} onClick={()=>void folderAction()}>Apply verified changes to folder</Button>
              {conversation.folderApplication&&conversation.folderApplication.state!=='restored'&&<Button disabled={working} onClick={()=>void folderAction(true)}>Restore folder backup</Button>}
            </div></>}
          </div>}
        </section>}
{run?<><p>Actual workers and sealed results from the run journal.</p>{run.tasks.map(task=><div key={task.id} className="worker-row" data-task={task.id} data-state={task.state}><span className={`state-icon ${task.state}`}><Icon name={task.state==='passed'?'check':'agent'}/></span><div><strong>{run.graph.find(item=>item.id===task.id)?.goal||task.id}</strong><p>{task.adapter==='deterministic'?(conversation?.folderMode?'Local snapshot worker':'Local Git worker'):label(task.adapter)} · {label(task.state)}</p>{task.reason&&<p className="warning">{label(task.reason)}</p>}{run.attempts.filter(attempt=>attempt.task===task.id).slice(-1).map(attempt=><p className="small" key={attempt.id}>{attempt.profile?`${attempt.profile} · ${attempt.authentication?.after?'Account checked before and after':'Identity check pending'}`:`Attempt ${label(attempt.phase)}`}</p>)}</div></div>)}<div className="integration-note"><Icon name="branches"/><h3>Integration</h3><p>{runGuidance(run)}</p></div></>:<><p>{taskStatus}</p>{conversation?.turn?<details open><summary>Latest response</summary><p>{conversation.turn.stage}</p><p>{conversation.turn.accountName}</p><p>{conversation.turn.output==='live'?'Live output':'Buffered output'} · {conversation.turn.model}</p></details>:<p>Send a question to start a discussion, or choose Plan change to prepare verified work.</p>}</>}</>}


      </div></div></aside>
    {preflight&&<Modal busy={Boolean(loading)} title="Review project context" onClose={()=>{if(!loading)setPreflight(false);}}><div className="preflight-recipient"><strong>Send to</strong><span>{profiles.find(item=>item.id===profile)?.name||'Choose an AI account'}</span></div><p>Review local suggestions before sharing. Nothing sent yet.</p>{contextDirty&&<p className="warning">You have unapproved context changes. Continuing without files clears that selection for this account.</p>}{preflightError&&<p className="warning" role="alert">{preflightError}</p>}<div className="actions"><Button className="primary" disabled={working} onClick={()=>{setPreflight(false);openPanel('Context');setReviewRequest(value=>value+1);}}>Review files</Button><Button disabled={working} onClick={()=>void continueWithoutFiles()}>Continue without files</Button></div><p className="small">Without files, the account cannot inspect your code.</p></Modal>}
    {resetFor&&resetFor===conversation?.turn?.id&&<Modal title="Reset chat thread?" onClose={()=>setResetFor('')}>
      <p>Reset all accounts in this task. Keep local history and approvals. Pending corrections expire.</p>
      <div className="actions"><Button onClick={()=>setResetFor('')}>Cancel</Button><Button disabled={working} onClick={()=>void resetThread()}>Reset thread</Button></div>
    </Modal>}
    {queueOpen&&conversation&&<FollowUps profile={profile} canSend={mode==='ask'&&!scopeDirty.current&&Boolean(conversation.context?.recipient.id===profile||(!conversation.contextRequired&&repo?.empty))}
      correct={item=>{setQueueOpen(false);void send(false,item);}} key={conversation.id} current={conversation} blocked={working||!!text.trim()} close={()=>setQueueOpen(false)}
      update={setConversation} useText={value=>{setCenterView('Chat');setText(value);setQueueOpen(false);}}
      forked={async id=>{setQueueOpen(false);await job('Opening checkpoint…',async()=>{await refreshList();await load(id);});}}/>}
    {help&&<Modal title="Quick guide" onClose={()=>setHelp(false)}>
      <p>Ask a question in a standalone session. Choose a project to work with files.</p>
      <p>Auto checks changes privately. New offline apps save to empty folders.</p>
      <p>Ctrl+P · Commands and tasks<br/>Ctrl+K · Focus message<br/>Ctrl+Shift+M · Models</p>
    </Modal>}
    {projectPicker&&!modal&&<Modal title="New project" busy={working} onClose={()=>{setProjectPicker(null);requestAnimationFrame(()=>document.getElementById("composer")?.focus());}}>
      {notice&&<p role="alert">{notice}</p>}
      <p>How do you want to start?</p>
      <div className="project-choices">
        <Button data-dialog-focus icon="folder" disabled={working} onClick={()=>void newTask(undefined,'folder',projectPicker==='send')}>Open a local folder</Button>
        <Button icon="branches" disabled={working} onClick={()=>void newTask(undefined,'git',projectPicker==='send')}>Open a Git repository</Button>
        <Button icon="plus" disabled={working} onClick={()=>void newTask(undefined,'create',projectPicker==='send')}>Start a new folder</Button>
        {!conversation&&<Button icon="chat" disabled={working} onClick={()=>void newTask(undefined,'standalone',projectPicker==='send')}>{projectPicker==='send'?'Send as standalone chat':'Start standalone chat'}</Button>}
      </div>
    </Modal>}
    {(modal==='accounts'||modal==='settings'||modal==='sync')&&<SettingsPage initial={modal} profiles={profiles} setProfiles={setProfiles}
      job={job} working={working} theme={theme} setTheme={setTheme} effects={effects} setEffects={setEffects}
      formatted={formatted} setFormatted={setFormatted} connected={connected}
      setConnected={value=>{setConnected(value);localStorage.setItem('rivytt-connected',value?'on':'off');setModel('');setEffort('');}}
      rangeContext={rangeContext} setRangeContext={value=>{
        setRangeContext(value);localStorage.setItem('rivytt-range-context',value?'on':'off');
        if(!conversation||conversation.standalone)return;
        markContextDirty(true);
        void contextCall<Conversation>({version:1,action:'context-revoke',id:conversation.id}).then(current=>{
          if(selected.current===current.id)setConversation(current);
        },error=>setNotice(cleanError(error)));
      }} projectId={conversation&&!conversation.importedScheduler&&!conversation.standalone?conversation.id:undefined}
      goalRefresh={goalRefresh} onAutomations={()=>setModal('automations')} onVoice={()=>void dictate('settings')}
      chatCount={list.length} onDeleteChats={()=>deleteHistory('all')}
      onRestored={async()=>{await refreshList();setModal('history');}} onClose={()=>setModal(null)} notice={notice}/>}
    {(modal==='automations'||modal==='history')&&<Modal title={modal==='automations'?'Automations':'Existing runs'} onClose={()=>setModal(null)}>
      {modal==='automations'&&conversation&&<Automations key={conversation.id} id={conversation.id}/>}
      {modal==='history'&&<><p>Open a saved run. Evidence stays unchanged.</p>{legacy.length?legacy.map(item=><div className="history-row" key={item.id}><strong>{item.title}</strong><div className="actions"><Button onClick={()=>void job('Linking existing run…',async()=>{const current=await call<Conversation>('import',{id:item.id});setModal(null);await load(current.id);await refreshList();})}>Open conversation</Button><Button onClick={()=>void job('Creating backup…',async()=>{const result=await api.backup(item.id);if(result)setNotice('Backup saved to '+result.archive);})}>Back up</Button>{item.kind==='state'&&<Button onClick={()=>void job('Exporting verified result…',async()=>{const result=await api.exportResult(item.id);if(result)setNotice('Exported to '+result.file);})}>Export ZIP</Button>}</div></div>):<p>No existing runs yet.</p>}</>}
    </Modal>}
    {palette&&<Modal title="Commands and tasks" onClose={()=>setPalette(false)}>
      <Commands items={boardItems} busy={working} pins={pins}
        onPin={id=>setPins(old=>old.includes(id)?old.filter(p=>p!==id):[id,...old].slice(0,100))}
        onTask={id=>{setPalette(false);void job('Opening task…',()=>load(id));}}
        onBlocker={id=>{setPalette(false);void job('Opening task…',()=>openBlocker(id));}}
        files={(repo?.files||[]).map(path=>({path,open:()=>{setPalette(false);void openLocalFile(path);}}))}
        actions={{
          'New task':()=>{setPalette(false);setProjectPicker('browse');},
          ...(history.current.at>0?{'Resume previous task':()=>{setPalette(false);void moveHistory(-1);}}:{}),
          'Dictate request':()=>{setPalette(false);openCenter('Chat');void dictate('open');},
          ...(auto&&conversation?{
            'Task options':()=>{setPalette(false);openCenter('Chat');setOptionsTask(conversation!.id);requestAnimationFrame(()=>document.querySelector<HTMLElement>('.task-options')?.focus());}}:{}),
          'Task board':()=>{setPalette(false);openCenter('Board');},
          'Accounts':()=>{setPalette(false);setModal('accounts');},
          ...(conversation&&!conversation.importedScheduler&&!conversation.standalone?{'Advanced workspace':()=>{setPalette(false);openCenter('Workspace');},'Automations':()=>{setPalette(false);setModal('automations');}}:{}),
          'Settings':()=>{setPalette(false);setModal('settings');},
          ...(conversation&&!conversation.standalone?Object.fromEntries(['Files','Browser','Terminal','Context','Agents','Plan'].map(name=>[name,()=>{setPalette(false);openCenter('Chat');openPanel(name); }])):{})
        }}/>
    </Modal>}
    {filePreview&&conversation&&repo&&<Modal title="Local file preview" busy={editorLocked} onClose={()=>setFilePreview(null)}>
      <LocalEditor profile={profile} staged={async()=>{
          const id=conversation.id,next=await call<Conversation>('get',{id});
          if(selected.current===id){setConversation(next);setFilePreview(null);openPanel('Plan');await refreshList();}
        }} key={conversation.id} task={conversation.id} initial={filePreview} repo={repo} lock={setEditorLocked} close={()=>setFilePreview(null)}
        sharing={()=>{setFilePreview(null);openPanel('Context');}}
        readPage={startLine=>contextCall<ContextRange>({action:'context-preview',version:1,id:conversation.id,requestId:crypto.randomUUID(),range:{path:filePreview.path,startLine}})}
        read={path=>contextCall<ContextRange>({action:'context-preview',version:1,id:conversation.id,requestId:crypto.randomUUID(),range:{path,wholeFile:true}})}
        review={async(check,edits)=>{
          const result=await contextCall<Conversation>({action:'local-draft',version:1,id:conversation.id,revision:conversation.revision,check,edits});
          if(selected.current===result.id){setConversation(result);setFilePreview(null);openPanel('Plan');}
          return result;
        }}/>
    </Modal>}
    {citation&&<Modal title="Approved source citation" onClose={()=>setCitation(null)}><h3>{citation.path} · L{citation.startLine}–{citation.endLine}</h3><p>Exact approved range · file hash {citation.fileHash.slice(0,12)}</p><pre tabIndex={0} aria-label="Approved source range">{citation.text?.split('\n').map((line,i)=>(citation.startLine+i)+'  '+line).join('\n')}</pre></Modal>}
    {packet&&<Review key={packet.token} id={conversation!.id} packet={packet} onClose={()=>setPacket(null)} working={working} submit={receipt=>job('Recording independent review…',async()=>{const current=await call<Conversation>('review',{id:conversation!.id,task:packet.task,receipt});if(selected.current===current.id){setConversation(current);setPacket(null);if(receipt.verdict==='approved'){nearBottom.current=true;setCenterView('Chat');}}})}/>}
  </div>;
}

function cleanError(error:unknown){return (error instanceof Error?error.message:String(error)).replace(/^Error invoking remote method '[^']+': Error: /,'');}
function Empty({icon,title,text}:{icon:string;title:string;text:string}){return <div className="empty-panel"><Icon name={icon} size={30}/><h3>{title}</h3><p>{text}</p></div>;}
function PlanCard({draft,current,canApprove,working,onApprove}:{draft:Plan;current:boolean;canApprove:boolean;working:boolean;onApprove?:()=>void}){return <section className="plan-card"><header><Icon name="branches"/><strong>{current?'Scoped plan':'Previous plan revision'}</strong><span className="badge">{draft.plan?.tasks.length} {draft.plan?.tasks.length===1?'task':'tasks'}</span></header>{draft.plan?.tasks.map(task=><div className="plan-row" key={task.id}><Icon name="file"/><div><strong>{draft.intents[task.id]?.goal||task.id}</strong><p>{task.dependsOn.length?'After '+task.dependsOn.join(', '):'Can start independently'}</p><details><summary>Acceptance & changes</summary><ul>{draft.intents[task.id]?.acceptance.map(item=><li key={item}>{item}</li>)}</ul>{task.edits?.map(edit=><details key={edit.path}><summary>{edit.path}</summary><p>Before</p><pre>{edit.before??'(new file)'}</pre><p>After</p><pre>{edit.after??'(delete)'}</pre></details>)}</details></div></div>)}<DependencyMap tasks={draft.plan?.tasks || []}/><footer>Base {draft.base.slice(0,10)} · {draft.plan?.finalChecks.length} final checks{canApprove&&<Button className="primary" disabled={working} onClick={onApprove}>Approve plan & create run</Button>}</footer></section>;}
function Modal({title,onClose,children,busy=false}:{title:string;onClose:()=>void;children:React.ReactNode;busy?:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const previous=document.activeElement as HTMLElement;ref.current?.showModal();ref.current?.querySelector<HTMLElement>('[data-dialog-focus]')?.focus();return()=>previous?.focus();},[]);return <dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();if(!busy)onClose();}} aria-busy={busy} className="modal"><header><h2>{title}</h2><Button className="icon-only" icon="close" aria-label="Close dialog" disabled={busy} onClick={onClose}/></header><div className="modal-body">{children}</div></dialog>;}
function Review({id,packet,onClose,working,submit}:{id:string;packet:Packet;onClose:()=>void;working:boolean;submit:(receipt:Record<string,unknown>)=>Promise<void>}){const[name,setName]=useState(''),[notes,setNotes]=useState(''),[checked,setChecked]=useState(false),[page,setPage]=useState(0);
  const pages=packet.pages,[diff,setDiff]=useState(packet.diff),[loading,setLoading]=useState(false),[failure,setFailure]=useState('');
  const [furthest,setFurthest]=useState(0);
  async function move(next:number){
    setLoading(true);setFailure('');
    try{
      const value=await call<string>('review-page',{id,token:packet.token,page:next});
      setDiff(value);setPage(next);setFurthest(previous=>Math.max(previous,next));
    }catch(error){setFailure(cleanError(error));}
    finally{setLoading(false);}
  }
  return <Modal title={'Independent review · '+packet.task} onClose={onClose}><p>Commit <code>{packet.commit}</code></p><h3>Requirements</h3><ul>{packet.requirements.map(item=><li key={item}>{item}</li>)}</ul><pre className="diff" aria-label="Exact commit diff">{diff}</pre>{failure&&<p role="alert">{failure}</p>}{pages>1&&<div className="actions"><Button disabled={loading||!page} onClick={()=>void move(page-1)}>Previous diff page</Button><span>{page+1} / {pages}</span><Button disabled={loading||page===pages-1} onClick={()=>void move(page+1)}>Next diff page</Button></div>}{packet.receipt?<div className="success">{label(packet.receipt.verdict)} by {packet.receipt.reviewer}<p>{packet.receipt.notes}</p></div>:packet.previewRedacted?<p className="warning">This preview was redacted. It cannot be approved from this interface.</p>:<form onSubmit={event=>event.preventDefault()}><label>Independent reviewer<input value={name} maxLength={128} onChange={event=>setName(event.target.value)} required/></label><label>Review findings<textarea value={notes} maxLength={4000} rows={3} onChange={event=>setNotes(event.target.value)} required/></label><label className="check-label"><input type="checkbox" disabled={furthest<pages-1} checked={checked} onChange={event=>setChecked(event.target.checked)}/>I reviewed the requirements and complete commit diff.</label><div className="actions">{['approved','rejected'].map(verdict=><Button key={verdict} className={verdict==='approved'?'primary':'danger'} disabled={working||loading||!!failure||furthest<pages-1||!name.trim()||!notes.trim()||!checked} onClick={()=>void submit({task:packet.task,commit:packet.commit,packetHash:packet.packetHash,reviewer:name,notes,verdict})}>{verdict==='approved'?'Approve review':'Reject review'}</Button>)}</div></form>}</Modal>;}
class Boundary extends React.Component<{children:React.ReactNode},{error:string}>{state={error:''};static getDerivedStateFromError(error:Error){return{error:error.message};}render(){return this.state.error?<section className="fatal"><h1>Workspace could not render</h1><p>{this.state.error}</p><Button onClick={()=>location.reload()}>Reload workspace</Button><Button onClick={()=>void api.advanced()}>Open recovery tools</Button></section>:this.props.children;}}
createRoot(document.getElementById('root')!).render(<Boundary><App/></Boundary>);






function FollowUps({current,blocked,close,update,useText,forked,profile,correct,canSend}:{profile:string;canSend:boolean;correct:(item:{id:string;text:string})=>void;current:Conversation;blocked:boolean;close:()=>void;update:(v:Conversation)=>void;useText:(v:string)=>void;forked:(id:string)=>Promise<void>}){
  const [draft,setDraft]=useState(''),[editing,setEditing]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const list=current.queue||[],last=current.messages.at(-1);
  const [origin]=useState(()=>current.busy&&last?.delivery&&current.turn?{turnId:current.turn.id,profile:current.turn.profile,contextRevision:current.contextRevision||0,accountName:current.turn.accountName,provider:current.turn.provider}:null);
  async function act(command:QueueCommand,load?:string){
    if(busy)return;
    setBusy(true);setError('');
    try{
      const next=await api.workspace(command) as Conversation;
      if(command.action==='fork'){await forked(next.id);return;}
      update(next);
      if(load)useText(load);
      if(command.change==='edit'||command.change==='add'||command.change==='cancel'&&editing===command.item){setEditing('');setDraft('');}
    }catch(e){setError(cleanError(e));}finally{setBusy(false);}
  }
  const base={version:1,action:'queue',id:current.id,revision:current.queueRevision||0} as const;
  return <Modal title="Follow-up queue" busy={busy} onClose={close}>
    {origin?<p><strong>{origin.accountName}</strong> · {origin.provider==='antigravity'?'Google replies arrive when complete.':'Live instruction changes are unavailable for this connection.'} Queue a correction for this turn or stop and edit your question. Nothing sends automatically.</p>:<p>Local drafts only. Review the account and context in the composer before sending.</p>}
    <label>Follow-up<textarea rows={3} value={draft} maxLength={4096} onChange={e=>setDraft(e.target.value)}/></label>
    <Button disabled={busy||!draft.trim()} onClick={()=>void act({...base,...(origin&&!editing?{turnId:origin.turnId,profile:origin.profile,contextRevision:origin.contextRevision}:{}),change:editing?'edit':'add',item:editing||undefined,text:draft})}>{editing?'Save edit':'Add to queue'}</Button>
    {editing&&<Button onClick={()=>{setEditing('');setDraft('');}}>Cancel edit</Button>}
    {error&&<p role="alert">{error}</p>}
    <ol>{list.map(({id:item,text,origin:pin},i)=><li key={item}><p style={{overflowWrap:'anywhere'}}>{text}</p><div className="actions">
      {pin?<><span>{pin.accountName} · {current.turn?.id!==pin.turnId||pin.contextRevision!==(current.contextRevision||0)?'Turn or context changed':pin.profile!==profile?'Select the original account':current.busy?'Waiting for this turn':canSend?'Ready for review':'Choose Ask and review context'}</span>
        <Button disabled={busy||blocked||!!draft||!canSend||pin.profile!==profile||current.turn?.id!==pin.turnId||pin.contextRevision!==(current.contextRevision||0)} onClick={()=>correct({id:item,text})}>Send correction</Button></>:<Button disabled={busy||blocked||!!draft} onClick={()=>void act({...base,change:'cancel',item},text)}>Move to composer</Button>}
      <Button disabled={busy||!!draft} onClick={()=>{setDraft(text);setEditing(item);}}>Edit</Button>
      <Button disabled={busy||!i} onClick={()=>void act({...base,change:'up',item})}>Up</Button>
      <Button disabled={busy||i===list.length-1} onClick={()=>void act({...base,change:'down',item})}>Down</Button>
      <Button disabled={busy} onClick={()=>void act({...base,change:'cancel',item})}>Remove</Button>
    </div></li>)}</ol>
    {blocked&&<p>Wait for the current task and clear the composer before moving a draft.</p>}
    <h3>Checkpoint</h3><p>Start a separate task with the last eight messages for local reference. File approvals stay here.</p>
    <Button disabled={busy||current.busy||last?.role!=='assistant'||last.status!=='complete'||!!draft} onClick={()=>void act({version:1,action:'fork',id:current.id,checkpoint:last!.id})}>Fork latest reply</Button>
  </Modal>;
}
