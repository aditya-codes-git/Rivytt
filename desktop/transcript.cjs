const {createHash}=require('node:crypto');
// Only settled public messages can be reused. A new epoch, gap or edit forces a full replacement.
module.exports=function sync(view,cursor){
  const messages=view.messages;
  const unsettled=messages.findIndex(message=>['pending','queued','running'].includes(message.status));
  const count=unsettled<0?messages.length:unsettled;
  const digest=n=>createHash('sha256').update(JSON.stringify([view.sourceEpoch,view.id,messages.slice(0,n)])).digest('hex');
  const settledDigest=digest(count);
  const n=cursor?.afterSequence;
  const offset=Number.isSafeInteger(n)&&n>0&&n<=count&&cursor.settledDigest===(n===count?settledDigest:digest(n))?n:0;
  return {offset,cursor:{afterSequence:count,settledDigest},conversation:{...view,messages:messages.slice(offset)}};
};
