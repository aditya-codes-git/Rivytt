const {randomUUID}=require('node:crypto');
module.exports=function changeQueue(store,row,input,active,origin){
  if(row.importedScheduler||input.version!==1)throw Error('Open a project task to manage its queue.');
  if(input.action==='fork'){
    const checkpoint=row.messages.at(-1);
    if(active||!checkpoint||checkpoint.id!==input.checkpoint||checkpoint.status!=='complete'||checkpoint.role!=='assistant')
      throw Error('Finish the response before forking its checkpoint.');
    return module.exports.branch(store,row,checkpoint);

  }
  const before=row.queue||[],revision=row.queueRevision||0;
  if(input.revision!==revision)throw Error('Queue changed. Reopen to refresh.');
  const next=[...before],index=next.findIndex(item=>item.id===input.item);
  if(input.change!=='add'&&index<0)throw Error('Queue item no longer available');
  if(input.change==='add'||input.change==='edit'){
    if(typeof input.text!=='string'||!input.text.trim()||input.text.length>4096)throw Error('Enter a message up to 4096 characters.');
    if(input.change==='add'){
      if(next.length>=12)throw Error('Queue holds up to 12 follow-ups.');
      next.push({id:randomUUID(),text:input.text.trim(),...(origin?{origin}:{})});
    }else next[index]={...next[index],text:input.text.trim()};
  }else if(input.change==='cancel')next.splice(index,1);
  else if(input.change==='up'&&index>0&&!next[index-1].target)[next[index-1],next[index]]=[next[index],next[index-1]];
  else if(input.change==='down'&&index+1<next.length&&!next[index+1].target)[next[index+1],next[index]]=[next[index],next[index+1]];
  else throw Error('Invalid queue change');
  row.queue=next;row.queueRevision=revision+1;
  try{store.save();}catch(error){row.queue=before;row.queueRevision=revision;throw error;}
  return row;
};

module.exports.branch=function branch(store,row,checkpoint,root=row){
  return store.create(row.project,child=>{
    child.projectKind=row.projectKind;
    child.parent={task:root.id,...(checkpoint&&{checkpoint:checkpoint.id,source:row.id})};
    child.title=(checkpoint?'Fork · ':'Discussion · ')+row.title.slice(0,96);
    child.contextRequired=true;
    if(!checkpoint)return;
    // Earlier messages are local excerpts. Never inherit sources, authority or provider sessions.
    const end=row.messages.indexOf(checkpoint);
    if(end<0)throw Error('Checkpoint no longer available.');
    child.messages=row.messages.slice(0,end+1).filter(m=>['user','assistant'].includes(m.role)&&(!m.status||m.status==='complete')).slice(-8)
      .map(m=>({id:randomUUID(),role:m.role,text:m.text.slice(0,4096),kind:'text',at:m.at}));
    child.messages.push({id:randomUUID(),role:'system',text:'Forked checkpoint. Earlier messages stay local unless separately approved.',kind:'notice',at:Date.now()});
  });
};
