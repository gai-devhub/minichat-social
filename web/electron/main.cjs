const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const path = require('node:path');

const isDev = !app.isPackaged;

const APP_NAME = 'MiniChat Beta';

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 800,
    minHeight: 700,
    title: APP_NAME,
    backgroundColor: '#15232a',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 12 },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isDev) {
    win.loadURL('http://127.0.0.1:1234');
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 'minichat-call-window') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 400,
          height: 580,
          minWidth: 340,
          minHeight: 460,
          title: 'MiniChat Call',
          backgroundColor: '#121a20',
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 14, y: 14 },
          autoHideMenuBar: true,
          resizable: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.setName(APP_NAME);

app.whenReady().then(() => {
  ipcMain.handle('minichat:get-cache-size', async () => {
    try {
      return await session.defaultSession.getCacheSize();
    } catch {
      return 0;
    }
  });

  ipcMain.handle('minichat:clear-cache', async () => {
    try {
      const before = await session.defaultSession.getCacheSize();
      await session.defaultSession.clearCache();
      return before;
    } catch {
      return 0;
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});