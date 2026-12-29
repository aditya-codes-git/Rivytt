import type {Conversation,Run,Recent} from './types';

export function plannedFiles(conversation:Conversation|null){
 const files=new Map<string,{path:string;kind:string}>();
 for(const task of conversation?.plan?.plan?.tasks||[])for(const edit of task.edits||[])files.set(edit.path,{path:edit.path,kind:edit.before===null?'New':edit.after===null?'Deleted':'Edited'});
 return [...files.values()];
}

export function latestChecks(run:Run|null){
 const latest=new Map<string,Run['attempts'][number]>();
 for(const attempt of run?.attempts||[])latest.set(attempt.task,attempt);
 return [...latest.values()].flatMap(attempt=>(attempt.checks||[]).map(check=>({...check,task:attempt.task})));
}

export const boardColumns=[{id:'attention',title:'Needs you'},{id:'working',title:'Working'},{id:'idle',title:'Ready to start'},{id:'ready',title:'Results'}];
const priority=['Recovery','Question','GitHub','Checks','Resume split','Review plan'];
export function rankAttention(item:Recent){
  const i=priority.indexOf(item.blocker||'');
  return boardState(item)==='attention'?(i<0?priority.length:i):priority.length+1;
}
export function boardState(item:Recent){return item.status==='working'?'working':item.blocker?'attention':item.status==='attention'||item.status==='stopped'?'attention':item.status==='ready'||item.status==='published'?'ready':'idle';}

export function taskAttention(item:Recent,current:Conversation|null,run:Run|null):Recent{
  if(item.id!==current?.id)return item;
  if(current.delivery?.state==='running')return {...item,blocker:undefined,status:'working'};
  if(current.delivery?.state==='attention')return {...item,blocker:'Checks',status:'attention'};
  if(current.delivery?.state==='stopped')return {...item,blocker:undefined,status:'stopped'};
  const git=run?.git;
  let status=item.status;
  if(git?.published)status='published';
  else if(run?.cancelledAt||git?.cancelled||current.turn?.status==='interrupted')status='stopped';
  else if(git?.staleBase||git?.verdict==='failed'||git?.steps.some(step=>step.conflict)||
    run?.pausedAt||run&&['failed','blocked','unresolved'].includes(run.state)||current.turn?.status==='error')status='attention';
  else if(current.busy||run?.coordinator)status='working';
  else if(git?.approval||run?.state==='passed'&&git)status='attention';
  else if(current.turn?.status==='complete'&&!current.hasRun)status='ready';
  else if(current.hasRun)status=undefined;
  return {...item,status};
}
export function taskLabel(item:Recent){
  if(item.blocker&&item.status!=='working')return item.blocker;
  switch(item.status){
    case 'published':return 'Verified result published';
    case 'stopped':return 'Stopped';
    case 'attention':return 'Needs you';
    case 'working':return 'Working';
    case 'ready':return 'Reply ready';
    default:return 'Ready to start';
  }
}
