const ui = id => document.getElementById(id), api = window.rivyttDesktop;
const make = (tag, text, className) => { const item = document.createElement(tag); if (text !== undefined) item.textContent = text; if (className) item.className = className; return item; };
let profiles = [], repository, busy = false, assignments = new Map(), loginTimer;
const chosen = { write: new Set(), read: new Set(), check: new Set() };
function status(text, error = false) { ui('status').textContent = text; ui('status').hidden = !text; ui('status').classList.toggle('error', error); }
async function act(label, action) {
  if (busy) return; busy = true;
  const buttons = [...document.querySelectorAll('button')].filter(button => !button.disabled);
  buttons.forEach(button => { button.disabled = true; }); status(label);
  try { await action(); } catch (error) { status(error.message.replace(/^Error invoking remote method '[^']+': Error: /, ''), true); }
  finally { busy = false; buttons.forEach(button => { if (button.isConnected) button.disabled = false; }); }
}
function action(text, click) { const button = make('button', text); button.type = 'button'; button.onclick = click; return button; }
function page(name) {
  for (const view of document.querySelectorAll('[data-view]')) view.hidden = view.dataset.view !== name;
  for (const button of document.querySelectorAll('nav [data-page]')) { if (button.dataset.page === name) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); }
  document.title = 'Rivytt / ' + ({home:'Home',project:'New task',accounts:'Accounts',settings:'Settings'}[name]); status('');
  if (name === 'home') void loadRecent().catch(error => status(error.message, true)); ui('content').focus();
}
function step(index) {
  for (const panel of document.querySelectorAll('[data-step]')) panel.hidden = Number(panel.dataset.step) !== index;
  for (const label of document.querySelectorAll('[data-step-label]')) { if (Number(label.dataset.stepLabel) === index) label.setAttribute('aria-current', 'step'); else label.removeAttribute('aria-current'); }
  status(''); ui('content').focus();
}
for (const button of document.querySelectorAll('[data-page]')) button.onclick = () => page(button.dataset.page);
for (const button of document.querySelectorAll('[data-back]')) button.onclick = () => step(Number(button.dataset.back));
ui('new-task').onclick = () => { page('project'); step(0); };
ui('home-open').onclick = () => act('Opening run…', async () => { const opened = await api.openExisting(); status(opened ? 'Run opened.' : 'No run opened.'); });
ui('open-database').onclick = () => act('Opening scheduler…', async () => { const opened = await api.openDatabase(); status(opened ? 'Scheduler opened.' : 'No database opened.'); });
async function loadRecent() {
  const rows = await api.recent(); ui('recent').replaceChildren();
  if (!rows.length) ui('recent').append(make('p', 'No work yet. Start a new task to create your first run.'));
  for (const row of rows) {
    const entry = make('div', undefined, 'run-row'), content = make('div'), buttons = make('div', undefined, 'actions');
    content.append(make('h3', row.title), make('p', (row.kind === 'state' ? 'Project' : 'Scheduled work') + ' · ' + new Date(row.updatedAt).toLocaleString()));
    buttons.append(action('Open', () => act('Opening work…', () => api.openRecent(row.id))), action('Back up…', () => act('Verifying and saving backup…', async () => {
      const result = await api.backup(row.id); status(result ? 'Backup verified and saved to ' + result.archive : 'Backup cancelled.');
    })));
    if (row.kind === 'state') buttons.append(action('Export result…', () => act('Exporting verified snapshot…', async () => {
      const result = await api.exportResult(row.id); status(result ? 'Verified project exported to ' + result.file : 'Export cancelled.');
    })));
    entry.append(content, buttons); ui('recent').append(entry);
  }
}
ui('refresh-recent').onclick = () => act('Refreshing recent work…', async () => { await loadRecent(); status('Recent work updated.'); });
function renderProfiles() {
  const list = ui('profiles'); list.replaceChildren();
  if (!profiles.length) list.append(make('h2', 'Connect your first account'), make('p', 'Sign in with ChatGPT or find an existing Codex login.'));
  for (const item of profiles) {
    const row = make('div', undefined, 'account-row'), label = make('label', 'Account name', 'account-name'), name = make('input'), buttons = make('div', undefined, 'actions');
    name.value = item.name || item.id; name.maxLength = 60; label.append(name);
    row.append(label, make('p', (item.plan || 'ChatGPT') + ' subscription · ' + (item.verifiedAt ? 'Identity checked ' + new Date(item.verifiedAt).toLocaleString() : 'Check connection before planning.')));
    buttons.append(action('Save name', () => act('Saving name…', async () => { profiles = await api.renameProfile(item.id, name.value); renderProfiles(); status('Account name saved.'); })), action('Check connection', () => act('Checking account identity…', async () => { profiles = await api.verifyProfile(item.id); renderProfiles(); status('Account identity verified.'); })), action('Remove…', () => act('Updating accounts…', async () => { profiles = await api.forgetProfile(item.id); renderProfiles(); status('Account list updated.'); })));
    row.append(buttons); list.append(row);
  }
  const selected = ui('planner-profile').value;
  ui('planner-profile').replaceChildren(new Option('Choose an account', ''), ...profiles.map(item => new Option(item.name || item.id, item.id)));
  ui('planner-profile').value = profiles.some(item => item.id === selected) ? selected : profiles.length === 1 ? profiles[0].id : '';
}
ui('add-profile').onclick = () => act('Checking selected login…', async () => { const found = await api.addProfile(); if (found) { profiles = found; renderProfiles(); status('Account connected.'); } else status('Selection cancelled.'); });
ui('import-profiles').onclick = () => act('Finding existing ChatGPT logins…', async () => { profiles = await api.importProfiles(); renderProfiles(); status(profiles.length ? profiles.length + ' accounts available.' : 'No signed-in profiles found. Use Connect ChatGPT.'); });
async function watchLogin() {
  clearTimeout(loginTimer);
  try {
    const state = await api.loginStatus(); ui('login-panel').hidden = state.state === 'idle'; ui('login-code').textContent = state.code || 'Waiting for a sign-in code…';
    ui('login-browser').disabled = !state.url || state.state !== 'waiting';
    ui('login-state').textContent = ({ waiting:'Open OpenAI sign-in and enter the code above.', verifying:'Checking your account…', complete:'Account connected. Return to New task.', failed:'Sign-in failed. Retry, enable device sign-in in ChatGPT security settings, or choose an existing login.', expired:'Sign-in expired. Connect again for a new code.', cancelled:'Sign-in cancelled.' })[state.state] || '';
    if (['waiting','verifying'].includes(state.state)) loginTimer = setTimeout(watchLogin, 1200);
    if (state.state === 'complete') { profiles = await api.profiles(); renderProfiles(); }
  } catch (error) { status(error.message, true); }
}
ui('sign-in').onclick = () => act('Starting official ChatGPT sign-in…', async () => { await api.beginLogin(); await watchLogin(); status('Complete sign-in in your browser.'); });
ui('login-browser').onclick = () => act('Opening OpenAI sign-in…', () => api.loginBrowser());
ui('cancel-login').onclick = () => act('Cancelling sign-in…', async () => { await api.cancelLogin(); await watchLogin(); status('Sign-in cancelled.'); });
ui('repository').onclick = () => act('Reading committed project files…', async () => {
  const path = await api.chooseRepository(); if (!path) { status('Selection cancelled.'); return; }
  repository = undefined; const found = await api.repositoryInfo(); repository = found;
  for (const value of Object.values(chosen)) value.clear(); ui('new-files').value = ''; ui('file-search').value = '';
  ui('repository-path').textContent = path;
  ui('repository-summary').replaceChildren(make('p', (found.branch?.replace('refs/heads/','') || 'Detached commit') + ' · ' + found.total + ' eligible files · ' + found.checks.length + ' checks'));
  if (found.dirty) ui('repository-summary').append(make('p', 'Uncommitted changes stay untouched. The plan uses committed files.', 'warning'));
  if (!found.checks.length) ui('repository-summary').append(make('p', 'Commit a JavaScript Node check before starting a run.', 'warning'));
  if (found.truncated) ui('repository-summary').append(make('p', 'This large repository exceeds the guided file list. Use a smaller project or an advanced scoped plan.', 'warning'));
  renderFiles(); status('Project ready. Choose files and checks.');
});
function selection() { return { writePaths:[...chosen.write], readPaths:[...chosen.read], checks:[...chosen.check], newPaths:ui('new-files').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean), allowDelete:ui('allow-delete').checked }; }
function scopeCount() { ui('scope-count').textContent = chosen.write.size + ' files to update · ' + chosen.check.size + ' checks selected'; }
function renderFiles() {
  const query = ui('file-search').value.toLowerCase();
  for (const [kind,id,paths] of [['write','write-files',repository?.files || []],['read','read-files',repository?.files || []],['check','check-files',repository?.checks || []]]) {
    const list = ui(id); list.replaceChildren(); const filtered = paths.filter(path => path.toLowerCase().includes(query));
    for (const path of filtered) { const label = make('label'), checkbox = make('input'); checkbox.type = 'checkbox'; checkbox.checked = chosen[kind].has(path); checkbox.onchange = () => { checkbox.checked ? chosen[kind].add(path) : chosen[kind].delete(path); scopeCount(); }; label.append(checkbox,make('span',path)); list.append(label); }
    if (!filtered.length) list.append(make('p', paths.length ? 'No matching files.' : kind === 'check' ? 'Add and commit a Node check to continue.' : 'Choose a project first.', 'hint'));
  } scopeCount();
}
ui('file-search').oninput = renderFiles;
ui('project-next').onclick = () => { if (!repository) status('Choose a valid Git project first.', true); else step(1); };
ui('files-next').onclick = () => {
  const value = selection();
  if (!value.writePaths.length && !value.newPaths.length) { status('Select a file to update or add a new file path.', true); return; }
  if (!value.checks.length) { status('Select at least one check to verify the work.', true); return; }
  if (new Set([...value.writePaths,...value.readPaths]).size > 24 || value.writePaths.length + value.newPaths.length > 32 || value.checks.length > 16) { status('Use up to 24 source files, 32 changed paths, and 16 checks.', true); return; }
  ui('scope-summary').textContent = (value.writePaths.length + value.newPaths.length) + ' changeable paths, ' + value.checks.length + ' independent checks. Deletion ' + (value.allowDelete ? 'allowed.' : 'disabled.'); step(2);
};
ui('draft').onclick = () => act('Preparing your plan. This may take a few minutes…', async () => {
  if (!ui('goal').value.trim()) throw new Error('Describe the change you want first.');
  const imported = ui('proposal').value.trim(), result = await api.draft({ goal:ui('goal').value, selection:selection(), profile:ui('planner-profile').value, ...(imported && {proposal:JSON.parse(imported)}) });
  ui('preview').textContent = JSON.stringify(result,null,2); const preview = ui('plan-preview'); preview.replaceChildren();
  if (!result.plan) { preview.append(make('h3','A few details need clarification')); const questions = make('ul'); for (const question of result.questions) questions.append(make('li',question)); preview.append(questions); }
  else {
    preview.append(make('p',result.plan.tasks.length + ' tasks · ' + result.plan.finalChecks.length + ' final checks · base ' + result.base.slice(0,8)));
    for (const task of result.plan.tasks) {
      const intent = result.intents[task.id], section = make('section',undefined,'plan-task'); section.append(make('h3',intent.goal),make('p',task.dependsOn.length ? 'After: ' + task.dependsOn.join(', ') : 'Ready to start independently.'));
      const acceptance = make('ul'); for (const item of intent.acceptance) acceptance.append(make('li',item)); section.append(acceptance);
      for (const edit of task.edits) { const details = make('details',undefined,'file-change'); details.append(make('summary',edit.path),make('h3','Current committed content'),make('pre',edit.before ?? '(new file)'),make('h3','Proposed content'),make('pre',edit.after ?? '(delete file)')); section.append(details); }
      section.append(make('p','Checks: ' + task.checks.join(', '),'hint')); preview.append(section);
    }
  }
  ui('submit-draft').hidden = !result.plan; step(3); status(result.plan ? 'Plan ready. Inspect each change before approving.' : 'Revise the request with answers to the questions.');
});
ui('submit-draft').onclick = () => act('Creating your private run…', async () => { const result = await api.submitDraft(); status(result ? 'Run created.' : 'Creation cancelled.'); });
ui('check-readiness').onclick = () => act('Checking local tools…', async () => {
  const found = await api.readiness(); ui('readiness').replaceChildren();
  for (const [title,value] of [['Node.js',found.node],['Git',found.git ? 'Ready' : 'Install Git for Windows'],['Codex',found.codex ? 'Ready' : 'Install Codex CLI to connect ChatGPT'],['Ollama',found.ollama.length ? found.ollama.join(', ') : 'No local models detected (optional)']]) { const row = make('div',undefined,'readiness-row'); row.append(make('strong',title),make('span',value)); ui('readiness').append(row); }
  status('Readiness checked. No cloud model calls made.');
});
ui('restore').onclick = () => act('Verifying the selected backup…', async () => { const result = await api.restore(); status(result ? 'Backup restored. Open it from Home.' : 'Restore cancelled.'); });
ui('policy').onclick = () => act('Selecting trusted policy…', async () => { const path = await api.choosePolicy(); if (path) ui('policy-path').textContent = path; status(path ? 'Review the policy’s trusted commands before creating work.' : 'Selection cancelled.'); });
ui('assign').onclick = () => {
  try { const plan = JSON.parse(ui('schedule').value); if (!Array.isArray(plan.tasks)) throw new Error('Supply a graph with a tasks array.'); assignments = new Map(); ui('assignments').replaceChildren();
    for (const row of plan.tasks) { if (row.task?.input?.adapter !== 'codex' && row.task?.input?.workload !== 'reasoning') continue; const label = make('label',row.task.id), select = make('select'); select.append(new Option('Use task policy selection',''),...profiles.map(item => new Option(item.name || item.id,item.id))); select.value = profiles.some(item => item.id === row.task.input.profile) ? row.task.input.profile : ''; assignments.set(row.task.id,select); label.append(select); ui('assignments').append(label); } status('Review account assignments before creating the run.');
  } catch (error) { status(error.message,true); }
};
ui('submit-schedule').onclick = () => act('Creating scheduler run…', async () => { const plan = JSON.parse(ui('schedule').value); for (const row of plan.tasks) { const profile = assignments.get(row.task.id)?.value; if (profile) row.task.input.profile = profile; } const result = await api.submitSchedule({plan}); status(result ? 'Run created.' : 'Creation cancelled.'); });
window.addEventListener('pagehide', () => clearTimeout(loginTimer));
Promise.all([api.profiles(),loadRecent()]).then(([value]) => { profiles = value; renderProfiles(); return watchLogin(); }).catch(error => status(error.message,true));
