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
  oauthSaveClientId: (platform, clientId) => ipcRenderer.invoke('gm:oauth-save-client-id', platform, clientId),
  oauthDisconnect: (platform) => ipcRenderer.invoke('gm:oauth-disconnect', platform),
  getOAuthStatus: () => ipcRenderer.invoke('gm:oauth-status'),
  startMultistream: (cfg) => ipcRenderer.invoke('gm:start-multistream', cfg),
  stopMultistream: () => ipcRenderer.invoke('gm:stop-multistream'),
  getAppVersion: () => ipcRenderer.invoke('gm:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('gm:update-check'),
  downloadUpdate: () => ipcRenderer.invoke('gm:update-download'),
  installUpdate: () => ipcRenderer.invoke('gm:update-install'),
  getUpdateState: () => ipcRenderer.invoke('gm:update-state'),
  onUpdateStatus: (cb) => {
    const handler = (_ev, payload) => { try { cb(payload); } catch (e) {} };
    ipcRenderer.on('gm:update-status', handler);
    return () => ipcRenderer.removeListener('gm:update-status', handler);
  }
});
