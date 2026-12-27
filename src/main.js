const { app, BrowserWindow, Menu, clipboard, ipcMain, screen } = require('electron');
const path = require('node:path');

const WIDTH = 384, HEIGHT = 806; // design size of the page in CSS pixels
const MIN = 0.55, MAX = 1.8;

let win = null;
let scale = 1;

function fitScale() {
  const { height } = screen.getPrimaryDisplay().workAreaSize;
  return Math.min(1.1, (height * 0.94) / HEIGHT);
}
function applyScale(value) {
  scale = Math.max(MIN, Math.min(MAX, Number(value) || fitScale()));
  const old = win.getBounds();
  const width = Math.round(WIDTH * scale), height = Math.round(HEIGHT * scale);
  win.webContents.setZoomFactor(scale);
  win.setBounds({ x: Math.round(old.x + (old.width - width) / 2), y: Math.max(0, Math.round(old.y + (old.height - height) / 2)), width, height });
  return scale;
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: WIDTH, height: HEIGHT, center: true, show: false, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'index.html'));
});
app.on('window-all-closed', () => app.quit());

ipcMain.handle('ready', (_e, saved) => { const s = applyScale(saved || fitScale()); win.show(); return s; });
ipcMain.handle('zoom', (_e, step) => applyScale(step === 0 ? fitScale() : scale * (step > 0 ? 1.08 : 1 / 1.08)));
ipcMain.handle('pin', () => { win.setAlwaysOnTop(!win.isAlwaysOnTop()); return win.isAlwaysOnTop(); });
ipcMain.on('minimize', () => win.minimize());
ipcMain.on('close', () => win.close());
ipcMain.on('copy', (_e, text) => clipboard.writeText(String(text)));
