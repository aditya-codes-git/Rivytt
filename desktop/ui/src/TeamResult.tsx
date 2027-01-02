import type { TeamDelivery } from './types';

function label(model:string, effort?:string){
  const name=model.replace(/^gpt-/i,'GPT-').replace(/^gemini-/i,'Gemini ')
    .replace(/-([a-z])/g,(_,letter:string)=>' '+letter.toUpperCase())
    .replace(/^Gemini ([a-z])/,(_,letter:string)=>'Gemini '+letter.toUpperCase());
  return effort?name+' · '+effort[0].toUpperCase()+effort.slice(1):name;
}

export function TeamResult({team}:{team:TeamDelivery}){
  const fixes=new Set([...team.corrected,...(team.modules||[]).filter(m=>m.repaired).map(m=>m.path)]);
  return <div className="team-result">
    <strong>{team.files} files · {team.checks} checks passed</strong>
    <span>{team.accounts===0?'Reused verified work':team.accounts===1?'1 worker account':team.accounts+' worker accounts'} · Reviewed by <span title={team.reviewer}>{label(team.reviewer,team.effort)}</span></span>
    {team.moduleChecksOnly&&<span>Module tests only. No dedicated integration test.</span>}
    {!!(fixes.size||team.repairs)&&<span>Corrected and retested {[...fixes].join(', ')||'a failed task'}.</span>}
    {team.modules&&<details>
      <summary>Work by file</summary>
      {team.modules.map(item=><div key={item.path}>
        <code>{item.path}</code>
        <span>{item.model?(item.provider==='antigravity'?'Antigravity':'Codex')+' · '+label(item.model,item.effort):'Rechecked locally'}</span>
        <span>{item.check}</span>
      </div>)}
      {team.integration&&<span>Integration · {team.integration}</span>}
      {team.candidate&&<span title={team.candidate}>Reviewed revision · {team.candidate.slice(0,12)}</span>}
      <span>{team.calls} model requests, including review</span>
    </details>}
  </div>;
}
