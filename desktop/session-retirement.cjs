// Account replacement cannot dispatch until the old session helpers have exited.
module.exports = async function retireSessionHosts(hosts, sessionId, keepKey, timeoutMs = 3000) {
  for (const [key, entry] of hosts) {
    if (entry.sessionId !== sessionId || key === keepKey && !entry.retiring && entry.child.connected && entry.child.exitCode === null) continue;
    clearTimeout(entry.timer);
    const child = entry.child;
    if (child.exitCode === null) await new Promise((resolve, reject) => {
      const finish = error => {
        clearTimeout(timer); child.removeListener('exit', exited); child.removeListener('message', received);
        error ? reject(error) : resolve();
      };
      const exited = () => finish();
      const received = message => {
        if (message?.retired && message.quarantined) finish(Object.assign(new Error('Previous account shutdown could not be confirmed. Restart Rivytt.'), { quarantined: true }));
      };
      const timer = setTimeout(() => finish(Object.assign(new Error('Previous account shutdown could not be confirmed. Restart Rivytt.'), { quarantined: true })), timeoutMs);
      child.once('exit', exited);
      child.on('message', received);
      if (child.connected) child.send({ control: 'close' }, () => {});
    });
    hosts.delete(key);
  }
};
