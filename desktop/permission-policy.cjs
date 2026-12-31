const {AsyncLocalStorage}=require('node:async_hooks');

const modes=['full','ask','auto','bypass'];
function valid(mode){
  if(!modes.includes(mode))throw Error('Choose a supported permission mode');
  return mode;
}
function projectMode(store,row){
  const saved=store.rows.find(item=>item.project===row.project&&item.permissionPolicy);
  return saved?valid(saved.permissionPolicy.mode):undefined;
}
function routine(input){
  if(input.action==='source-control')return !['push','pull','fetch','discard'].includes(input.command);
  if(input.action==='automation'||input.action==='github')return false;
  if(input.action==='dev')return !['install','download','discard','repair-discard'].includes(input.op);
  return ['goal-submit','send','approve-plan','control','review','local-draft','folder-apply',
    'check-run','term-open','term-add','term-write'].includes(input.action);
}
function mutates(input){
  if(input.action==='source-control')return !['status','diff'].includes(input.command);
  if(input.action==='dev')return ['start','stack','save','worker','live','vite','fix','stage','checkpoint',
    'install','download','discard','repair-apply','repair-discard'].includes(input.op);
  return input.action==='send'&&input.mode!=='ask'||
    ['approve-plan','local-draft','folder-apply','folder-restore','check-run','term-open','term-add','term-write'].includes(input.action)||
    input.action==='control'&&['start','resume','approve'].includes(input.control);
}
function enforcement(confirm){
  const context=new AsyncLocalStorage();
  return {
    run:(state,work)=>context.run(state,work),
    state:()=>context.getStore(),
    confirm:async(title,details)=>{
      const state=context.getStore();
      if(state?.mode==='bypass'||(state?.approved||state?.mode==='full')&&routine(state.input)&&
        !/download|install|github|push|pull|discard|delete|restore|deploy/i.test(title))return true;
      return confirm(title,details);
    }
  };
}
module.exports={modes,valid,projectMode,routine,mutates,enforcement};
