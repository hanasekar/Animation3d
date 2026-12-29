const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('files', {
  save: (path, doc, glb) => ipcRenderer.invoke('save', path, doc, glb),
  open: path => ipcRenderer.invoke('open', path),
  recent: () => ipcRenderer.invoke('recent')
});
