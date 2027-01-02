import type {Conversation} from './types';
type Cursor={afterSequence:number;settledDigest:string};
type Snapshot={offset:number;cursor:Cursor;conversation:Conversation};
type Read=(id:string,cursor?:Cursor)=>Promise<Snapshot>;

// Leading edge plus one trailing refresh. Continuous provider deltas never reset a pending timer.
export function watchTranscript(selected:()=>string|null,read:Read,apply:(current:Conversation)=>void){
  let timer:ReturnType<typeof setTimeout>|undefined,scheduled=false,fetching=false,dirty=false,stopped=false;
  let previous:Snapshot|undefined;
  async function update(){
    timer=undefined;
    const id=selected();
    if(!id||stopped)return;
    fetching=true;dirty=false;
    try{
      const base=previous?.conversation.id===id?previous:undefined;
      const next=await read(id,base?.cursor);
      if(stopped||selected()!==id||next.conversation.id!==id)return;
      if(next.offset){
        if(!base||next.offset!==base.cursor.afterSequence||base.conversation.sourceEpoch!==next.conversation.sourceEpoch){
          previous=undefined;return;
        }
        next.conversation.messages=base.conversation.messages.slice(0,next.offset).concat(next.conversation.messages);
      }
      previous=next;
      apply(next.conversation);
    }catch{previous=undefined;} // Periodic recovery fetches the full state after IPC failure.
    finally{
      fetching=false;
      if(dirty&&!stopped)timer=setTimeout(update,8);
    }
  }
  function changed(id:string){
    if(stopped||id!==selected())return;
    if(fetching){dirty=true;return;}
    if(!timer&&!scheduled){
      scheduled=true;
      queueMicrotask(()=>{
        scheduled=false;
        if(!stopped)void update();
      });
    }
  }
  return {changed,stop(){stopped=true;clearTimeout(timer);previous=undefined;}};
}
