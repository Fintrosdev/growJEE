const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gj', {
  getStore: () => ipcRenderer.invoke('store:get'),
  updateSettings: patch => ipcRenderer.invoke('settings:update', patch),

  addSite: domain => ipcRenderer.invoke('sites:add', domain),
  removeSite: domain => ipcRenderer.invoke('sites:remove', domain),
  toggleSite: domain => ipcRenderer.invoke('sites:toggle', domain),

  addApp: name => ipcRenderer.invoke('apps:add', name),
  removeApp: name => ipcRenderer.invoke('apps:remove', name),
  toggleApp: name => ipcRenderer.invoke('apps:toggle', name),

  addExtraSite: domain => ipcRenderer.invoke('focusExtra:addSite', domain),
  removeExtraSite: domain => ipcRenderer.invoke('focusExtra:removeSite', domain),
  addExtraApp: name => ipcRenderer.invoke('focusExtra:addApp', name),
  removeExtraApp: name => ipcRenderer.invoke('focusExtra:removeApp', name),

  focusStart: (minutes, meta) => ipcRenderer.invoke('focus:start', minutes, meta),
  cloudStatus: () => ipcRenderer.invoke('cloud:status'),
  cloudSignIn: (e, p) => ipcRenderer.invoke('cloud:signIn', e, p),
  cloudSignOut: () => ipcRenderer.invoke('cloud:signOut'),
  cloudSync: () => ipcRenderer.invoke('cloud:sync'),
  onFocusEnded: cb => ipcRenderer.on('focus-ended', (e, r) => cb(r)),
  focusStop: () => ipcRenderer.invoke('focus:stop'),
  focusStatus: () => ipcRenderer.invoke('focus:status'),
  focusSessions: () => ipcRenderer.invoke('focus:sessions'),

  screenTimeToday: () => ipcRenderer.invoke('screentime:today'),
  screenTimeRange: days => ipcRenderer.invoke('screentime:range', days),

  hostsOk: () => ipcRenderer.invoke('system:hostsOk'),
  openExternal: url => ipcRenderer.invoke('shell:openExternal', url),

  onAppBlocked: cb => ipcRenderer.on('app-blocked', (e, name) => cb(name)),
});
