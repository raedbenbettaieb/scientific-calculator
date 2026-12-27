const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  ready: (scale) => ipcRenderer.invoke('ready', scale),
  zoom: (step) => ipcRenderer.invoke('zoom', step),
  pin: () => ipcRenderer.invoke('pin'),
  minimize: () => ipcRenderer.send('minimize'),
  close: () => ipcRenderer.send('close'),
  copy: (text) => ipcRenderer.send('copy', text),
});
