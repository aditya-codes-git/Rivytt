import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8');
const channel = 'desktop:conversation-changed';

function loadPreload() {
  const ipcRenderer = new EventEmitter();
  const events = new Map(), reports = [];
  ipcRenderer.send = (channel, input) => reports.push({ channel, input });
  const mainWorld = { addEventListener: (name, callback) => events.set(name, callback) };
  const contextBridge = {
    executeInMainWorld({ func }) { runInNewContext('(' + func.toString() + ')()', { window: mainWorld }); },
    exposeInMainWorld(name, value) {
      assert.equal(name, 'rivyttDesktop');
      this.api = value;
      mainWorld[name] = value;
    },
  };
  runInNewContext(source, {
    require(name) {
      assert.equal(name, 'electron');
      return { contextBridge, ipcRenderer };
    },
  });
  return { ipcRenderer, subscribe: contextBridge.api.onConversationChanged, events, reports };
}

test('preload replays distinct early invalidations and keeps live subscriptions independent', () => {
  const { ipcRenderer, subscribe } = loadPreload();
  const notify = id => ipcRenderer.emit(channel, { sender: 'private' }, id);
  notify('first');
  notify({ id: 'ignored' });
  notify('second');
  notify('first');

  const primary = [], secondary = [];
  const unsubscribePrimary = subscribe((...args) => primary.push(args));
  const unsubscribeSecondary = subscribe(id => secondary.push(id));
  assert.deepEqual(primary, [['second'], ['first']]);
  assert.deepEqual(secondary, []);
  assert.equal(ipcRenderer.listenerCount(channel), 1);

  notify('live');
  unsubscribePrimary();
  notify('secondary-only');
  unsubscribeSecondary();
  notify('remount');
  const unsubscribeRemount = subscribe((...args) => primary.push(args));
  unsubscribeRemount();
  assert.deepEqual(primary, [['second'], ['first'], ['live'], ['remount']]);
  assert.deepEqual(secondary, ['live', 'secondary-only']);
});

test('preload retains only the newest 128 distinct invalidations while detached', () => {
  const { ipcRenderer, subscribe } = loadPreload();
  for (let id = 0; id < 130; id++) ipcRenderer.emit(channel, {}, String(id));
  ipcRenderer.emit(channel, {}, '3');
  ipcRenderer.emit(channel, {}, '130');

  const replayed = [];
  const unsubscribe = subscribe(id => replayed.push(id));
  unsubscribe();
  assert.deepEqual(replayed, [...Array.from({ length: 126 }, (_, id) => String(id + 4)), '3', '130']);
});

test('main-world capture excludes exception text, expected errors and aborts and caps floods', () => {
  const { events, reports } = loadPreload();
  events.get('error')({ error: { name: 'AbortError' } });
  events.get('error')({ error: { expected: true } });
  assert.equal(reports.length, 0);
  events.get('unhandledrejection')({ reason: { name: 'TypeError', message: 'SECRET C:/private https://private.invalid' } });
  assert.equal(reports[0].input.type, 'TypeError');
  assert.equal(reports[0].input.kind, 'rejection');
  assert.doesNotMatch(JSON.stringify(reports), /SECRET|private/);
  for (let index = 0; index < 300; index++) events.get('error')({ error: new Error('same') });
  assert.equal(reports.length, 200);
});
