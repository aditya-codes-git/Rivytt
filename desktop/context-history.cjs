// Deterministic reconstruction packets. Provider-owned threads can retain previously shared turns.
module.exports=function historyPacket(row,recipient,key,currentMessageId){
  const eligible=row.messages.filter(message=>['user','assistant'].includes(message.role)&&(!message.status||message.status==='complete')&&message.recipientId===recipient.id&&message.recipientGeneration===recipient.generation&&message.contextKey===key);
  const current=eligible.find(message=>message.id===currentMessageId);
  const messages=[];let bytes=0,truncated=0;
  // Reserve room for the latest exchange and earlier decisions within the same authorization.
  const prior=eligible.filter(message=>message.id!==currentMessageId).reverse();
  const pins=[
    prior.find(m=>m.role==='user'&&m.steered),
    prior.find(m=>m.role==='user'&&/\b(must|never|only|preserve|keep|without|do not|don't)\b/i.test(m.text)),
    prior.find(m=>m.role==='assistant'&&/\b(failed|pending|blocked|remaining)\b/i.test(m.text)),
    prior.findLast(m=>m.role==='user')
  ];
  const selected=new Map();
  for(const message of new Set([...prior.slice(0,2),...pins,...prior])){
    if(!message)continue;
    let text=message.text;
    if(Buffer.byteLength(text)>1800){
      const data=Buffer.from(text);
      const head=data.subarray(0,1170).toString().replace(/\uFFFD$/,'');
      const tail=data.subarray(-600).toString().replace(/^\uFFFD+/,'');
      text=head+'\n[omitted]\n'+tail;
    }
    const item={role:message.role,text,messageId:message.id},size=Buffer.byteLength(JSON.stringify(item));
    if(bytes+size>12288)continue;
    if(text!==message.text)truncated++;
    selected.set(message,item);bytes+=size;
    if(selected.size===(current?7:8))break;
  }
  for(const message of prior.reverse())if(selected.has(message))messages.push(selected.get(message));
  if(current)messages.push({role:current.role,text:current.text,messageId:current.id});
  return {messages,budget:{included:messages.length,omitted:row.messages.length-messages.length,truncated,bytes,requestBytes:current?Buffer.byteLength(current.text):0,maxBytes:12288,reservedBytes:16384,method:'Reconstruction uses approved-scope history. The current request is sent in full. Connected provider threads manage prior turns separately.'}};
};
