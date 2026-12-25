const { contextBridge, ipcRenderer } = require('electron');

const pendingConversationChanges = new Set();
const conversationListeners = new Set();
const maxPendingConversationChanges = 128;

ipcRenderer.on('desktop:conversation-changed', (_event, id) => {
  if (typeof id !== 'string') return;
  if (conversationListeners.size) {
    for (const listener of [...conversationListeners]) {
      if (conversationListeners.has(listener)) listener(id);
    }
    return;
  }

  // Each ID invalidates a snapshot. Keep the newest distinct IDs until a listener attaches.
  pendingConversationChanges.delete(id);
  pendingConversationChanges.add(id);
  if (pendingConversationChanges.size > maxPendingConversationChanges) {
    pendingConversationChanges.delete(pendingConversationChanges.values().next().value);
  }
});

contextBridge.exposeInMainWorld('rivyttDesktop', {
  onConversationChanged: callback => {
    if (typeof callback !== 'function') throw new TypeError('Expected a conversation change callback');
    const listener = id => callback(id);
    const pending = [...pendingConversationChanges];
    pendingConversationChanges.clear();
    conversationListeners.add(listener);
    try {
      for (const id of pending) listener(id);
    } catch (error) {
      conversationListeners.delete(listener);
      throw error;
    }
    return () => { conversationListeners.delete(listener); };
  },
  applicationMenu: () => ipcRenderer.invoke('desktop:application-menu'),
  windowTheme: theme => ipcRenderer.invoke('desktop:window-theme', theme),
  workspace: input => ipcRenderer.invoke('desktop:workspace', input),
  advanced: () => ipcRenderer.invoke('desktop:advanced'),
  home: () => ipcRenderer.invoke('desktop:home'),
  recent: () => ipcRenderer.invoke('desktop:recent'),
  openRecent: id => ipcRenderer.invoke('desktop:open-recent', { id }),
  openExisting: () => ipcRenderer.invoke('desktop:open-existing'),
  openDatabase: () => ipcRenderer.invoke('desktop:open-database'),
  readiness: () => ipcRenderer.invoke('desktop:readiness'),
  repositoryInfo: () => ipcRenderer.invoke('desktop:repository-info'),
  renameProfile: (id, name) => ipcRenderer.invoke('desktop:rename-profile', { id, name }),
  verifyProfile: id => ipcRenderer.invoke('desktop:verify-profile', { id }),
  forgetProfile: id => ipcRenderer.invoke('desktop:forget-profile', { id }),
  beginLogin: id => ipcRenderer.invoke('desktop:begin-login', { id }),
  loginStatus: () => ipcRenderer.invoke('desktop:login-status'),
  cancelLogin: () => ipcRenderer.invoke('desktop:cancel-login'),
  loginBrowser: () => ipcRenderer.invoke('desktop:login-browser'),
  backup: id => ipcRenderer.invoke('desktop:backup', { id }),
  exportResult: id => ipcRenderer.invoke('desktop:export', { id }),
  restore: () => ipcRenderer.invoke('desktop:restore'),
  chooseRepository: () => ipcRenderer.invoke('desktop:repository'),
  addProfile: () => ipcRenderer.invoke('desktop:add-profile'),
  profiles: () => ipcRenderer.invoke('desktop:profiles'),
  connectAntigravity: () => ipcRenderer.invoke('desktop:connect-antigravity'),
  beginGoogleLogin: () => ipcRenderer.invoke('desktop:begin-google-login'),
  importProfiles: () => ipcRenderer.invoke('desktop:import-profiles'),
  draft: value => ipcRenderer.invoke('desktop:draft', value),
  submitDraft: () => ipcRenderer.invoke('desktop:submit-draft'),
  choosePolicy: () => ipcRenderer.invoke('desktop:policy'),
  submitSchedule: value => ipcRenderer.invoke('desktop:submit-schedule', value),
});
