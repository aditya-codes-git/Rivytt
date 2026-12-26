const {randomUUID}=require('node:crypto');
// Hold one immutable review in main. Never split a UTF-16 surrogate pair.
module.exports=function reviewPages(){
  let current;
  function page(id,token,index){
    if(!current||current.id!==id||current.token!==token||!Number.isSafeInteger(index)||index<0||index>=current.pages.length)
      throw Error('Review changed. Reopen the task.');
    return current.pages[index];
  }
  function open(id,packet){
    const {diff,...metadata}=packet;
    if(typeof diff!=='string'||diff.length>4*1024*1024)throw Error('Diff exceeds desktop review limit. Review through the CLI.');
    const pages=[];
    for(let start=0;start<diff.length;){
      let end=Math.min(diff.length,start+16384);
      if(end<diff.length&&/[\uD800-\uDBFF]/.test(diff[end-1]))end--;
      let cursor=start;
      for(let i=0;i<250;i++){
        const newline=diff.indexOf('\n',cursor);
        if(newline<0||newline>=end)break;
        cursor=newline+1;
      }
      if(cursor>start&&cursor<end&&(end<diff.length||diff.indexOf('\n',cursor)>=0))end=cursor;
      pages.push(diff.slice(start,end));start=end;
    }
    if(!pages.length)pages.push('');
    const token=randomUUID();
    current={id,token,pages};
    return {...metadata,token,pages:pages.length,diff:pages[0]};
  }
  return {open,page};
};
