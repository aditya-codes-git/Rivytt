import React, { memo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function CodeBlock({children,...props}: React.HTMLAttributes<HTMLPreElement>) {
  const [status,setStatus]=useState('');
  async function copy() {
    const text=React.isValidElement<{children?:React.ReactNode}>(children)?String(children.props.children??''):'';
    try { await navigator.clipboard.writeText(text);setStatus('Copied'); }
    catch { setStatus('Copy failed. Select the code to copy.'); }
  }
  return <div className="code-block"><button type="button" onClick={()=>void copy()} aria-label="Copy code">Copy code</button><span role="status">{status}</span><pre {...props}>{children}</pre></div>;
}

// Raw source stays unchanged. No HTML interpretation, remote media or automatic URL navigation.
export const MessageView=memo(function MessageView({text,formatted=true,citations,messageId,onCitation}:{text:string;formatted?:boolean;citations?:string;messageId?:string;onCitation?:(messageId:string,sourceId:string)=>void}) {
  const [copied,setCopied]=useState('');
  const sources:{id:string;path:string;startLine:number;endLine:number}[]=citations?JSON.parse(citations):[];
  return <div className="message-content">
    {formatted?<div className="message-markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={url=>/^https?:\/\//i.test(url)||/^rivytt-source:S\d{1,2}$/.test(url)?url:''} components={{
      a:({href,children})=>href?.startsWith('rivytt-source:')?(sources.some(source=>source.id===href.slice(14))&&messageId?<button className="source-citation" type="button" onClick={()=>onCitation?.(messageId,href.slice(14))}>{children}</button>:<span title="This reference is not an approved source">{children}</span>):href?<a href={href} target="_blank" rel="noreferrer noopener">{children}</a>:<span>{children}</span>,
      img:({alt})=><span className="blocked-image">[Image omitted{alt?` · ${alt}`:''}]</span>,
      pre:({node,...props})=><CodeBlock {...props}/>,
    }}>{text}</Markdown></div>:<p className="message-text">{text}</p>}
    {sources.length>0&&<details className="message-sources"><summary>Shared sources · {sources.length}</summary>{sources.map(source=><button type="button" key={source.id} onClick={()=>messageId&&onCitation?.(messageId,source.id)}>{source.id} · {source.path} · L{source.startLine}–{source.endLine}</button>)}</details>}
    <button className="copy-message" type="button" onClick={()=>void navigator.clipboard.writeText(text).then(()=>setCopied('Copied'),()=>setCopied('Copy failed. Select the message to copy.'))}>Copy message</button><span className="copy-status" role="status">{copied}</span>
  </div>;
});
