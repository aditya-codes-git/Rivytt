import React, { useEffect, useRef, useState } from 'react';
import type { Desktop, Profile } from './types';

type Job = (title:string, action:()=>Promise<void>)=>Promise<void>;
type Props = {profiles:Profile[];setProfiles:(profiles:Profile[])=>void;job:Job;working:boolean};
type Login = Awaited<ReturnType<Desktop['loginStatus']>>;
const api = window.rivyttDesktop;

function ProviderLogo({google}:{google:boolean}) {
  return <span className={'provider-logo'+(google?'':' provider-openai')}><img src={'./providers/'+(google?'google':'openai')+'.svg'} width="28" height="28" alt=""/></span>;
}

export function Accounts({profiles,setProfiles,job,working}:Props) {
  const [login,setLogin]=useState<Login>(),[error,setError]=useState(''),[feedback,setFeedback]=useState('');
  const [readiness,setReadiness]=useState<Awaited<ReturnType<Desktop['readiness']>>>();
  const [selected,setSelected]=useState<'codex'|'antigravity'>(()=>profiles.length&&profiles.every(p=>p.provider==='antigravity')?'antigravity':'codex');
  const [search,setSearch]=useState('');
  const [compact,setCompact]=useState(()=>window.matchMedia('(max-width:1020px)').matches);
  useEffect(()=>{
    const query=window.matchMedia('(max-width:1020px)');
    const update=()=>setCompact(query.matches);
    query.addEventListener('change',update);
    return ()=>query.removeEventListener('change',update);
  },[]);
  const completed=useRef('');
  useEffect(()=>{
    let active=true,inFlight=false;
    const update=async()=>{
      if(inFlight)return;inFlight=true;
      try{
        const state=await api.loginStatus();if(!active)return;setLogin(state);
        const key=state.provider+':'+state.state+':'+state.code;
        if(state.state==='complete'&&completed.current!==key){completed.current=key;const values=await api.profiles();if(active)setProfiles(values);}
        if(state.state!=='complete')completed.current='';
      }catch{/* A dismissed account dialog does not interrupt an owned login. */
        if(active)setError('Could not read sign-in progress. Close and reopen Accounts to retry.');}
      finally{inFlight=false;}
    };
    void update();void api.readiness().then(value=>{if(active)setReadiness(value);}).catch(()=>{});
    const timer=setInterval(()=>void update(),1500);
    return()=>{active=false;clearInterval(timer);};
  },[]);
  const active=Boolean(login&&['waiting','verifying'].includes(login.state));
  const busy=working||active;
  const act=(title:string,action:()=>Promise<void>)=>void job(title,async()=>{
    setError('');setFeedback('');try{await action();}catch(value){setError((value instanceof Error?value.message:String(value)).replace(/^Error invoking remote method '[^']+': Error: /,''));}
  });
  const start=(id?:string)=>act('Starting ChatGPT sign-in…',async()=>{setSelected('codex');await api.beginLogin(id);setLogin(await api.loginStatus());});
  return <div className="accounts-hub">
    <div className="agent-tools">
      <input type="search" aria-label="Search accounts" value={search} placeholder="Search accounts" onChange={event=>setSearch(event.target.value)}/>
      <span>This computer</span>
    </div>
    <div className="provider-tabs" role="tablist" aria-label="Account provider" aria-orientation={compact?'horizontal':'vertical'}>
      {(['codex','antigravity'] as const).map(provider=><button key={provider} id={'account-tab-'+provider} role="tab" aria-selected={selected===provider} aria-controls={'account-panel-'+provider} tabIndex={selected===provider?0:-1} onClick={()=>setSelected(provider)} onKeyDown={event=>{
        if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'codex':event.key==='End'?'antigravity':provider==='codex'?'antigravity':'codex';setSelected(next);document.getElementById('account-tab-'+next)?.focus();}
      }}><ProviderLogo google={provider==='antigravity'}/><strong>{provider==='codex'?'Codex':'Antigravity'}</strong><span className="provider-count">{profiles.filter(item=>(item.provider||'codex')===provider).length}</span></button>)}
    </div>
    <div className="agent-details">
    {active&&login?.provider!==selected&&<button className="account-pending" onClick={()=>setSelected(login?.provider==='antigravity'?'antigravity':'codex')}>View pending {login?.provider==='antigravity'?'Google':'ChatGPT'} sign-in</button>}
    {error&&<div className="account-error" role="alert">{error}</div>}
    {feedback&&<p className="account-feedback" role="status">{feedback}</p>}
    {(['codex','antigravity'] as const).map(provider=>{
      const google=provider==='antigravity',accounts=profiles.filter(item=>(item.provider||'codex')===provider);
      const visible=accounts.filter(item=>(item.name||item.id).toLowerCase().includes(search.trim().toLowerCase()));
      const available=readiness&&(google?readiness.antigravity:readiness.codex);
      const current=login&&login.state!=='idle'&&login.provider===provider;
      return <section className="provider-section" id={'account-panel-'+provider} role="tabpanel" aria-labelledby={'account-tab-'+provider} hidden={selected!==provider} key={provider}>
        <header className="provider-heading"><ProviderLogo google={google}/><h2 id={'provider-'+provider}>{google?'Antigravity':'Codex'}</h2></header>
        <h3>Installation</h3>
        <div className="agent-installation"><span>{google?'Antigravity CLI':'Codex CLI'}</span><span>{available===undefined?'Status unknown':available?'Installed':'Missing'}</span></div>
        {available===false&&<p className="account-warning">Install the official {google?'Antigravity CLI (agy)':'Codex CLI'}, then reopen Agents.</p>}
        <div className="provider-connect">
          <h3>{google?'Google':'ChatGPT'} accounts</h3>
          {google?<><button className="primary" disabled={busy||available===false} onClick={()=>act('Connecting Google…',async()=>{setProfiles(await api.connectAntigravity());setFeedback('Google connected. Select Antigravity in the message box to use it.');})}>Connect Google</button><button disabled={busy||available===false} onClick={()=>act('Opening Google sign-in…',async()=>{await api.beginGoogleLogin();setLogin(await api.loginStatus());})}>Sign in with Google</button></>:<button className="primary" disabled={busy||available===false} onClick={()=>start()}>{accounts.length?'Add ChatGPT account':'Sign in with ChatGPT'}</button>}
        </div>
        <p className="provider-help">{google?'Connect Google uses your active Antigravity login. One Google account at a time.':'Each new sign-in stays separate from the Codex desktop app.'}</p>
        {current&&<div className="provider-login" role="region" aria-label={(google?'Google':'ChatGPT')+' sign-in progress'}>
          <strong role="status">{login.state==='waiting'?(google?'Finish Google sign-in':'Finish ChatGPT sign-in'):login.state==='verifying'?'Checking your account…':login.state==='complete'?'Account connected':login.state==='cancelled'?'Sign-in cancelled':login.state==='expired'?'Sign-in expired':'Sign-in did not complete'}</strong>
          {active?<>{google?<ol><li>Complete Google sign-in in the browser that opened.</li><li>Return here. Rivytt will check and connect your account.</li></ol>:<><ol><li>Open OpenAI sign-in.{login.accountName&&<> Choose the account for <b>{login.accountName}</b>.</>}</li><li>Enter this code on OpenAI’s page:</li></ol><output aria-label="ChatGPT device code">{login.code||'Getting code…'}</output><p>Keep this code private. Use it only for the sign-in you started here.</p><p>Rivytt connects automatically after you approve.</p></>}
            <div className="actions">{!google&&<button className="primary" disabled={!login.url||working} onClick={()=>act('Opening OpenAI sign-in…',async()=>{await api.loginBrowser();})}>Open OpenAI sign-in</button>}<button disabled={working} onClick={()=>act('Cancelling sign-in…',async()=>{await api.cancelLogin();setLogin(await api.loginStatus());})}>Cancel sign-in</button></div>
          </>:<p>{login.state==='complete'?'Choose this account in the message box to start working.':login.error||'Your saved accounts are unchanged. Start sign-in again when ready.'}</p>}
          {!google&&active&&<details className="signin-help"><summary>OpenAI says device sign-in is disabled?</summary><p>In ChatGPT, open Settings, then Security. Enable device code sign-in. Cancel this sign-in and start again for a new code.</p></details>}
        </div>}
        <div className="provider-accounts">{accounts.map(item=><div hidden={!visible.includes(item)} key={item.id}><Account item={item} busy={busy} act={act} setProfiles={setProfiles} start={start} setFeedback={setFeedback}/></div>)}</div>
        {!visible.length&&<p className="provider-empty">{accounts.length?'No matching accounts for this agent.':'No accounts connected.'}</p>}
        {!google&&<details className="account-advanced"><summary>Use an existing Codex login</summary><p>Imported logins may be shared with another app.</p><div className="actions"><button disabled={busy} onClick={()=>act('Finding existing logins…',async()=>setProfiles(await api.importProfiles()))}>Find existing logins</button><button disabled={busy} onClick={()=>act('Choosing login folder…',async()=>{const found=await api.addProfile();if(found)setProfiles(found);})}>Choose login folder</button></div></details>}
      </section>;
    })}
    <p className="accounts-footer">Connection checks verify identity only. No API key needed.</p>
    </div>
  </div>;
}

function Account({item,busy,act,setProfiles,start,setFeedback}:{item:Profile;busy:boolean;act:(title:string,action:()=>Promise<void>)=>void;setProfiles:(profiles:Profile[])=>void;start:(id?:string)=>void;setFeedback:(value:string)=>void}) {
  const [name,setName]=useState(item.name||item.id),[editing,setEditing]=useState(false);
  const google=item.provider==='antigravity',separate=item.session==='rivytt';
  return <article className="account-row" aria-label={item.name}>
    <div className="account-identity"><strong>{item.name}</strong><span className="account-session">{google?'Google login':separate?'Separate Rivytt sign-in':'Existing external sign-in'}</span></div>
    {!google&&!separate&&<p>May be shared with another app.</p>}
    <p className="account-checked">{item.verifiedAt?'Last checked '+new Date(item.verifiedAt).toLocaleString():'Connection has not been checked.'}</p>
    <div className="actions"><button disabled={busy} onClick={()=>act('Checking account…',async()=>{setProfiles(await api.verifyProfile(item.id));setFeedback(item.name+': connection verified.');})}>Check connection</button>{!google&&<button disabled={busy} onClick={()=>start(item.id)}>{separate?'Sign in again':'Make sign-in independent'}</button>}<button disabled={busy} aria-expanded={editing} onClick={()=>setEditing(!editing)}>Rename</button></div>
    {editing&&<form className="account-rename" onSubmit={event=>{event.preventDefault();act('Renaming account…',async()=>{setProfiles(await api.renameProfile(item.id,name));setEditing(false);});}}><label htmlFor={'name-'+item.id}>Account name</label><input id={'name-'+item.id} value={name} maxLength={60} onChange={event=>setName(event.target.value)}/><button type="submit" disabled={busy||!name.trim()}>Save name</button></form>}
    <details className="account-remove"><summary>Remove from Rivytt</summary><p>This removes the saved selection. It does not sign out of the service or delete your projects.</p><button className="danger" disabled={busy} onClick={()=>act('Removing saved account…',async()=>setProfiles(await api.forgetProfile(item.id)))}>Remove account</button></details>
  </article>;
}
