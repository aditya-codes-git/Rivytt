const { join, basename } = require('node:path');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');

module.exports = function workspace(services) {
  const { conversations, runStore, operation, profiles } = services;
  const busy = new Set();
  let serial = Promise.resolve();
  const runtime = (row, action, payload) => {
    const next = serial.then(async () => {
      if (!row.run) throw new Error('Create a run from an approved plan first');
      await services.open(row.run.kind, row.run.path, row.title, true);
      if (!row.run.runId) row.run.runId = (await services.request('/api/runs')).runs[0]?.id;
      if (!row.run.runId) throw new Error('No runs in the selected database');
      return services.request('/api/runs/' + row.run.runId + action, payload);
    });
    serial = next.catch(() => {}); return next;
  };
  const view = row => ({ ...conversations.public(row), busy: busy.has(row.id) });
  const history = row => row.messages.filter(message => ['user','assistant'].includes(message.role) && message.status !== 'pending')
    .slice(-8).map(({ role, text }) => ({ role, text: text.slice(0, 1800) }));
  return async (input) => {
    const { action } = input;
    if (action === 'list') return conversations.list();
    if (action === 'new') {
      const project = input.from ? conversations.get(input.from).project : await services.chooseProject();
      if (!project) return null;
      const info = await operation({ action: 'repository', repository: project });
      const row = conversations.create(info.root);
      return { conversation: view(row), repository: info };
    }
    if (action === 'import') {
      const old = runStore.get(input.id);
      const existing = conversations.rows.find(row => row.run?.path === old.path);
      if (existing) return view(existing);
      const info = old.kind === 'state' ? await operation({ action: 'run-info', path: old.path }) : undefined;
      const row = conversations.create(info?.repository || old.path);
      row.name = old.kind === 'state' ? basename(info.repository) : 'Scheduled work';
      row.title = old.title; row.run = { path: old.path, kind: old.kind, historyId: old.id, runId: info?.runId };
      row.importedScheduler = old.kind === 'db';
      conversations.message(row, 'system', 'Existing run linked. Original evidence is preserved.', 'notice');
      return view(row);
    }
    const row = conversations.get(input.id);
    if (action === 'get') return view(row);
    if (action === 'repository') {
      if (row.importedScheduler) return null;
      return operation({ action: 'repository', repository: row.project });
    }
    if (action === 'snapshot') return runtime(row, '');
    if (action === 'review-packet') {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(input.task)) throw new Error('Select a task');
      return runtime(row, '/review/' + input.task);
    }
    if (action === 'gate') return runtime(row, '/gate');
    if (busy.has(row.id)) throw new Error('This conversation is still preparing a response');
    if (action === 'context') {
      if (row.run) throw new Error('The running plan has frozen context. Start a new task to change scope.');
      const selection = input.selection;
      const info = await operation({ action: 'repository', repository: row.project });
      for (const name of ['readPaths','writePaths','newPaths','checks']) {
        if (!Array.isArray(selection?.[name]) || selection[name].length > 32 || selection[name].some(value => typeof value !== 'string' || value.length > 256)) throw new Error('Invalid context selection');
      }
      if (new Set([...selection.readPaths, ...selection.writePaths]).size > 24 || selection.checks.length > 16) throw new Error('Select at most 24 source files and 16 checks');
      if ([...selection.readPaths, ...selection.writePaths].some(path => !info.files.includes(path)) || selection.checks.some(path => !info.checks.includes(path))) throw new Error('Context must use the discovered committed files');
      row.selection = selection; delete row.contextSuggestion; row.draft = undefined; row.revision++; conversations.save(); return view(row);
    }
    if (action === 'send') {
      if (!['ask','plan'].includes(input.mode) || typeof input.text !== 'string' || !input.text.trim() || input.text.length > 4096
        || !/^[0-9a-f-]{36}$/.test(input.requestId)) throw new Error('Enter a request up to 4096 characters');
      if (row.messages.some(message => message.requestId === input.requestId)) return view(row);
      if (input.mode === 'plan' && row.run) throw new Error('Start a new task to prepare another executable plan');
      const profile = profiles()[input.profile];
      if (!profile && !input.proposal) throw new Error('Connect and select a ChatGPT account first');
      if (input.mode === 'plan' && (!row.selection.checks.length || !(row.selection.writePaths.length || row.selection.newPaths.length))) {
        row.contextSuggestion = await operation({ action: 'context-suggestion', repository: row.project, goal: input.text });
        conversations.save(); return view(row);
      }
      busy.add(row.id);
      let pending;
      try {
        const execution = input.mode === 'ask' && row.run ? await runtime(row, '') : undefined;
        if (row.importedScheduler && execution?.localOnly) throw new Error('This run is local-only. Cloud conversation is disabled for its context.');
        row.draft = input.mode === 'plan' ? undefined : row.draft;
        conversations.message(row, 'user', input.text.trim(), 'text', input.requestId);
        if (row.title === 'New task') row.title = input.text.trim().slice(0, 100);
        pending = conversations.message(row, 'assistant', input.mode === 'plan' ? 'Preparing a scoped plan…' : 'Thinking…');
        pending.status = 'pending'; conversations.save();
        if (input.mode === 'ask') {
          const result = await operation({ action: 'chat', repository: row.importedScheduler ? undefined : row.project,
            name: row.name, messages: history(row).filter(message => message.text !== pending.text), selection: row.selection, profile,
            brief: { originalRequest: row.messages.find(message => message.role === 'user')?.text.slice(0, 2000),
              currentPlan: row.draft?.plan ? Object.values(row.draft.intents).map(intent => intent.goal).slice(0, 32) : [] },
            execution });
          pending.text = result.answer; pending.kind = 'text';
        } else {
          const goal = row.pendingGoal ? row.pendingGoal + '\nClarification: ' + input.text.trim() : input.text.trim();
          if (goal.length > 4096) throw new Error('Combined request exceeds 4096 characters. Start a focused new task.');
          const result = await operation({ action: 'draft', repository: row.project, goal, selection: row.selection,
            profile, proposal: input.proposal, history: history(row), projects: services.projects });
          row.revision++; row.draft = { ...result, hash: digest(result.file) };
          pending.plan = { base: result.base, plan: result.plan, intents: result.intents, questions: result.questions };
          pending.revision = row.revision;
          row.pendingGoal = result.plan ? undefined : goal;
          pending.kind = result.plan ? 'plan' : 'clarification';
          pending.text = result.plan ? 'Plan prepared. Review the exact changes before creating a private run.' : result.questions.join('\n');
        }
        pending.status = 'complete';
      } catch (error) {
        if (pending) { pending.status = 'error'; pending.text = error.message; }
        else throw error;
      } finally { busy.delete(row.id); conversations.save(); }
      return view(row);
    }
    if (action === 'approve-plan') {
      if (row.run || !row.draft?.plan || input.revision !== row.revision) throw new Error('Review the current plan before approving it');
      if (digest(row.draft.file) !== row.draft.hash) throw new Error('The draft changed after preview. Prepare a new plan.');
      if (!await services.confirm('Create this private run?', 'Approved baseline checks will run in a private copy. Start work afterward to execute tasks.')) return view(row);
      busy.add(row.id);
      try {
        row.pendingSubmission = { path: join(row.draft.directory, 'run'), approvedAt: Date.now(), base: row.draft.base,
          planHash: createHash('sha256').update(JSON.stringify(row.draft.plan)).digest('hex') };
        conversations.save();
        let run;
        try { run = await operation({ action: 'submit-draft', file: row.draft.file, directory: row.draft.directory }); }
        catch (error) {
          let recovered;
          try { recovered = await operation({ action: 'run-info', path: row.pendingSubmission.path }); } catch { throw error; }
          if (recovered.base !== row.pendingSubmission.base || recovered.planHash !== row.pendingSubmission.planHash) throw new Error('Recovered run does not match the approved plan');
          run = { directory: row.pendingSubmission.path, runId: recovered.runId };
        }
        const remembered = runStore.remember('state', run.directory, row.title);
        row.run = { kind: 'state', path: run.directory, runId: run.runId, historyId: remembered.id };
        delete row.pendingSubmission;
        conversations.message(row, 'system', 'Private run created. Baseline checks are recorded. Choose Start work to execute the plan.', 'run');
      } finally { busy.delete(row.id); conversations.save(); }
      return view(row);
    }
    if (action === 'control') {
      if (!['start','pause','resume','cancel','approve','reject'].includes(input.control)) throw new Error('Unknown run control');
      const publication = ['approve','reject'].includes(input.control);
      if ((publication || input.control === 'cancel') && !await services.confirm(publication ? 'Confirm private publication decision?' : 'Cancel unfinished work?',
        publication ? 'This applies only to the exact verified commit displayed. Your checkout is preserved.' : 'Unfinished work will be fenced. Accepted evidence remains available.')) return view(row);
      await runtime(row, '/control/' + input.control, publication ? { commit: input.commit } : {});
      conversations.message(row, 'system', { start: 'Execution requested.', pause: 'New tasks paused.', resume: 'Resume requested.', cancel: 'Cancellation requested.', approve: 'Exact-commit publication approval recorded.', reject: 'Publication rejected.' }[input.control], 'action');
      return view(row);
    }
    if (action === 'review') {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(input.task)) throw new Error('Select a task');
      await runtime(row, '/review/' + input.task, input.receipt);
      conversations.message(row, 'system', 'Independent review recorded for ' + input.task + '.', 'action'); return view(row);
    }
    throw new Error('Unknown workspace action');
  };
};
