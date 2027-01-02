const {createHash}=require('node:crypto');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const maxTasks=12;
const maxActive=2;
const taskId=part=>'task-'+hash([part.path,part.check]).slice(0,24);
const validTask=id=>typeof id==='string'&&/^task-[a-f0-9]{24}$/.test(id);
const validHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const attemptId=({taskId,kind,round=0,input})=>hash([taskId,kind,round,input]);

function nodesFor(parts){
  const ids=parts.map(taskId);
  const nodes=Object.fromEntries(parts.map(({after,...part},index)=>[ids[index],{...part,after:after.map(i=>ids[i])}]));
  if(Object.keys(nodes).length!==parts.length)throw Error('Conflicting task ownership.');
  return {order:ids,nodes};
}

// Positional projections belong to the existing planner and scheduler, not the archive.
function partsOf(record){
  if(record.version!==2)return record.parts;
  return record.order.map(id=>{
    const {after,receipt,...part}=record.nodes[id];
    return {...part,after:after.map(parent=>record.order.indexOf(parent))};
  });
}
function slotsOf(record){
  return record.version===2?record.order.map(id=>record.nodes[id].receipt):record.slots;
}
const isAuto=record=>record?.version===2||record?.auto===true;
function checkpointData(meta,parts,slots,v2){
  if(!v2)return {...meta,parts,slots};
  const graph=nodesFor(parts);
  graph.order.forEach((id,index)=>{graph.nodes[id].receipt=slots[index];});
  // Older binaries can render the chat, but cannot count or resume these receipts.
  return {...meta,auto:false,parts:[],slots:[],version:2,...graph};
}

module.exports={maxTasks,maxActive,taskId,validTask,validHash,attemptId,nodesFor,partsOf,slotsOf,isAuto,checkpointData};
