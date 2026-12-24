import React, {useRef} from 'react';

export function PaneResizer({side,value,onChange,onResizing,minWidth}:{side:'navigation'|'details';value:number;onChange:(width:number)=>void;onResizing:(active:boolean)=>void;minWidth?:number}) {
  const drag=useRef<{x:number;value:number}|null>(null),minimum=minWidth??(side==='navigation'?200:320),maximum=side==='navigation'?340:520;
  const change=(next:number)=>onChange(Math.max(minimum,Math.min(maximum,next)));
  const finish=()=>{drag.current=null;onResizing(false);};
  return <div className={'pane-resizer '+side} role="separator" tabIndex={0} aria-label={side==='navigation'?'Resize navigation':'Resize details'} aria-orientation="vertical" aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={value} aria-controls={side==='navigation'?'project-sidebar':'workspace-inspector'}
    onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();drag.current={x:event.clientX,value};event.currentTarget.setPointerCapture(event.pointerId);onResizing(true);}}
    onPointerMove={event=>{if(drag.current)change(drag.current.value+(event.clientX-drag.current.x)*(side==='navigation'?1:-1));}}
    onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={()=>{if(drag.current)change(drag.current.value);finish();}}
    onDoubleClick={()=>change(side==='navigation'?232:360)}
    onKeyDown={event=>{if(event.key==='Escape'&&drag.current){change(drag.current.value);finish();}if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();change(event.key==='Home'?minimum:event.key==='End'?maximum:value+(event.key==='ArrowRight'?10:-10)*(side==='navigation'?1:-1));}}}/>
  ;
}
