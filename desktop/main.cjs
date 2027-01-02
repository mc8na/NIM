const { app, BrowserWindow, protocol, session } = require('electron');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

app.setName('NIM');
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ...['app', 'game', 'cpu', 'storage', 'scores', 'daily', 'puzzles', 'puzzle-storage', 'share', 'settings', 'i18n'].map(name => [`/${name}.mjs`, [`${name}.mjs`, 'text/javascript']]),
  ['/manifest.json', ['manifest.json', 'application/manifest+json']],
  ['/icons/icon-192.png', ['icons/icon-192.png', 'image/png']],
  ['/icons/icon-512.png', ['icons/icon-512.png', 'image/png']]
]);
const origin = 'app://nim';

function createWindow() {
  const window = new BrowserWindow({
    title: 'NIM',
    width: 800,
    height: 850,
    minWidth: 320,
    minHeight: 480,
    icon: path.join(__dirname, '../web/icons/icon-512.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== `${origin}/` && url !== `${origin}/index.html`) event.preventDefault();
  });
  window.loadURL(`${origin}/`);
}

app.whenReady().then(() => {
  const currentSession = session.defaultSession;
  currentSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  currentSession.setPermissionCheckHandler(() => false);
  currentSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !details.url.startsWith(`${origin}/`) });
  });
  protocol.handle('app', async request => {
    const url = new URL(request.url);
    const asset = url.host === 'nim' && !url.search ? assets.get(url.pathname) : null;
    if (!asset || request.method !== 'GET') return new Response('Not found', { status: 404 });
    try {
      const body = await readFile(path.join(__dirname, '../web', asset[0]));
      return new Response(body, {
        headers: {
          'Content-Type': asset[1],
          'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; connect-src 'none'; frame-src 'none'"
        }
      });
    } catch {
      return new Response('Not found', { status: 404 });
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
