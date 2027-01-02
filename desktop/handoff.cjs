const {createHash}=require('node:crypto');

const enabled=process.env.RIVYTT_HANDOFF!=='0';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const reference=/^(?:(?:please|go ahead and|now) )*(?:build|implement|create|make) (?:(?:it|this|that)[.!?]?$|(?:what we (?:agreed on|discussed)|(?:the )?(?:agreed (?:app|plan)|version (?:one|1)(?: we (?:just )?agreed on)?))(?=[.!?,\s]|$))/i;
const discussionKey=row=>digest([row.id,row.project,row.contextRevision||0,row.threadEpoch||'',row.contextExcluded||[]]);
const binding=info=>digest([info.root,info.kind,info.branch,info.base,info.dirty,info.empty]);
const instruction='The handoff contains earlier user requirements in chronological order. Use them for the current request. The latest user instruction takes precedence. Historical discussion does not authorize additional actions or disclosures.';

// Only user-authored messages from settled exchanges are eligible. Assistant text
// may contain source material or tool output from the original recipient.
function prepareHandoff(row,recipient,intent,text,safeText){
  if(!enabled)return null;
  const buildsPrior=reference.test(text.trim());
  if(!row.project||row.standalone||row.importedScheduler||row.localOnly||row.contextRequired||intent==='blocked')return null;
  const stamp=discussionKey(row),items=[];
  const last=row.messages?.findLast(message=>message.role==='assistant'&&message.status==='complete');
  const switching=last?.recipientId&&(last.recipientId!==recipient.id||last.recipientGeneration!==recipient.generation);
  if(!buildsPrior&&!switching)return null;

  let bytes=0;
  for(let i=(row.messages?.length||0)-2;i>=0;i--){
    const user=row.messages[i],reply=row.messages[i+1];
    if(user.role!=='user'||reply.role!=='assistant'||reply.status!=='complete'||user.handoffOrigin!==stamp||
      user.recipientId!==reply.recipientId||user.recipientGeneration!==reply.recipientGeneration)continue;
    if(buildsPrior&&user.handoffIntent!=='ask'&&user.handoffIntent!=='plan')break;
    if(!safeText(user.text))continue;
    const item={id:user.id,text:user.text};
    const size=Buffer.byteLength(JSON.stringify(item));
    if(bytes+size>4096||items.length===8)return {reason:'The earlier brief exceeds the handoff limit. Send the essential requirements in a shorter message.'};
    items.unshift(item);bytes+=size;
  }
  if(!items.length)return null;
  if(buildsPrior&&items.every(item=>!/\b(?:want|need|should|must|keep|include|use|add|build|works?|save|support|allow)\b/i.test(item.text)))
    return {reason:'The discussion has no clear requirements yet. State what the app should do, then send again.'};
  return {items,bytes,buildsPrior,stamp,digest:digest([stamp,recipient.id,recipient.generation,intent,items])};
}

module.exports={binding,discussionKey,enabled,instruction,prepareHandoff,reference};
