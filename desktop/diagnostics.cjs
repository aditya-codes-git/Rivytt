const { appendFileSync, readFileSync, lstatSync, mkdirSync, statSync, renameSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');

// Persist only enumerated metadata. Error messages, stacks, URLs and paths never enter the log.
const lifecycleEvents = new Set(['shell-start', 'shell-ready', 'renderer-ready', 'renderer-gone', 'renderer-unresponsive', 'core-crash', 'core-paused', 'shell-quit']);
const errorTypes = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'EvalError', 'Unknown']);

module.exports = function createDiagnostics(directory, { enabled = true, now = Date.now, maxBytes = 256 * 1024 } = {}) {
  const file = join(directory, 'desktop-lifecycle.jsonl');
  const session = randomUUID();
  const fingerprints = new Map();
  let day = -1, count = 0;

  function write(event, fields = {}) {
    if (!enabled) return false;
    try {
      mkdirSync(directory, { recursive: true });
      const line = JSON.stringify({ version: 1, at: now(), session, event, ...fields }) + '\n';
      let bytes = 0;
      try { bytes = statSync(file).size; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (bytes + Buffer.byteLength(line) > maxBytes) {
        rmSync(file + '.1', { force: true });
        renameSync(file, file + '.1');
      }
      appendFileSync(file, line, { mode: 0o600 });
      return true;
    } catch {
      // Diagnostics must never prevent startup, recovery or shutdown on a full/unwritable disk.
      return false;
    }
  }

  return {
    summary(){
      const counts=Object.fromEntries([...lifecycleEvents,'renderer-error'].map(name=>[name,0]));
      const stat=lstatSync(file,{throwIfNoEntry:false});
      if(enabled&&stat?.isFile()&&stat.nlink===1&&stat.size<=maxBytes){
        for(const line of readFileSync(file,'utf8').split('\n')){
          try{
            const {event}=JSON.parse(line);
            if(typeof event==='string'&&Object.hasOwn(counts,event))counts[event]++;
          }catch{/* A truncated record carries no diagnostic value. */}
        }
      }
      return {version:1,enabled,counts};
    },
    lifecycle(event) { return lifecycleEvents.has(event) && write(event); },
    renderer(input) {
      if (!enabled || !input || typeof input !== 'object') return false;
      const { kind, type, fingerprint } = input;
      if (!['error', 'rejection'].includes(kind) || !errorTypes.has(type) || typeof fingerprint !== 'string' || !/^[a-f0-9]{8}$/.test(fingerprint)) return false;
      const time = now(), currentDay = Math.floor(time / 86400000);
      if (day !== currentDay) { day = currentDay; count = 0; fingerprints.clear(); }
      if (count >= 200) return false;
      const key = kind + ':' + type + ':' + fingerprint;
      let entry = fingerprints.get(key);
      if (!entry) {
        if (fingerprints.size >= 128) return false;
        entry = { minute: Math.floor(time / 60000), minuteCount: 0, total: 0 };
        fingerprints.set(key, entry);
      }
      const minute = Math.floor(time / 60000);
      if (entry.minute !== minute) { entry.minute = minute; entry.minuteCount = 0; }
      if (entry.minuteCount >= 5 || entry.total >= 20) return false;
      entry.minuteCount++; entry.total++; count++;
      return write('renderer-error', { kind, type, fingerprint });
    },
  };
};
