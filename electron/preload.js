const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  loadData:     ()       => ipcRenderer.invoke('load-data'),
  saveData:     (data)   => ipcRenderer.invoke('save-data', data),
  getDataPath:  ()       => ipcRenderer.invoke('get-data-path'),
  exportBackup: (data)   => ipcRenderer.invoke('export-backup', data),
  importBackup: ()       => ipcRenderer.invoke('import-backup'),
  onMenuSave:   (cb) => { ipcRenderer.on('menu-save', cb); return () => ipcRenderer.removeListener('menu-save', cb); },
  onMenuUndo:   (cb) => { ipcRenderer.on('menu-undo', cb); return () => ipcRenderer.removeListener('menu-undo', cb); },
  onMenuRedo:   (cb) => { ipcRenderer.on('menu-redo', cb); return () => ipcRenderer.removeListener('menu-redo', cb); },
});
