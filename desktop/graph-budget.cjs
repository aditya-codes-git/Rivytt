// Per-request limits still apply. Leave room for every serial check and final integration.
module.exports=function graphBudget(message){
 const n=message?.workers?.length;
 if(!Number.isInteger(n)||n<2||n>require('./worker-graph.cjs').maxTasks)return 190000;
 if(message.team)return 120000+120000*Math.min(n+3,message.team.budget);
 return Math.max(190000,60000+75000*n);
};
