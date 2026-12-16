const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('http');
const path = require('path');

const REDIRECT_PORT = 8888;
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360,
    backgroundColor: '#000000',
    titleBarStyle: 'hiddenInset',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// Spotify OAuth (PKCE): open the system browser, catch the redirect on 127.0.0.1.
ipcMain.handle('spotify-auth', (_e, authUrl) => new Promise((resolve, reject) => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${REDIRECT_PORT}`);
    if (url.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<body style="background:#000;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh"><h2>' +
      (code ? 'Connected. You can close this tab.' : 'Spotify login failed.') + '</h2></body>');
    server.close();
    code ? resolve(code) : reject(new Error(error || 'no code'));
  });
  server.on('error', reject);
  server.listen(REDIRECT_PORT, '127.0.0.1', () => shell.openExternal(authUrl));
  setTimeout(() => { try { server.close(); } catch {} reject(new Error('timeout')); }, 180000);
}));

ipcMain.handle('toggle-fullscreen', () => { win.setFullScreen(!win.isFullScreen()); });
ipcMain.handle('toggle-on-top', () => { const v = !win.isAlwaysOnTop(); win.setAlwaysOnTop(v, 'floating'); return v; });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
