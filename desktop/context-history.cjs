// Deterministic packing. Older content stays local unless the user explicitly carries it in an approved note.
module.exports=function historyPacket(row,recipient,key){
  const eligible=row.messages.filter(message=>['user','assistant'].includes(message.role)&&(!message.status||message.status==='complete')&&message.recipientGeneration===recipient.generation&&message.contextKey===key);
  const messages=[];let bytes=0,truncated=0;
  for(const message of eligible.slice(-8).reverse()){
    let text='';for(const character of message.text){if(Buffer.byteLength(text+character)>1800){truncated++;break;}text+=character;}
    const item={role:message.role,text,messageId:message.id},size=Buffer.byteLength(JSON.stringify(item));if(bytes+size>12288)break;
    messages.unshift(item);bytes+=size;
  }
  return {messages,budget:{included:messages.length,omitted:row.messages.length-messages.length,truncated,bytes,maxBytes:12288,reservedBytes:16384,method:'Recent approved-scope history. Older messages remain local.'}};
};
