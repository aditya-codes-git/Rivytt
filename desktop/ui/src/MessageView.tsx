import React, { memo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function CodeBlock({children,...props}: React.HTMLAttributes<HTMLPreElement>) {
  const [status,setStatus]=useState('');
  const language=React.isValidElement<{className?:string}>(children)?
    children.props.className?.match(/\blanguage-([\w+#.-]{1,24})\b/)?.[1]:undefined;
  async function copy() {
    const text=React.isValidElement<{children?:React.ReactNode}>(children)?String(children.props.children??''):'';
    try { await window.rivyttDesktop.copyText(text);setStatus('Copied'); }
    catch { setStatus('Copy failed. Select the code to copy.'); }
  }
  return <div className="code-block">
    <div className="code-toolbar"><span>{language||'Code'}</span>
      <button type="button" onClick={()=>void copy()} aria-label="Copy code">{status==='Copied'?'Copied':'Copy'}</button>
    </div>
    <span className="sr-only" role="status">{status}</span><pre {...props}>{children}</pre>
  </div>;
}

// Raw source stays unchanged. No HTML interpretation, remote media or automatic URL navigation.
export const MessageView=memo(function MessageView({text,formatted=true,citations,messageId,onCitation,collapsed}:{text:string;collapsed?:boolean;formatted?:boolean;citations?:string;messageId?:string;onCitation?:(messageId:string,sourceId:string)=>void}) {
  const [expanded,setExpanded]=useState(false);
  const long=collapsed&&(text.length>420||text.split('\n').length>6);
  const [copied,setCopied]=useState('');
  const sources:{id:string;path:string;startLine:number;endLine:number}[]=citations?JSON.parse(citations):[];
  return <div className="message-content">
    {formatted?<div className="message-markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={url=>/^https?:\/\//i.test(url)||/^rivytt-source:S\d{1,2}$/.test(url)?url:''} components={{
      a:({href,children})=>href?.startsWith('rivytt-source:')?(sources.some(source=>source.id===href.slice(14))&&messageId?<button className="source-citation" type="button" onClick={()=>onCitation?.(messageId,href.slice(14))}>{children}</button>:<span title="This reference is not an approved source">{children}</span>):href?<a href={href} target="_blank" rel="noreferrer noopener">{children}</a>:<span>{children}</span>,
      img:({alt})=><span className="blocked-image">[Image omitted{alt?` · ${alt}`:''}]</span>,
      pre:({node,...props})=><CodeBlock {...props}/>,
    }}>{text}</Markdown></div>:<p className="message-text">{long&&!expanded?text.split('\n').slice(0,5).join('\n').slice(0,360).trimEnd()+'…':text}</p>}
    {long&&<button type="button" className="expand-prompt" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show less':'Show full prompt'}</button>}
    {sources.length>0&&<details className="message-sources"><summary>Shared sources · {sources.length}</summary>{sources.map(source=><button type="button" key={source.id} onClick={()=>messageId&&onCitation?.(messageId,source.id)}>{source.id} · {source.path} · L{source.startLine}–{source.endLine}</button>)}</details>}
    <button className="copy-message" type="button" onClick={async()=>{
      try{await window.rivyttDesktop.copyText(text);setCopied('Copied');}
      catch{setCopied('Copy failed. Select the message to copy.');}
    }} aria-label="Copy message" title="Copy message"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/></svg></button><span className="copy-status" role="status">{copied}</span>
  </div>;
});
