import {safeText,sensitivePath} from '../src/security.ts';
import steps from './agent-steps.cjs';

const protocol = [
  'Return version 1 and one action. Prefer propose immediately when possible.',
  'propose: one task replacing existing files against the original, empty questions and argument.',
  'clarify: questions only, empty tasks and argument. Use this for missing scope.',
  'read: argument is an exact deferred path. search: argument is a literal string in approved sources.',
  'For both lookups return empty questions and tasks. Each costs one turn. Matching files are included next.',
  'Never change tests. Only edit files whose full source you received. No commands or native tools.',
].join(' ');

function parseAction(value) {
  const invalid = () => { throw Error('Invalid agent action. No operation authorized.'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const {finalReply,...actionFields}=value;
  if(Object.keys(actionFields).sort().join(',') !== 'action,argument,questions,tasks,version') invalid();
  const {version, action, argument, questions, tasks} = actionFields;
  if (version !== 1 || typeof argument !== 'string' || !Array.isArray(tasks) || !Array.isArray(questions)) invalid();
  if (action === 'propose' || action === 'clarify') {
    if (argument || (action === 'propose' ? tasks.length !== 1 || questions.length : tasks.length || !questions.length)) invalid();
    return {action, proposal:{version, questions, tasks, finalReply}};
  }
  if (!['read','search'].includes(action) || tasks.length || questions.length ||
      !argument.trim() || argument.length > (action === 'read' ? 512 : 128) ||
      /[\x00-\x1f\x7f]/.test(argument) || !safeText(argument)) invalid();
  return {action, argument};
}

// Resolve only from the frozen, already authorized snapshot. No filesystem or shell handle.
function sourceTools(context) {
  const allowed = new Set(context.scope.readPaths);
  const sources = new Map();
  for (const {path,text} of context.sources) {
    if (!allowed.has(path) || context.scope.checks.includes(path) || sources.has(path) || sensitivePath(path) ||
        path.split(/[\\/]/).some(segment => !segment || segment.startsWith('.')) ||
        typeof text !== 'string' || !safeText(text)) throw Error('Invalid agent source scope.');
    sources.set(path, {path,text});
  }
  const visible = new Set();
  let bytes = 0;
  for (const file of sources.values()) {
    const size = Buffer.byteLength(file.text);
    if (!visible.size || bytes + size <= 8192) {
      visible.add(file.path);
      bytes += size;
    }
  }
  const seen = new Set();
  let lookup;
  return {
    packet(remaining) {
      return {
        sources:[...visible].map(path => sources.get(path)),
        agent:{protocol, remaining, deferred:[...sources.keys()].filter(path => !visible.has(path)), lookup},
      };
    },
    canEdit(path) { return visible.has(path) && context.scope.writePaths.includes(path); },
    async resolve({action,argument}, tool) {
      const key = JSON.stringify([action,argument]);
      if (seen.has(key)) throw Error('Repeated lookup. No progress.');
      if (action === 'read' && (!sources.has(argument) || visible.has(argument)))
        throw Error('Read requires a deferred, approved source path.');
      seen.add(key);
      lookup = await tool(action,{action,argument,base:context.base},() => {
        if (action === 'read') return {action,paths:[argument]};
        const matches = [];
        for (const {path,text} of sources.values()) {
          const lines = [];
          for (const [i,line] of text.split('\n').entries()) {
            if (line.includes(argument)) lines.push(i+1);
            if (lines.length === 12) break;
          }
          if (lines.length) matches.push({path,lines});
        }
        return {action,paths:matches.map(m=>m.path),matches};
      }, value => ({files:value.paths.length}));
      for (const path of lookup.paths) visible.add(path);
      return lookup.paths.length;
    },
  };
}

// The caller owns the check, private compilation and acceptance policy. A proposal
// cannot mark itself verified. Only a local evaluation can finish a turn sequence.
export async function runAgent({context, tool, guard, signal, ask, progress, evaluate, observation, checkpoint, providerLimit=steps.limits.provider}) {
  if(!Number.isInteger(providerLimit)||providerLimit<1||providerLimit>steps.limits.provider)throw Error('Invalid provider budget.');
  const sources = sourceTools(context);
  let feedback = {observation}, instructions=[];
  async function update(seal=false){
    if(!checkpoint)return false;
    const next=(await checkpoint({kind:'checkpoint',revision:instructions.length,seal}))?.instructions;
    if(!Array.isArray(next)||next.length<instructions.length||next.length>2||
       next.some(value=>typeof value!=='string'||!safeText(value)||value.length>512))throw Error('Invalid goal checkpoint.');
    if(next.length===instructions.length)return false;
    instructions=next;
    progress('Updated goal from chat',turnNumber);
    return true;
  }
  let turnNumber=0;
  const validate = () => { signal.throwIfAborted(); guard(); };
  // Recheck after Core acknowledges the reservation, before any disclosure or effect.
  const run = (kind,input,execute,summary) => tool(kind,input,() => {
    validate();
    return execute();
  },summary);
  for (let turn = 1; turn <= providerLimit; turn++) {
    validate();
    await update();
    turnNumber=turn;
    const remaining = providerLimit - turn;
    const request = {...context, ...sources.packet(remaining), repair:{...context.repair, ...feedback}};
    if(instructions.length)request.request=context.request+'\nAdditional requirements in order (same files and permissions):\n'+instructions.join('\n');
    progress('Request '+turn+' of '+providerLimit, turn);
    const decision = await run('provider', request, async () => parseAction(await ask(request,signal)),
      value => ({action:value.action}));
    validate();
    if (!decision.proposal) {
      if (!remaining) throw Error('No calls left for a lookup. Review the scope or start a new goal.');
      const count = await sources.resolve(decision,run);
      progress((decision.action === 'read' ? 'Read approved source' : 'Searched approved sources')+
        ' · '+count+' '+(count === 1 ? 'file' : 'files'),turn);
      continue;
    }
    if(await update()){
      feedback={observation,revision:'Discarded superseded proposal. Apply the latest requirements.'};
      continue;
    }
    for (const edit of decision.proposal.tasks[0]?.edits ?? []) {
      if (!sources.canEdit(edit?.path)) throw Error('Edit requires a supplied, approved source file.');
    }
    const result = await evaluate(decision.proposal,run);
    validate();
    if(result.done){
      if(!await update(true))return result.value;
      feedback={observation,revision:'Requirements changed during verification. Re-evaluate your proposal.'};
      continue;
    }
    if (decision.action === 'clarify') throw Error('Scope review required.');
    feedback = result.feedback;
  }
  throw Error('Repair budget exhausted. No candidate delivered.');
}
