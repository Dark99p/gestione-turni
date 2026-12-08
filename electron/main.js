const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { checkAndInstallDependencies } = require('./dependencyChecker');

const APPDATA   = process.env.APPDATA || require('os').homedir();
const DATA_PATH = path.join(APPDATA, 'gestione-turni', 'turni.json');
const LOG_PATH  = path.join(APPDATA, 'turni_error.log');
const isDev = !app.isPackaged;

function logError(msg) {
  try { fs.appendFileSync(LOG_PATH, `${new Date().toISOString()} ${msg}\n`); } catch {}
}

process.on('uncaughtException', (err) => { logError(`UNCAUGHT: ${err.stack}`); });
process.on('unhandledRejection', (r) => { logError(`REJECTION: ${r}`); });

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    autoHideMenuBar: true,
    title: 'Gestione Turni',
    icon: path.join(__dirname, '../assets/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.on('did-fail-load', (e, code, desc) => logError(`did-fail-load: ${code} ${desc}`));

  mainWindow.on('close', e => {
    e.preventDefault();
    dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['Chiudi', 'Annulla'],
      defaultId: 1,
      message: "Chiudere l'applicazione?",
      detail: 'I dati sono salvati automaticamente.',
    }).then(({ response }) => {
      if (response === 0) { mainWindow.destroy(); }
    });
  });

  Menu.setApplicationMenu(null);
}

ipcMain.handle('load-data', () => {
  try {
    if (!fs.existsSync(DATA_PATH)) return null;
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
  } catch (err) {
    logError(`load-data: ${err.stack || err}`);
    return null;
  }
});

ipcMain.handle('save-data', (_, data) => {
  try {
    fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
    return true;
  } catch (err) {
    logError(`save-data: ${err.stack || err}`);
    return false;
  }
});

ipcMain.handle('get-data-path', () => DATA_PATH);

ipcMain.handle('export-backup', async (_, data) => {
  const { filePath } = await dialog.showSaveDialog({
    defaultPath: `backup_turni_${new Date().toISOString().slice(0,10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (filePath) fs.writeFileSync(filePath, data);
});

ipcMain.handle('import-backup', async () => {
  const { filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (filePaths && filePaths[0]) return fs.readFileSync(filePaths[0], 'utf-8');
  return null;
});

app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('no-sandbox');

app.whenReady().then(async () => {
  const ok = await checkAndInstallDependencies();
  if (ok) createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
