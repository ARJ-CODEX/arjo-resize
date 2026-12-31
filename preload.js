'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('appApi', {
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  saveBatch: (files) => ipcRenderer.invoke('resize:save-batch', files),
});
