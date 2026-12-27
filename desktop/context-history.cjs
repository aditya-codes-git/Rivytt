// Deterministic reconstruction packets. Provider-owned threads can retain previously shared turns.
module.exports=function historyPacket(row,recipient,key,currentMessageId){
  const eligible=row.messages.filter(message=>['user','assistant'].includes(message.role)&&(!message.status||message.status==='complete')&&(!message.recipientId||message.recipientId===recipient.id)&&message.recipientGeneration===recipient.generation&&message.contextKey===key);
  const current=eligible.find(message=>message.id===currentMessageId);
  const messages=[];let bytes=0,truncated=0;
  for(const message of eligible.filter(message=>message.id!==currentMessageId).slice(current?-7:-8).reverse()){
    let text='';for(const character of message.text){if(Buffer.byteLength(text+character)>1800){truncated++;break;}text+=character;}
    const item={role:message.role,text,messageId:message.id},size=Buffer.byteLength(JSON.stringify(item));if(bytes+size>12288)break;
    messages.unshift(item);bytes+=size;
  }
  if(current)messages.push({role:current.role,text:current.text,messageId:current.id});
  return {messages,budget:{included:messages.length,omitted:row.messages.length-messages.length,truncated,bytes,requestBytes:current?Buffer.byteLength(current.text):0,maxBytes:12288,reservedBytes:16384,method:'Reconstruction uses approved-scope history. The current request is sent in full. Connected provider threads manage prior turns separately.'}};
};
