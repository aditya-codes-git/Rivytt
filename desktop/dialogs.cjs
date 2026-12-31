const {randomUUID} = require('node:crypto');

module.exports = function createDialogs({send, accepts}) {
  const pending = [];
  const publish = () => send(pending[0]?.prompt ?? null);
  function settle(entry, response) {
    pending.splice(pending.indexOf(entry), 1);
    entry.resolve({response});
  }
  return {
    request(options) {
      const {message, detail, buttons = ['OK'], cancelId = buttons.length - 1, danger = false, priority = false} = options;
      if (!accepts() || pending.length >= 16) return Promise.resolve({response:cancelId});
      return new Promise(resolve => {
        const entry = {resolve, prompt:{id:randomUUID(), message, detail, buttons, cancelId, danger}};
        if (priority) pending.unshift(entry);
        else pending.push(entry);
        publish();
      });
    },
    publish,
    respond(input) {
      const entry = pending[0];
      if (!entry || input?.id !== entry.prompt.id || !Number.isInteger(input.response) ||
          input.response < 0 || input.response >= entry.prompt.buttons.length) return;
      settle(entry, input.response);
      publish();
    },
    cancel() {
      for (const entry of pending.splice(0)) entry.resolve({response:entry.prompt.cancelId});
      publish();
    },
    get pending() { return pending.length > 0; }
  };
};
