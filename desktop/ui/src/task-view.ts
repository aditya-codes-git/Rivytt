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

export const boardColumns=[{id:'idle',title:'Ready to start'},{id:'working',title:'Working'},{id:'attention',title:'Needs attention'},{id:'ready',title:'Reply ready'}];
export function boardState(item:Recent){return item.status==='working'?'working':item.status==='attention'||item.status==='stopped'?'attention':item.status==='ready'?'ready':'idle';}
