import {useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {Edit} from './types';
import './change-diff.css';

type Line = {number:number; text:string};
type Row = {before?:Line; after?:Line; unchanged?:boolean};
const pageSize=100;
const lines=(text:string|null)=>text?.match(/[^\n]*\n|[^\n]+$/g)??[];

function compare(before:string[],after:string[]){
  const rows:Row[]=[];
  let left=0,right=0,endBefore=before.length,endAfter=after.length;
  const same=()=>rows.push({before:{number:left+1,text:before[left++]},
    after:{number:right+1,text:after[right++]},unchanged:true});
  while(left<endBefore&&right<endAfter&&before[left]===after[right])same();
  while(endBefore>left&&endAfter>right&&before[endBefore-1]===after[endAfter-1]){endBefore--;endAfter--;}
  const n=endBefore-left,m=endAfter-right;
  // Limit work in the renderer. Oversized changed regions still produce an exact patch.
  if(n*m<=250000&&n&&m){
    const width=m+1, table=new Uint32Array((n+1)*width);
    const startBefore=left,startAfter=right;
    for(let a=n-1;a>=0;a--)for(let b=m-1;b>=0;b--){
      const at=a*width+b;
      table[at]=before[startBefore+a]===after[startAfter+b] ?
        table[at+width+1]+1 : Math.max(table[at+1],table[at+width]);
    }
    let removed:Line[]=[],added:Line[]=[];
    const flush=()=>{
      for(let i=0;i<Math.max(removed.length,added.length);i++)rows.push({before:removed[i],after:added[i]});
      removed=[];added=[];
    };
    while(left<endBefore||right<endAfter){
      if(left<endBefore&&right<endAfter&&before[left]===after[right]){flush();same();}
      else if(right===endAfter||left<endBefore&&table[(left-startBefore+1)*width+right-startAfter]>=table[(left-startBefore)*width+right-startAfter+1])
        removed.push({number:left+1,text:before[left++]});
      else added.push({number:right+1,text:after[right++]});
    }
    flush();
  }else{
    while(left<endBefore||right<endAfter)rows.push({
      before:left<endBefore?{number:left+1,text:before[left++]}:undefined,
      after:right<endAfter?{number:right+1,text:after[right++]}:undefined});
  }
  while(left<before.length)same();
  return rows;
}

function patch(edit:Edit,rows:Row[],beforeCount:number,afterCount:number){
  const quote=(path:string)=>/[\s"\\]/.test(path)?JSON.stringify(path):path;
  const oldPath=quote('a/'+edit.path),newPath=quote('b/'+edit.path);
  const header=`diff --git ${oldPath} ${newPath}\n`+
    (edit.before===null?'new file mode 100644\n':edit.after===null?'deleted file mode 100644\n':'');
  if(!rows.length)return header;
  const line=(prefix:string,value:Line)=>prefix+value.text+(value.text.endsWith('\n')?'':'\n\\ No newline at end of file\n');
  const body:string[]=[];
  let additions:string[]=[];
  for(const row of rows){
    if(row.unchanged){for(const added of additions)body.push(added);body.push(line(' ',row.before!));additions=[];}
    else{
      if(row.before)body.push(line('-',row.before));
      if(row.after)additions.push(line('+',row.after));
    }
  }
  return header+`--- ${edit.before===null?'/dev/null':oldPath}\n+++ ${edit.after===null?'/dev/null':newPath}\n`+
    `@@ -${beforeCount?1:0},${beforeCount} +${afterCount?1:0},${afterCount} @@\n`+body.join('')+additions.join('');
}

function Cell({value,kind}:{value?:Line;kind:string}){
  return <span className="diff-cell" data-kind={value?kind:'empty'}>
    <span className="diff-line-number">{value?.number}</span>
    <span className="diff-line-mark" aria-label={kind==='added'?'Added':kind==='removed'?'Removed':undefined}>
      {value&&(kind==='added'?'+':kind==='removed'?'−':' ')}
    </span>
    <code>{value?.text.replace(/\r?\n$/,'')}</code>
  </span>;
}

export function ChangeDiff({edit}:{edit:Edit}){
  const {rows,before,after}=useMemo(()=>{
    const before=lines(edit.before),after=lines(edit.after);
    return {before,after,rows:compare(before,after)};
  },[edit.before,edit.after]);
  const [layout,setLayout]=useState<'unified'|'split'>('unified'),[index,setIndex]=useState(0),[status,setStatus]=useState('');
  const region=useRef<HTMLDivElement>(null),anchor=useRef<string|null>(null);
  function changeLayout(next:typeof layout){
    if(layout===next)return;
    const node=region.current;
    if(node){
      const top=node.getBoundingClientRect().top;
      anchor.current=[...node.querySelectorAll<HTMLElement>('.diff-row')]
        .find(row=>row.getBoundingClientRect().bottom>top)?.dataset.row??null;
    }
    setLayout(next);
  }
  useLayoutEffect(()=>{
    const node=region.current;
    if(!node||anchor.current===null)return;
    const row=node.querySelector(`[data-row="${anchor.current}"]`);
    anchor.current=null;
    if(row)node.scrollTop+=row.getBoundingClientRect().top-node.getBoundingClientRect().top;
  },[layout]);
  const pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.min(index,pages-1);
  const slice=rows.slice(page*pageSize,(page+1)*pageSize);
  const changes=rows.reduce((count,row)=>row.unchanged?count:{
    added:count.added+Number(Boolean(row.after)),removed:count.removed+Number(Boolean(row.before))
  },{added:0,removed:0});
  async function copy(){
    try{await navigator.clipboard.writeText(patch(edit,rows,before.length,after.length));setStatus('Patch copied');}
    catch{setStatus('Could not copy the patch.');}
  }
  return <div className="change-diff">
    <div className="diff-toolbar">
      <div role="group" aria-label="Diff layout">
        <button type="button" aria-pressed={layout==='unified'} onClick={()=>changeLayout('unified')}>Unified</button>
        <button type="button" aria-pressed={layout==='split'} onClick={()=>changeLayout('split')}>Split</button>
      </div>
      <span className="diff-count" aria-label={`${changes.added} added, ${changes.removed} removed`}>+{changes.added} −{changes.removed}</span>
      <button type="button" disabled={!changes.added&&!changes.removed&&edit.before===edit.after} onClick={()=>void copy()}>Copy patch</button>
      <span className="sr-only" role="status">{status}</span>
    </div>
    <div className="diff-code" ref={region} data-layout={layout} role="region" aria-label={'Line changes for '+edit.path} tabIndex={0}>
      {layout==='split'&&<div className="diff-columns"><span>Before</span><span>After</span></div>}
      {slice.map((row,i)=><div className="diff-row" key={page*pageSize+i} data-row={page*pageSize+i}>
        {(layout==='split'||row.before)&&<Cell value={row.before} kind={row.unchanged?'context':'removed'}/>}
        {(layout==='split'||!row.unchanged&&row.after)&&<Cell value={row.after} kind={row.unchanged?'context':'added'}/>}
      </div>)}
      {!slice.length&&<p>{edit.before===null?'Empty file added':edit.after===null?'Empty file removed':'No line changes'}</p>}
    </div>
    {pages>1&&<div className="diff-toolbar diff-pagination">
      <button type="button" disabled={page===0} onClick={()=>setIndex(page-1)}>Previous lines</button>
      <span role="status">{page+1} of {pages}</span>
      <button type="button" disabled={page===pages-1} onClick={()=>setIndex(page+1)}>Next lines</button>
    </div>}
  </div>;
}
