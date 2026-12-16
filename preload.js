const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('native', {
  spotifyAuth: (url) => ipcRenderer.invoke('spotify-auth', url),
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  toggleOnTop: () => ipcRenderer.invoke('toggle-on-top')
});
