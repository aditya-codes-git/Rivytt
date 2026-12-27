const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('dictation',{finish:text=>ipcRenderer.send('voice:done',text)});
