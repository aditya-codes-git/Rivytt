// Per-request limits still apply. Leave room for every serial check and final integration.
module.exports=function graphBudget(message){
 const n=message?.workers?.length;
 return Number.isInteger(n)&&n>=2&&n<=6?Math.max(190000,60000+75000*n):190000;
};
