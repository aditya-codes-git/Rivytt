const byId = id => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const short = value => value?.slice(0, 8) ?? '—';
const label = value => (value ?? 'unknown').replaceAll('_', ' ').replace(/^./, first => first.toUpperCase());
const timestamp = value => new Date(value).toLocaleTimeString([], { hour12: false });
const duration = ms => ms == null ? '—' : ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : ms + ' ms';
const endpoint = (path = '') => '/api/runs/' + run + path;
const tones = { passed: 'done', running: 'active', leased: 'active', reported: 'active', blocked: 'blocked',
  quarantined: 'blocked', failed: 'failed', cancelled: 'failed' };
let session, run, current, source, selected, attempt, nextBefore;
let generation = 0, last = 0, scheduled, fetching = false, refreshAgain = false;
let history = [], eventRows = [], graphKey, detailKey, approvalKey, logSerial, controlBusy = false;
let graphNodes = new Map();
let taskListKey;

async function get(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Request failed'), { status: response.status });
  return data;
}
async function mutate(path, data = {}) {
  const target = endpoint(path);
  const send = () => get(target, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Rivytt-Control': session.token }, body: JSON.stringify(data) });
  try { return await send(); }
  catch (error) {
    if (error.status !== 403) throw error;
    session = await get('/api/session');
    return send();
  }
}

function notice(message, successful = false) {
  byId('notice').textContent = message ?? '';
  byId('notice').hidden = !message;
  byId('notice').classList.toggle('success', successful);
}

function button(text, click, css) {
  const item = make('button', text, css);
  item.type = 'button';
  item.addEventListener('click', click);
  return item;
}

function runState(data) {
  if (data.git?.cancelled) return 'Cancelled';
  if (data.cancelledAt !== null) return label(data.state);
  if (data.pausedAt !== null) return 'Paused';
  if (data.git?.published) return 'Published';
  if (data.git?.staleBase) return 'Stale owner base';
  if (data.git?.approval) return data.git.approval.current ? 'Approved for publication' : 'Approval required';
  if (data.git?.verdict === 'failed') return 'Regression failed';
  if (data.git?.steps.some(step => step.conflict)) return 'Merge conflict';
  if (data.git && data.state === 'passed') return data.coordinator ? 'Integrating' : 'Task checks passed';
  if (data.localOnly && data.state === 'pending' && !data.coordinator && data.tasks.some(task => ['codex','antigravity'].includes(task.adapter))) {
    return 'Pending · local-only';
  }
  return label(data.state);
}

function drawHistory() {
  byId('runs').replaceChildren(...history.map(item => {
    const link = button(short(item.id), () => openRun(item.id), 'run-link');
    link.setAttribute('aria-current', String(item.id === run));
    link.append(make('small', item.id === run && current ? runState(current) : label(item.state)));
    return link;
  }));
  byId('older').hidden = !nextBefore;
}

async function loadHistory(more = false) {
  const data = await get('/api/runs' + (more ? '?before=' + nextBefore : ''));
  history = more ? [...history, ...data.runs] : data.runs;
  nextBefore = data.before;
  drawHistory();
}

function setTask(id) {
  if (selected === id) return;
  selected = id;
  attempt = undefined;
  renderInspector();
  for (const [task, node] of graphNodes) node.setAttribute('aria-pressed', String(task === selected));
  for (const row of byId('task-list').children) row.setAttribute('aria-pressed', String(row.dataset.task === selected));
}

function drawWires() {
  if (!current || !graphNodes.size) return;
  const track = byId('graph-track');
  const canvas = byId('wires');
  const bounds = track.getBoundingClientRect();
  const scale = Math.min(2, window.devicePixelRatio || 1);
  if (bounds.width * bounds.height * scale * scale > 24_000_000 || bounds.width * scale > 16000) {
    canvas.width = 0;
    canvas.height = 0;
    return;
  }
  // Canvas intrinsic pixels follow the element dimensions. The graph scrolls with the connectors.
  canvas.width = Math.floor(bounds.width);
  canvas.height = Math.floor(bounds.height);
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#8096cf';
  ctx.lineWidth = 1.5;
  for (const task of current.graph) {
    const target = graphNodes.get(task.id)?.getBoundingClientRect();
    if (!target) continue;
    for (const dependency of task.dependsOn) {
      const sourceBounds = graphNodes.get(dependency)?.getBoundingClientRect();
      if (!sourceBounds) continue;
      const x = sourceBounds.right - bounds.left;
      const y = sourceBounds.top + sourceBounds.height / 2 - bounds.top;
      const toX = target.left - bounds.left;
      const toY = target.top + target.height / 2 - bounds.top;
      const middle = (x + toX) / 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(middle, y, middle, toY, toX, toY);
      ctx.lineTo(toX - 5, toY - 4);
      ctx.moveTo(toX, toY);
      ctx.lineTo(toX - 5, toY + 4);
      ctx.stroke();
    }
  }
}

function renderGraph() {
  const key = JSON.stringify([current.graph, current.tasks]);
  if (key === graphKey) return;
  graphKey = key;
  const depths = new Map(), tasks = new Map(current.graph.map(item => [item.id, item]));
  const depth = (id, seen = new Set()) => {
    if (depths.has(id)) return depths.get(id);
    if (!tasks.has(id) || seen.has(id)) return 0;
    const trail = new Set([...seen, id]);
    const value = Math.max(0, ...tasks.get(id).dependsOn.map(dep => 1 + depth(dep, trail)));
    depths.set(id, value);
    return value;
  };
  graphNodes = new Map();
  const columns = [];
  const states = new Map(current.tasks.map(task => [task.id, task.state]));
  for (const task of current.graph) {
    const lane = depth(task.id);
    const state = states.get(task.id);
    columns[lane] ??= make('div', undefined, 'lane');
    const node = button(undefined, () => setTask(task.id), 'node ' + (tones[state] ?? 'pending'));
    node.append(make('strong', task.id), make('small', label(state)));
    node.setAttribute('aria-pressed', String(task.id === selected));
    if (task.dependsOn.length) node.setAttribute('aria-label', task.id + ', ' + label(state) + ', depends on ' + task.dependsOn.join(', '));
    columns[lane].append(node);
    graphNodes.set(task.id, node);
  }
  byId('graph-columns').replaceChildren(...columns.filter(Boolean));
  byId('graph-meta').textContent = current.graph.length + ' tasks · revision ' + current.revision;
  requestAnimationFrame(drawWires);
}

function facts(rows) {
  const list = make('dl');
  for (const [key, value] of rows) list.append(make('dt', key), make('dd', value ?? '—'));
  return list;
}

async function showLogs(target, id) {
  if (!id) return;
  try {
    const data = await get(endpoint('/attempts/' + id));
    if (!target.isConnected || id !== attempt) return;
    const serialized = JSON.stringify(data);
    if (logSerial === serialized) return;
    logSerial = serialized;
    const entries = [];
    const add = (title, text) => { if (text) entries.push(make('h3', title), make('pre', text)); };
    add('Executor log', data.log);
    add('Worker output', data.worker?.stdout);
    add('Worker diagnostics', data.worker?.stderr);
    for (const check of data.checks ?? []) add(check.id + ' · ' + label(check.status), [check.stdout, check.stderr].filter(Boolean).join('\n'));
    if (!entries.length) entries.push(make('p', data.evidence ? 'No output recorded.' : 'Waiting for worker evidence.', 'secondary'));
    target.replaceChildren(...entries);
  } catch (error) { if (target.isConnected) target.textContent = error.message; }
}

async function openReview(target, task) {
  try {
    const packet = await get(endpoint('/review/' + task));
    if (!target.isConnected) return;
    const body = make('div', undefined, 'details');
    body.append(facts([['Commit', packet.commit], ['Requirements', packet.requirements.join(' · ')]]), make('pre', packet.diff));
    if (packet.receipt) body.append(make('p', label(packet.receipt.verdict) + ' · ' + packet.receipt.reviewer), make('p', packet.receipt.notes));
    else if (packet.previewRedacted) body.append(make('p', 'Preview redacted. Review the original diff through the CLI.'));
    else {
      const nameLabel = make('label', 'Independent reviewer');
      const reviewer = make('input');
      reviewer.maxLength = 128;
      nameLabel.append(reviewer);
      const notesLabel = make('label', 'Review findings');
      const notes = make('textarea');
      notes.maxLength = 4000;
      notesLabel.append(notes);
      const actions = make('div', undefined, 'actions');
      for (const verdict of ['approved','rejected']) {
        actions.append(button(verdict === 'approved' ? 'Approve review' : 'Reject review', async () => {
          if (!reviewer.value.trim() || !notes.value.trim()) { notice('Enter the reviewer and findings.'); return; }
          try {
            await mutate('/review/' + task, { task, commit: packet.commit, packetHash: packet.packetHash,
              reviewer: reviewer.value, notes: notes.value, verdict });
            notice('Review recorded.', true);
            await openReview(target, task);
            scheduleRefresh();
          } catch (error) { notice(error.message); }
        }));
      }
      body.append(nameLabel, notesLabel, actions);
    }
    target.replaceChildren(body);
  } catch (error) { if (target.isConnected) target.textContent = error.message; }
}

function renderInspector() {
  const task = current.graph.find(entry => entry.id === selected);
  const status = current.tasks.find(entry => entry.id === selected);
  const attempts = current.attempts.filter(entry => entry.task === selected);
  if (!attempts.some(entry => entry.id === attempt)) attempt = attempts.at(-1)?.id;
  const active = attempts.find(entry => entry.id === attempt);
  const key = JSON.stringify([task, status, attempts.map(entry => [entry.id, entry.phase]), active, Boolean(current.git?.quality)]);
  const view = byId('inspection');
  if (key === detailKey) {
    const logs = view.querySelector('.logs');
    if (logs) void showLogs(logs, attempt);
    return;
  }
  detailKey = key;
  logSerial = undefined;
  view.replaceChildren();
  if (!task) { view.append(make('p', 'Select a task from the graph.')); return; }
  view.append(make('h3', task.id), make('p', task.goal, 'secondary'), facts([
    ['Status', label(status?.state)], ['Worker', status?.adapter], ['Depends on', task.dependsOn.join(', ') || 'None'],
    ['Time limit', duration(task.timeoutMs)], ...(status?.reason ? [['Reason', label(status.reason)]] : []),
  ]));
  if (attempts.length) {
    const selector = make('select');
    selector.setAttribute('aria-label', 'Attempt');
    for (const entry of attempts) {
      const option = make('option', 'Attempt ' + entry.fence + ' · ' + label(entry.phase));
      option.value = entry.id;
      selector.append(option);
    }
    selector.value = attempt;
    selector.addEventListener('change', () => { attempt = selector.value; renderInspector(); });
    view.append(selector);
    if (active) {
      view.append(facts([['Duration', duration(active.durationMs)], ['Queue wait', duration(active.queueWaitMs)],
        ...(active.profile ? [['Login profile', active.profile], ['Account verified', active.authentication?.after ? 'Before and after' : 'Pending']] : []),
        ...(active.leaseExpiresAt ? [['Heartbeat', active.heartbeatAt ? timestamp(active.heartbeatAt) : 'Waiting'],
          ['Lease expires', timestamp(active.leaseExpiresAt)]] : []),
        ['Evidence', active.evidence ? (active.evidence.verified ? 'Hash verified' : 'Unverified') : 'Pending'],
        ['Checks', active.checks?.map(check => check.id + ' · ' + label(check.status)).join(', ')],
        ...(active.inference ? [['Model', active.inference.model], ['Memory budget', active.inference.budgetMiB + ' MiB']] : []),
      ]));
      const logDetails = make('details');
      const logs = make('div', undefined, 'details logs');
      logDetails.append(make('summary', 'Technical logs'), logs);
      view.append(logDetails);
      void showLogs(logs, active.id);
    }
  }
  if (current.git?.quality && status?.state === 'passed') {
    const review = make('div', undefined, 'details');
    view.append(button('Inspect diff & review', () => void openReview(review, task.id)), review);
  }
}

function renderApproval() {
  const section = byId('approvals');
  section.hidden = !current.git;
  if (!current.git) return;
  const data = current.git;
  const key = JSON.stringify([data, current.tasks]);
  if (key === approvalKey) return;
  approvalKey = key;
  const target = byId('approval-content');
  target.replaceChildren(facts([['Branch', data.branch], ['Base', data.base], ['Verified commit', data.candidate], ['Published commit', data.published]]));
  target.prepend(make('p', data.published
    ? 'Your verified result is published in this run’s private repository. Your original checkout has not changed.'
    : 'Review each completed task, then approve the exact verified result. Publication creates a private branch; it does not change your checkout.'));
  if (data.candidate) {
    const output = make('div', undefined, 'details');
    target.append(button('Inspect integration evidence', async () => {
      try {
        const evidence = await get(endpoint('/gate'));
        if (!output.isConnected) return;
        output.replaceChildren(facts([['SHA-256', evidence.hash], ...evidence.stages.map(stage => [
          label(stage.id), label(stage.status) + ' · ' + stage.passed + '/' + stage.tests + ' passed · ' + duration(stage.durationMs),
        ])]));
      } catch (error) { if (output.isConnected) output.textContent = error.message; }
    }), output);
  }
  for (const step of data.steps) {
    if (step.conflict) target.append(make('pre', step.conflict));
  }
  if (data.approval && !data.cancelled && !data.staleBase) {
    const controls = make('div', undefined, 'actions');
    controls.append(button('Approve private publication', () => void control('approve', { commit: data.approval.commit }), 'primary'),
      button('Reject publication', () => void control('reject', { commit: data.approval.commit }), 'danger'));
    target.append(controls);
  }
  if (data.decisions.length) target.append(make('p', data.decisions.map(item => label(item.decision) + ' ' + short(item.commit)).join(' · '), 'secondary'));
  if (data.quality && !data.candidate) {
    const reviews = make('div', undefined, 'actions');
    for (const task of current.tasks.filter(item => item.state === 'passed')) reviews.append(button('Review ' + task.id, () => {
      setTask(task.id);
      byId('inspection').querySelector('button')?.click();
    }));
    if (reviews.childNodes.length) target.append(reviews);
  }
}

function render() {
  byId('workspace').hidden = false;
  byId('controls').hidden = false;
  byId('empty').hidden = true;
  byId('run-meta').textContent = short(run) + ' / ' + runState(current) + ' / ' + (current.localOnly ? 'Local only' : 'Policy routing');
  const terminal = current.git?.published || current.git?.cancelled || current.cancelledAt !== null ||
    current.git?.verdict === 'failed' || current.git?.steps.some(step => step.conflict) ||
    ['failed','unresolved','cancelled'].includes(current.state) || (!current.git && current.state === 'passed');
  const waiting = current.pausedAt !== null;
  const moving = current.coordinator || current.state === 'running';
  for (const control of byId('controls').querySelectorAll('button')) {
    const action = control.dataset.action;
    control.disabled = Boolean(controlBusy || terminal || (action === 'start' && (waiting || moving)) ||
      (action === 'pause' && (waiting || current.state === 'passed')) ||
      (action === 'resume' && !waiting && current.state !== 'blocked'));
  }
  const values = [['State', runState(current)], ['Verified tasks', current.summary.passed + ' / ' + current.summary.tasks],
    ['Ready queue', String(current.queueDepth)], ['Reserved resources', String(current.reservations.length)]];
  byId('summary').replaceChildren(...values.map(([title, value]) => {
    const metric = make('div', undefined, 'metric');
    metric.append(make('span', title), make('strong', value));
    return metric;
  }));
  if (!current.graph.some(item => item.id === selected)) selected = current.graph[0]?.id;
  renderOverview();
  renderGraph();
  renderInspector();
  renderApproval();
  const activeHistory = byId('runs').querySelector('[aria-current="true"] small');
  if (activeHistory) activeHistory.textContent = runState(current);
}

function renderOverview() {
  const passed = current.summary.passed, total = current.summary.tasks;
  byId('task-progress').max = Math.max(1, total);
  byId('task-progress').value = passed;
  byId('progress-caption').textContent = passed + ' of ' + total + ' tasks independently verified';
  let title = 'Ready when you are', guidance = 'Choose Start work to begin the approved plan. You can pause new tasks or cancel unfinished work.';
  if (current.coordinator) { title = 'Work is in progress'; guidance = 'Follow each task below. You can close this window and reopen the run later.'; }
  if (current.state === 'blocked') { title = 'An account or provider needs attention'; guidance = 'Open a blocked task for its reason. Check the selected account in Home, then choose Resume.'; }
  if (current.pausedAt !== null) { title = 'New tasks are paused'; guidance = 'Already running work may finish. Choose Resume when you are ready.'; }
  if (current.git?.quality && passed && !current.git.candidate && !current.coordinator) {
    title = 'Review the completed changes'; guidance = 'Open a completed task, inspect its diff, and record an independent reviewer’s findings. Then choose Start work to continue integration.';
  }
  if (current.git?.approval) { title = 'Your verified result needs approval'; guidance = 'Inspect integration evidence below. Approve private publication, then choose Start work to finish.'; }
  if (current.git?.published || (!current.git && current.state === 'passed')) { title = 'Work verified'; guidance = current.git ? 'The result is published in a private branch. Your original checkout stays untouched. Back up the run from Home.' : 'Every task passed its independent checks. You can back up this run from Home.'; }
  if (current.git?.staleBase) { title = 'Your project changed since planning'; guidance = 'Create a fresh task from Home using the latest commit. This run cannot publish against a changed base.'; }
  if (['failed','unresolved'].includes(current.state) || current.git?.verdict === 'failed' || current.git?.steps.some(step => step.conflict)) {
    title = 'Work needs attention'; guidance = 'Inspect the failed task or integration evidence below. Fix the request or checks and create a new plan; failed work cannot publish.';
  }
  if (current.git?.cancelled || current.cancelledAt !== null) { title = 'Run cancelled'; guidance = 'Unfinished work is fenced. Accepted evidence remains available; start a new task from Home.'; }
  byId('next-title').textContent = title; byId('next-action').textContent = guidance;
  const key = JSON.stringify([current.tasks, current.graph]);
  if (key !== taskListKey) {
    taskListKey = key;
    byId('task-list').replaceChildren(...current.graph.map(task => {
      const state = current.tasks.find(row => row.id === task.id);
      const row = button(undefined, () => { setTask(task.id); byId('inspection').scrollIntoView({ block: 'nearest' }); }, 'task-row');
      row.dataset.task = task.id;
      row.append(make('strong', task.goal || task.id), make('span', label(state?.state), tones[state?.state] || 'pending'));
      return row;
    }));
  }
  for (const row of byId('task-list').children) row.setAttribute('aria-pressed', String(row.dataset.task === selected));
}

function drawEvents() {
  byId('event-cursor').textContent = last ? 'Through event ' + last : '';
  const list = byId('event-list');
  if (!eventRows.length) { list.replaceChildren(make('p', 'Waiting for journal events.', 'secondary event-empty')); return; }
  list.replaceChildren(...eventRows.map(event => {
    const row = make('div', undefined, 'event');
    row.append(make('time', timestamp(event.at), 'event-time'), make('strong', event.kind.replace('.', ' / ')),
      make('span', event.task_id ?? 'Run'), make('span', event.detail?.reason ? label(event.detail.reason) : short(event.attempt_id), 'secondary'));
    return row;
  }));
}

function scheduleRefresh() {
  if (scheduled) return;
  const expected = generation;
  scheduled = setTimeout(() => { scheduled = undefined; if (expected === generation) void refresh(); }, 120);
}

async function refresh() {
  if (!run) return;
  if (fetching) { refreshAgain = true; return; }
  const expected = generation;
  fetching = true;
  try {
    const data = await get(endpoint());
    if (expected === generation) { current = data; render(); }
  } catch (error) { if (expected === generation) notice(error.message); }
  finally {
    fetching = false;
    if (refreshAgain) { refreshAgain = false; scheduleRefresh(); }
  }
}

function openRun(id) {
  generation++;
  source?.close();
  clearTimeout(scheduled);
  scheduled = undefined;
  current = selected = attempt = graphKey = detailKey = approvalKey = taskListKey = undefined;
  run = id;
  last = 0;
  eventRows = [];
  byId('workspace').hidden = true;
  byId('controls').hidden = true;
  byId('run-meta').textContent = short(run);
  notice();
  drawHistory();
  drawEvents();
  void refresh();
  const expected = generation;
  source = new EventSource(endpoint('/events?after=0'));
  source.onopen = () => { if (expected === generation) byId('connection').textContent = 'Live on localhost'; };
  source.onerror = () => { if (expected === generation) byId('connection').textContent = 'Reconnecting'; };
  source.addEventListener('journal', message => {
    if (expected !== generation) return;
    const event = JSON.parse(message.data);
    if (event.sequence <= last) return;
    last = event.sequence;
    eventRows.unshift(event);
    if (eventRows.length > 60) eventRows.pop();
    drawEvents();
    scheduleRefresh();
  });
  source.addEventListener('refresh', () => { if (expected === generation) scheduleRefresh(); });
}

async function control(action, data) {
  if (controlBusy) return;
  const expected = generation;
  controlBusy = true;
  render();
  try {
    if (action === 'cancel' && (!await window.rivyttConfirm('Cancel this run and fence unfinished work?') || expected !== generation)) return;
    const result = await mutate('/control/' + action, data);
    const messages = { start: 'Run requested.', pause: 'New tasks paused.', resume: 'Resume requested.',
      cancel: 'Cancellation requested.', approve: 'Publication approval recorded.', reject: 'Publication rejected.' };
    if (expected === generation) notice(result.changed === false ? 'Run was already in that state.' : messages[action], true);
  } catch (error) { if (expected === generation) notice(error.message); }
  finally { controlBusy = false; scheduleRefresh(); }
}

byId('controls').addEventListener('click', event => {
  if (event.target instanceof HTMLButtonElement && event.target.dataset.action) void control(event.target.dataset.action);
});
byId('older').addEventListener('click', () => { void loadHistory(true).catch(error => notice(error.message)); });
new ResizeObserver(drawWires).observe(byId('graph-track'));
document.querySelector('.graph').addEventListener('toggle', drawWires);
if (window.rivyttDesktop?.home) {
  byId('desktop-home').hidden = false;
  byId('desktop-home').onclick = () => { void window.rivyttDesktop.home(); };
}
window.addEventListener('pagehide', () => source?.close());
window.addEventListener('pageshow', event => { if (event.persisted && run) openRun(run); });

try {
  session = await get('/api/session');
  await loadHistory();
  if (history.length) openRun(history[0].id);
  else {
    byId('empty').hidden = false;
    byId('empty').textContent = 'No runs yet. Submit a plan to the selected database, then reload this page.';
    byId('connection').textContent = 'Connected to localhost';
  }
} catch (error) {
  byId('connection').textContent = 'Disconnected';
  notice(error.message);
}
