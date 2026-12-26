// One active desktop operation. Rotate projects and preserve FIFO within each project.
// Never enqueue a second mutation or provider request behind an active one.
module.exports=function admission(){
  const queues=new Map();
  let owner,waiting=0,reserved=false;
  function admit(entry){
    owner=entry;
    entry.signal?.removeEventListener('abort',entry.abort);
    entry.resolve(()=>{
      if(owner!==entry)return;
      owner=undefined;
      if(!entry.passive)reserved=false;
      if(!waiting)return;
      const first=queues.keys().next().value;
      const key=first===entry.key&&queues.size>1?[...queues.keys()][1]:first;
      const queue=queues.get(key),next=queue.shift();
      queues.delete(key);
      if(queue.length)queues.set(key,queue);
      waiting--;
      admit(next);
    });
  }
  return (key,passive,signal)=>new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(Error('Request interrupted before provider dispatch'));
    if(!passive&&reserved)return reject(Error('Another desktop operation is still running'));
    if(waiting>=32)return reject(Error('Too many pending connection checks'));
    if(!passive)reserved=true;
    const entry={key,passive,signal,resolve};
    if(!owner)return admit(entry);
    const queue=queues.get(key)||[];
    queue.push(entry);queues.set(key,queue);waiting++;
    entry.abort=()=>{
      const i=queue.indexOf(entry);
      if(i<0)return;
      queue.splice(i,1);waiting--;if(!queue.length)queues.delete(key);
      if(!passive)reserved=false;
      reject(Error('Request interrupted before provider dispatch'));
    };
    signal?.addEventListener('abort',entry.abort,{once:true});
  });
};
