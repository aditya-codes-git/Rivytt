const {randomUUID}=require('node:crypto');
module.exports=function changeQueue(store,row,input,active,origin){
  if(row.importedScheduler||input.version!==1)throw Error('Open a project task to manage its queue.');
  if(input.action==='fork'){
    const checkpoint=row.messages.at(-1);
    if(active||!checkpoint||checkpoint.id!==input.checkpoint||checkpoint.status!=='complete'||checkpoint.role!=='assistant')
      throw Error('Finish the response before forking its checkpoint.');
    const child=store.create(row.project);
    try{
      child.projectKind=row.projectKind;
      child.parent={task:row.id,checkpoint:checkpoint.id};
      child.title=('Fork · '+row.title).slice(0,110);
      child.contextRequired=true;
      // Copy only a local transcript excerpt. Never inherit sources, authority, provider sessions or executable actions.
      child.messages=row.messages.filter(m=>['user','assistant'].includes(m.role)&&(!m.status||m.status==='complete')).slice(-8)
        .map(m=>({id:randomUUID(),role:m.role,text:m.text.slice(0,4096),kind:'text',at:m.at}));
      store.message(child,'system','Forked checkpoint. Earlier messages are local only. Approve fresh context before sending.','notice');
      return child;
    }catch(error){store.rows=store.rows.filter(item=>item!==child);store.save();throw error;}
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
  else if(input.change==='up'&&index>0)[next[index-1],next[index]]=[next[index],next[index-1]];
  else if(input.change==='down'&&index+1<next.length)[next[index+1],next[index]]=[next[index],next[index+1]];
  else throw Error('Invalid queue change');
  row.queue=next;row.queueRevision=revision+1;
  try{store.save();}catch(error){row.queue=before;row.queueRevision=revision;throw error;}
  return row;
};
