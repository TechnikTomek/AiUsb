const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aiusb', {
  list: () => ipcRenderer.invoke('drives:list'),
  models: () => ipcRenderer.invoke('models:list'),
  install: (opts) => ipcRenderer.invoke('install:start', opts),
  cancel: () => ipcRenderer.invoke('install:cancel'),
  open: (p) => ipcRenderer.invoke('app:open', p),
  info: () => ipcRenderer.invoke('app:info'),
  onStep: (cb) => ipcRenderer.on('install:step', (_e, d) => cb(d)),
});
