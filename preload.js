const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  getDrives: () => ipcRenderer.invoke('get-drives'),
  scanPath: (path) => ipcRenderer.invoke('scan-path', path),
  selectFolder: () => ipcRenderer.invoke('select-folder')
});
