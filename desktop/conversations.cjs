const { existsSync, readFileSync, writeFileSync, renameSync, statSync, openSync, closeSync, fsyncSync } = require('node:fs');
const { randomUUID, createHash } = require('node:crypto');
const { basename } = require('node:path');
const {partsOf,slotsOf,isAuto}=require('./worker-graph.cjs');
const projectKey = project => createHash('sha256').update(project).digest('hex').slice(0,20);

module.exports = class Conversations {
  constructor(file) {
    this.file = file;
    this.rows = [];
    this.projects = new Map();
    if (existsSync(file)) {
      if (statSync(file).size > 16 * 1024 * 1024) throw new Error('Conversation archive exceeds its size limit');
      const stored = JSON.parse(readFileSync(file, 'utf8'));
      if (stored.version !== 1 || !Array.isArray(stored.conversations)) throw new Error('Unsupported conversation archive; existing data was preserved');
      this.rows = stored.conversations;
      for (const project of stored.projects || []) this.projects.set(project.path, project);
      for (const row of this.rows) this.rememberProject(row);
      for (const row of this.rows) for (const message of row.messages) if (message.status === 'pending') {
        message.status = 'interrupted'; message.text = 'This request was interrupted. Send it again when ready.';
      }
      for(const row of this.rows)if(row.lastCheck?.status==='pending')row.lastCheck.status='unconfirmed';
      for(const row of this.rows)if(row.turn){
        if(['waiting','stopping'].includes(row.turn.status)){row.turn.status='interrupted';row.turn.recovery=true;row.turn.stage='Connection interrupted. No automatic resend.';}
        row.turn.continuity='reconstructed';row.turn.output='buffered';
        if(row.providerBinding)row.providerBinding.available=false;
      }
    }
  }
  save() {
    const data = JSON.stringify({ version: 1, conversations: this.rows, projects: this.listProjects() });
    if (Buffer.byteLength(data) > 16 * 1024 * 1024) throw new Error('Conversation archive is full. Start with a smaller history export.');
    writeFileSync(this.file + '.tmp', data, { mode: 0o600 });
    const descriptor = openSync(this.file + '.tmp', 'r+');
    try { fsyncSync(descriptor); } finally { closeSync(descriptor); }
    renameSync(this.file + '.tmp', this.file);
  }
  create(project,initialize) {
    if (this.rows.length >= 200) throw new Error('Conversation limit reached');
    const row = { id: randomUUID(), project, name: basename(project), title: 'New task', updatedAt: Date.now(),
      messages: [], selection: { readPaths: [], writePaths: [], newPaths: [], checks: [] }, revision: 0 };
    initialize?.(row);
    this.rows.unshift(row);
    const added = this.rememberProject(row);
    try{this.save();}catch(error){this.rows.shift();if(added)this.projects.delete(project);throw error;}
    return row;
  }
  rememberProject(row) {
    if(!row.project||row.importedScheduler||this.projects.has(row.project))return false;
    this.projects.set(row.project,{key:projectKey(row.project),path:row.project,name:row.name});
    return true;
  }
  listProjects() { return [...this.projects.values()]; }
  remove(rows, project) {
    const previous = this.rows;
    const ids = new Set(rows.map(row => row.id));
    const registered = project && this.projects.get(project);
    this.rows = previous.filter(row => !ids.has(row.id));
    if(registered)this.projects.delete(project);
    try{this.save();}catch(error){this.rows=previous;if(registered)this.projects.set(project,registered);throw error;}
    return [...ids];
  }
  restoreChats(chats, account) {
    const { chatSnapshot } = require('./account-sync.cjs');
    const fingerprint = row => createHash('sha256').update(JSON.stringify([row.title, row.messages])).digest('hex');
    const current = new Map(chatSnapshot(this.rows).map(row => [row.id, fingerprint(row)]));
    const restored = new Set(this.rows.map(row => row.syncOrigin).filter(Boolean));
    const copies = [];
    for (const chat of chats) {
      const hash = fingerprint(chat);
      const origin = `${account}:${chat.id}:${hash}`;
      if (restored.has(origin) || current.get(chat.id) === hash) continue;
      restored.add(origin);
      copies.push({ id: randomUUID(), project: '', name: 'Standalone', title: chat.title, standalone: true,
        updatedAt: Date.now(), syncOrigin: origin, revision: 0,
        selection: { readPaths: [], writePaths: [], newPaths: [], checks: [] },
        messages: chat.messages.map(({ role, text, at }) => ({ id: randomUUID(), role, text, at, kind: 'text' })) });
    }
    if (this.rows.length + copies.length > 200) throw new Error('Restoring this backup would exceed the local conversation limit.');
    if (!copies.length) return 0;
    this.rows.unshift(...copies);
    try { this.save(); } catch (error) { this.rows.splice(0, copies.length); throw error; }
    return copies.length;
  }
  get(id) { const row = this.rows.find(row => row.id === id); if (!row) throw new Error('Conversation not found'); return row; }
  message(row, role, text, kind = 'text', requestId) {
    if (row.messages.length >= 1000) throw new Error('Start a new conversation to continue this project');
    const message = { id: randomUUID(), role, text, kind, at: Date.now(), ...(requestId && { requestId }) };
    row.messages.push(message); row.updatedAt = Date.now(); this.save(); return message;
  }
  public(row) {
    const { project, draft, run, pendingSubmission, folderRun, completedRuns,providerBinding,contextGrant,executionGrant,leadCheckpoint,routeHistory,routeSamples,teamSamples,graphNames,privateCopy,githubWatch,syncOrigin,queuedCommands,queue, ...view } = row;
    if(queue)view.queue=queue.map(({target,scope,permission,acceptedGrant,after,resumeAfter,...item})=>target?{...item,target:{profile:target.profile,name:target.name,model:target.model},canResume:Boolean(resumeAfter)}:item);
    const messages=row.messages.map(({contextReceipt,recipientId,recipientGeneration,contextKey,commandDigest,handoffOrigin,handoffIntent,...message})=>({...message,...(contextReceipt?{sources:contextReceipt.ranges.map(({id,path,startLine,endLine})=>({id,path,startLine,endLine}))}:{})}));
    const parts=leadCheckpoint?partsOf(leadCheckpoint):[],slots=leadCheckpoint?slotsOf(leadCheckpoint):[];
    return { ...view,...(githubWatch&&{githubWatch:{enabled:githubWatch.enabled,owner:githubWatch.owner,goal:githubWatch.goal,criterion:githubWatch.criterion,latest:githubWatch.latest,reason:githubWatch.reason}}),...(leadCheckpoint&&{leadResume:{auto:isAuto(leadCheckpoint),...(isAuto(leadCheckpoint)&&{tasks:parts.map((part,i)=>({
      path:part.path,check:part.check,after:part.after.map(j=>parts[j].path),
      name:slots[i]?.name||graphNames?.[i],verified:!!slots[i]}))}),goal:leadCheckpoint.goal,verified:slots.filter(Boolean).length,total:parts.length}}),messages, hasRun: Boolean(run), plan: draft ? { base: draft.base, plan: draft.plan, intents: draft.intents, questions: draft.questions } : undefined };
  }
  list() { return this.rows.map(row => ({ id: row.id, title: row.title, name: row.name, projectPath:row.importedScheduler?'':row.project,projectKey:projectKey(row.project||row.id),blocker:row.delivery?.state==='running'?undefined:row.delivery?.state==='attention'?'Checks':row.githubLink?.attention?'GitHub':row.leadCheckpoint&&!row.draft?'Resume split':row.lastCheck&&['failed','unconfirmed'].includes(row.lastCheck.status)?'Checks':
    row.pendingGoal?'Question':row.draft?.plan&&!row.run?'Review plan':row.turn?.status==='interrupted'?'Recovery':undefined,
    status:row.delivery?.state==='running'?'working':row.delivery?.state==='attention'?'attention':row.delivery?.state==='stopped'?'stopped':row.delivery?.state==='complete'&&row.turn?.status==='complete'?'published':row.turn?.status==='waiting'||row.turn?.status==='stopping'?'working':row.turn?.status==='error'?'attention':row.turn?.status==='interrupted'?'stopped':!row.run&&row.turn?.status==='complete'?'ready':undefined, updatedAt: row.updatedAt, hasRun: Boolean(row.run) })); }
};
