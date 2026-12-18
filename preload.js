'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // mapping state relay
  pushState: (s) => ipcRenderer.send('state:push', s),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  outputReady: () => ipcRenderer.send('output:ready'),

  // displays / output window
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  openOutput: (displayId) => ipcRenderer.invoke('output:open', displayId),
  closeOutput: () => ipcRenderer.invoke('output:close'),
  outputStatus: () => ipcRenderer.invoke('output:status'),
  onOutputStatus: (cb) => ipcRenderer.on('output:status', (_e, s) => cb(s)),
  onDisplaysChanged: (cb) => ipcRenderer.on('displays:changed', (_e, d) => cb(d)),

  // files
  saveProject: (data, filePath) => ipcRenderer.invoke('project:save', data, filePath),
  openProject: () => ipcRenderer.invoke('project:open'),
  pickMedia: (kind) => ipcRenderer.invoke('media:pick', kind),
  pickPhotoFolder: () => ipcRenderer.invoke('media:pickFolder'),
  scanPhotoFolder: (folder) => ipcRenderer.invoke('media:scanFolder', folder),

  // projector control
  adb: (method, ...args) => ipcRenderer.invoke('adb', method, ...args),
});
