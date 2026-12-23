import type { Run } from './types';
export function runTitle(run:Run) {
  if(run.git?.published)return 'Verified result published';
  if(run.cancelledAt||run.git?.cancelled)return 'Run cancelled';
  if(run.git?.staleBase)return 'Project base changed';
  if(run.git?.verdict==='failed')return 'Integration checks failed';
  if(run.git?.steps.some(step=>step.conflict))return 'Merge conflict';
  if(run.git?.approval)return run.git.approval.current?'Approved for publication':'Verified result needs approval';
  if(run.pausedAt)return 'New tasks paused';
  if(run.state==='passed'&&run.git)return run.coordinator?'Verifying integration':run.git.quality?'Independent reviews needed':'Ready for integration';
  return run.coordinator?'Working in isolated copies':(run.state||'Waiting').replaceAll('_',' ');
}
export function runGuidance(run:Run) {
  if(run.git?.published)return 'The private branch is published. Your original checkout is preserved.';
  if(run.cancelledAt||run.git?.cancelled)return 'Unfinished work is fenced. Evidence remains available; start a new task to continue.';
  if(run.git?.staleBase)return 'Start a new conversation against the latest commit.';
  if(run.git?.verdict==='failed'||run.git?.steps.some(step=>step.conflict))return 'Inspect integration evidence and prepare a corrected plan. This result cannot publish.';
  if(run.git?.approval)return 'Inspect check evidence, approve the exact commit, then choose Start work to publish.';
  if(run.state==='passed'&&run.git)return run.git.quality?'Review each completed task in Changes, then choose Start work to integrate.':'Choose Start work to verify the combined result.';
  if(['failed','unresolved','blocked'].includes(run.state))return 'Inspect task reasons and check evidence. Resolve the issue before continuing.';
  return 'Pause stops new tasks; cancellation fences unfinished work. Execution survives a closed window.';
}
