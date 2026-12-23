const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
module.exports = class RunStore {
  constructor(file) {
    this.file = file;
    try { this.rows = JSON.parse(readFileSync(file, 'utf8')).filter(row => ['db', 'state'].includes(row.kind)
      && typeof row.id === 'string' && typeof row.path === 'string' && typeof row.title === 'string').slice(0, 40); }
    catch { this.rows = []; }
  }
  remember(kind, path, title) {
    const existing = this.rows.find(row => row.kind === kind && row.path === path);
    const row = { id: existing?.id ?? randomUUID(), kind, path,
      title: (title || existing?.title || (kind === 'state' ? 'Project run' : 'Scheduled work')).slice(0, 160), updatedAt: Date.now() };
    this.rows = [row, ...this.rows.filter(item => item.id !== row.id)].slice(0, 40);
    writeFileSync(this.file + '.tmp', JSON.stringify(this.rows, null, 2));
    renameSync(this.file + '.tmp', this.file);
    return row;
  }
  list() { return this.rows.map(({ id, kind, title, updatedAt }) => ({ id, kind, title, updatedAt })); }
  get(id) { const row = this.rows.find(row => row.id === id); if (!row) throw new Error('This run is no longer in history'); return row; }
};
