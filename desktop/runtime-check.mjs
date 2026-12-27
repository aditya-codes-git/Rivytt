// Synchronous Git quality gates call this fixed bridge for one frozen check.
import {checkSnapshot} from './context.mjs';
import {diagnose,runCandidate} from './isolated-check.mjs';
import {runtimeFor} from './runtime-adapters.mjs';

const [check,...sources]=process.argv.slice(2);
const adapter=runtimeFor(check);
if(!adapter||sources.length>5||process.env.RIVYTT_CHECK_DOCKER==='0')throw Error('Unsupported private check.');
const signal=AbortSignal.timeout(65000);
const inputs=checkSnapshot(process.cwd(),sources,check);
const runtime=await diagnose(signal,adapter);
const result=await runCandidate(inputs,check,runtime,signal,true);
const cases=result.cases.map(([name,status])=>({name,status,file:check,line:0,column:0,nesting:0,type:'test',executed:true}));
console.log(JSON.stringify({complete:true,cases,diagnostics:[adapter.image,runtime.environment]}));
process.exitCode=result.counts.fail?1:0;
