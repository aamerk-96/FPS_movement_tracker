const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');
const { uIOhook, UiohookKey } = require('uiohook-napi');

let mainWindow = null;

function createWindow() {
    const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize;
    const winW = 800;
    const winH = 200;

    mainWindow = new BrowserWindow({
        width: winW,
        height: winH,
        x: Math.floor((screenW - winW) / 2),
        y: screenH - winH - 20,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: true,
        skipTaskbar: false,
        hasShadow: false,
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    mainWindow.setAlwaysOnTop(true, 'screen-saver');

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function setupInputHooks() {
    uIOhook.on('keydown', (e) => {
        if (!mainWindow) return;
        if (e.keycode === UiohookKey.A) {
            mainWindow.webContents.send('input-event', { key: 'A', type: 'keydown', time: Date.now() });
        } else if (e.keycode === UiohookKey.D) {
            mainWindow.webContents.send('input-event', { key: 'D', type: 'keydown', time: Date.now() });
        }
    });

    uIOhook.on('keyup', (e) => {
        if (!mainWindow) return;
        if (e.keycode === UiohookKey.A) {
            mainWindow.webContents.send('input-event', { key: 'A', type: 'keyup', time: Date.now() });
        } else if (e.keycode === UiohookKey.D) {
            mainWindow.webContents.send('input-event', { key: 'D', type: 'keyup', time: Date.now() });
        }
    });

    uIOhook.on('mousedown', (e) => {
        if (!mainWindow) return;
        mainWindow.webContents.send('input-event', { type: 'click', button: e.button, time: Date.now() });
    });

    uIOhook.start();
}

app.on('ready', () => {
    createWindow();
    setupInputHooks();
});

app.on('window-all-closed', () => {
    uIOhook.stop();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (mainWindow === null) {
        createWindow();
    }
});

ipcMain.on('window-close', () => {
    uIOhook.stop();
    app.quit();
});

ipcMain.on('window-minimize', () => {
    if (mainWindow) mainWindow.minimize();
});