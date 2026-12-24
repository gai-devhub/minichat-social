const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('minichatDesktop', {
  getCacheSize: () => ipcRenderer.invoke('minichat:get-cache-size'),
  clearCache: () => ipcRenderer.invoke('minichat:clear-cache'),
  setAppIcon: (iconId) => ipcRenderer.invoke('minichat:set-app-icon', iconId),
});
