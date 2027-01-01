import React,{useId,useRef,useState,useLayoutEffect} from 'react';
import {createPortal} from 'react-dom';

type Props={label:string;trigger:React.ReactNode;align?:'below'|'end'|'above';children:React.ReactNode;disabled?:boolean;className?:string;overlay?:boolean};

export function Flyout({label,trigger,align='above',children,disabled,className='',overlay=false}:Props){
  const id=useId(),[open,setOpen]=useState(false);
  const anchor=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!open||!panel.current||!anchor.current)return;
    const p=panel.current,a=anchor.current;
    const position=()=>{
      const r=a.getBoundingClientRect();
      const up=r.top-46,down=innerHeight-r.bottom-12;
      const above=align==='above'?up>Math.min(down,150):down<Math.min(up,p.scrollHeight);
      p.style.maxHeight=Math.max(50,above?up:down)+'px';
      p.style.top=(above?r.top-p.offsetHeight-5:r.bottom+5)+'px';
      p.style.left=Math.max(6,Math.min(innerWidth-p.offsetWidth-6,align==='end'?r.right-p.offsetWidth:r.left))+'px';
    };
    position();
    p.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true});
    const outside=(e:Event)=>{if(!p.contains(e.target as Node)&&!a.contains(e.target as Node))setOpen(false);};
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside);
    window.addEventListener('resize',position);
    return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('focusin',outside);window.removeEventListener('resize',position);};
  },[open,align]);
  const layer=overlay?anchor.current?.closest('.app'):null;
  const options=open&&<div ref={panel} className={'flyout-options'+(overlay?' flyout-overlay':'')} role="group" aria-label={label} id={id}
    onClick={e=>{if((e.target as Element).closest('button')){setOpen(false);anchor.current?.focus();}}}>{children}</div>;
  return <div className={'flyout '+className} onKeyDown={e=>{
    if(!open)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);anchor.current?.focus();}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      const choices=Array.from(panel.current!.querySelectorAll<HTMLButtonElement>('button:enabled'));
      if(!choices.length)return;
      e.preventDefault();
      const i=choices.indexOf(document.activeElement as HTMLButtonElement);
      choices[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus();
    }
  }}>
    <button ref={anchor} type="button" className="menu-trigger" aria-label={label} title={label} disabled={disabled}
      aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(!open)}>{trigger}</button>
    {layer?createPortal(options,layer):options}
  </div>;
}
