import React, {useRef} from 'react';

export function PaneResizer({side,value,onChange,onResizing,minWidth}:{side:'navigation'|'details'|'browser';value:number;onChange:(width:number)=>void;onResizing:(active:boolean)=>void;minWidth?:number}) {
  const browser=side==='browser';
  const drag=useRef<{x:number;value:number;scale:number}|null>(null),minimum=minWidth??(browser?30:side==='navigation'?200:320),maximum=browser?67:side==='navigation'?340:520;
  const change=(next:number)=>onChange(Math.max(minimum,Math.min(maximum,next)));
  const finish=()=>{drag.current=null;onResizing(false);};
  return <div className={'pane-resizer '+side} role="separator" tabIndex={0} aria-label={browser?'Resize browser':side==='navigation'?'Resize navigation':'Resize details'} aria-orientation="vertical" aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={Math.round(value)} aria-controls={browser?'project-browser':side==='navigation'?'project-sidebar':'workspace-inspector'}
    onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();drag.current={x:event.clientX,value,scale:browser?100/Math.max(1,event.currentTarget.parentElement?.clientWidth||0):1};event.currentTarget.setPointerCapture(event.pointerId);onResizing(true);}}
    onPointerMove={event=>{if(drag.current)change(drag.current.value+(event.clientX-drag.current.x)*drag.current.scale*(side==='navigation'?1:-1));}}
    onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={()=>{if(drag.current)change(drag.current.value);finish();}}
    onDoubleClick={()=>change(browser?50:side==='navigation'?232:360)}
    onKeyDown={event=>{if(event.key==='Escape'&&drag.current){change(drag.current.value);finish();}if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();change(event.key==='Home'?minimum:event.key==='End'?maximum:value+(event.key==='ArrowRight'?1:-1)*(browser?3:10)*(side==='navigation'?1:-1));}}}/>
  ;
}
