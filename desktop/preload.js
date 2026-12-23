'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('churchNative', {
  isElectron: true,
  windowControl: (action) => ipcRenderer.invoke('gm:window-control', action),
  openExternal: (url) => ipcRenderer.invoke('gm:open-external', url),
  openOutput: (role) => ipcRenderer.invoke('gm:open-output', role),
  listDisplays: () => ipcRenderer.invoke('gm:list-displays'),
  getRecordingsDir: () => ipcRenderer.invoke('gm:get-recordings-dir'),
  oauthConnect: (platform) => ipcRenderer.invoke('gm:oauth-connect', platform),
  oauthDisconnect: (platform) => ipcRenderer.invoke('gm:oauth-disconnect', platform),
  getOAuthStatus: () => ipcRenderer.invoke('gm:oauth-status'),
  startMultistream: (cfg) => ipcRenderer.invoke('gm:start-multistream', cfg),
  stopMultistream: () => ipcRenderer.invoke('gm:stop-multistream')
});
