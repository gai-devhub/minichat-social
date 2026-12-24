const { app, BrowserWindow, ipcMain, nativeImage, session, shell } = require('electron');
const fs = require('node:fs');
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

  ipcMain.handle('minichat:set-app-icon', async (_event, iconId) => {
    try {
      const safeId = String(iconId || 'classic').replace(/[^a-z0-9_]/gi, '');
      const candidates = [
        path.join(__dirname, '..', 'dist', 'images', 'icons', `${safeId}.png`),
        path.join(__dirname, '..', 'public', 'images', 'icons', `${safeId}.png`),
      ];
      const match = candidates.find((p) => fs.existsSync(p));
      if (!match) return false;
      const img = nativeImage.createFromPath(match);
      if (img.isEmpty()) return false;
      if (process.platform === 'darwin' && app.dock) {
        app.dock.setIcon(img);
      }
      BrowserWindow.getAllWindows().forEach((win) => {
        if (process.platform !== 'darwin') win.setIcon(img);
      });
      return true;
    } catch {
      return false;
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