const { contextBridge, ipcRenderer } = require('electron');

// Fixed operations only: file reads and actions use tracked record IDs, never arbitrary renderer paths.
contextBridge.exposeInMainWorld('artworkDesktop', {
  library: {
    info: () => ipcRenderer.invoke('library:info'),
    openRoot: () => ipcRenderer.invoke('library:open-root'),
    chooseRoot: () => ipcRenderer.invoke('library:choose-root'),
    list: () => ipcRenderer.invoke('library:list'),
    save: entry => ipcRenderer.invoke('library:save', entry),
    readFile: (id, index) => ipcRenderer.invoke('library:read-file', id, index),
    readThumbnail: (id, index) => ipcRenderer.invoke('library:thumbnail', id, index),
    openFolder: id => ipcRenderer.invoke('library:open-folder', id),
    openFile: (id, index) => ipcRenderer.invoke('library:open-file', id, index),
    updateNotes: (id, notes) => ipcRenderer.invoke('library:notes', id, notes),
    remove: id => ipcRenderer.invoke('library:remove', id),
    clear: () => ipcRenderer.invoke('library:clear'),
    relink: id => ipcRenderer.invoke('library:relink', id),
  },
  getStorageInfo: () => ipcRenderer.invoke('desktop:storage-info'),
  openFolder: kind => ipcRenderer.invoke('desktop:open-folder', kind),
  setTheme: theme => ipcRenderer.invoke('desktop:set-theme', theme),
  setLocale: locale => ipcRenderer.invoke('desktop:set-locale', locale),
});
