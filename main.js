const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, clipboard, powerMonitor, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

let win = null;
let tray = null;
let cursorTimer = null;
let dragTimer = null;
let watcher = null;
let idleTimer = null;
let lastIdleFight = 0;
let hotzones = [];        // interactive rectangles (window-local px) sent by the renderer
let lastInside = null;    // last click-through state, to avoid redundant toggles

const WIN_W = 380;
const WIN_H = 420;

function createWindow() {
  const primary = screen.getPrimaryDisplay();
  const { x, y, width, height } = primary.workArea;

  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    x: x + width - WIN_W - 20,
    y: y + height - WIN_H - 6,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: true,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,   // preload needs Node's fs + the word-list dictionary
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Start click-through; the cursorTimer below turns it off only while the real
  // cursor is inside one of Zoro's hit-boxes, so the desktop stays usable.
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'index.html'));

  // Surface any renderer crash/error to the log so we're never blind again.
  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 2) console.log(`[renderer] ${message} (${source}:${line})`);
  });
  win.webContents.on('render-process-gone', (_e, d) => console.log('[render-gone]', JSON.stringify(d)));
  win.webContents.on('preload-error', (_e, p2, err) => console.log('[preload-error]', p2, err && err.message));

  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    const b = win.getBounds();
    const p = screen.getCursorScreenPoint();
    win.webContents.send('cursor', { x: p.x, y: p.y, win: b });

    // Main-driven click-through: interactive only when the cursor is over a hit-box.
    if (!dragging) {
      const lx = p.x - b.x, ly = p.y - b.y;
      const inside = hotzones.some((z) => lx >= z.x && lx <= z.x + z.w && ly >= z.y && ly <= z.y + z.h);
      if (inside !== lastInside) {
        win.setIgnoreMouseEvents(!inside, { forward: true });
        lastInside = inside;
      }
    }
  }, 40);

  // When the PC has been idle for 30s, Zoro fights King (again every 45s while idle).
  idleTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const idle = powerMonitor.getSystemIdleTime();
    if (idle >= 30 && Date.now() - lastIdleFight > 45000) {
      lastIdleFight = Date.now();
      win.webContents.send('action', 'fight');
    }
  }, 5000);
}

// The renderer reports its interactive rectangles (window-local px); the
// cursorTimer uses them to decide click-through. This is deterministic and
// never depends on the renderer catching forwarded mouse events.
let dragging = false;
ipcMain.on('hotzones', (_e, zones) => { hotzones = Array.isArray(zones) ? zones : []; });

ipcMain.on('drag:start', () => {
  if (!win) return;
  dragging = true;
  win.setIgnoreMouseEvents(false);
  const start = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const offsetX = start.x - b.x;
  const offsetY = start.y - b.y;
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const p = screen.getCursorScreenPoint();
    win.setBounds({
      x: Math.round(p.x - offsetX),
      y: Math.round(p.y - offsetY),
      width: b.width,
      height: b.height,
    });
  }, 8);
});

ipcMain.on('drag:end', () => {
  clearInterval(dragTimer);
  dragTimer = null;
  dragging = false;
  lastInside = null;   // force the cursorTimer to re-evaluate click-through
});

ipcMain.on('context-menu', () => {
  const menu = Menu.buildFromTemplate([
    { label: '⚔  Fight King', click: () => win && win.webContents.send('action', 'fight') },
    { label: '😴  Nap on taskbar', click: () => win && win.webContents.send('action', 'nap') },
    { type: 'separator' },
    { label: 'Hide Zoro', click: () => win && win.hide() },
    { label: 'Quit Zoro', click: () => app.quit() },
  ]);
  menu.popup({ window: win });
});

ipcMain.handle('clipboard:read', () => clipboard.readText());

// Nap: drop the window down onto the taskbar; wake: put it back.
let napBounds = null;
ipcMain.on('nap', () => {
  if (!win) return;
  const d = screen.getDisplayMatching(win.getBounds());
  if (!napBounds) napBounds = win.getBounds();
  const b = win.getBounds();
  win.setBounds({ x: b.x, y: d.bounds.y + d.bounds.height - WIN_H + 4, width: b.width, height: b.height });
});
ipcMain.on('wake', () => {
  if (!win || !napBounds) return;
  win.setBounds(napBounds);
  napBounds = null;
});

// --- Auto-start on Windows login ---
function setAutoStart(enabled) {
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
    args: app.isPackaged ? [] : [path.resolve(__dirname)],
  });
}
function isAutoStart() {
  return app.getLoginItemSettings().openAtLogin;
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Show / Hide', click: () => win && (win.isVisible() ? win.hide() : win.show()) },
    { label: 'Bring to front', click: () => win && win.setAlwaysOnTop(true, 'screen-saver') },
    { label: '⚔  Fight King', click: () => win && win.webContents.send('action', 'fight') },
    { type: 'separator' },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: isAutoStart(),
      click: (item) => { setAutoStart(item.checked); if (tray) tray.setContextMenu(buildTrayMenu()); },
    },
    { type: 'separator' },
    { label: 'Quit Zoro', click: () => app.quit() },
  ]);
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Zoro — writing sensei');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => win && win.show());
}

// Watch which app is in the foreground and tell the renderer when it changes.
function startWatcher() {
  try {
    watcher = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'watch-active.ps1')],
      { windowsHide: true }
    );
    let buf = '';
    watcher.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, '').trim();
        buf = buf.slice(i + 1);
        if (line && win && !win.isDestroyed()) win.webContents.send('foreground', line);
      }
    });
    watcher.on('error', () => {}); // no PowerShell? just skip app-awareness
  } catch (_e) { /* ignore */ }
}

app.whenReady().then(() => {
  createWindow();
  createTray();
  startWatcher();

  // Guaranteed escape hatches — work even if the renderer ever misbehaves.
  globalShortcut.register('CommandOrControl+Alt+Q', () => app.quit());
  globalShortcut.register('CommandOrControl+Alt+Z', () => {
    if (win) win.isVisible() ? win.hide() : win.show();
  });
  globalShortcut.register('CommandOrControl+Alt+Home', () => {
    // Snap Zoro back to the bottom-right corner if he ever ends up off-screen.
    if (!win) return;
    const wa = screen.getPrimaryDisplay().workArea;
    win.setBounds({ x: wa.x + wa.width - WIN_W - 20, y: wa.y + wa.height - WIN_H - 6, width: WIN_W, height: WIN_H });
    win.show();
  });

  // On the packaged app's first run, enable auto-start once; the tray toggle
  // controls it afterwards. (Skipped in dev so it doesn't wire up node_modules.)
  if (app.isPackaged) {
    try {
      const marker = path.join(app.getPath('userData'), '.autostart-set');
      if (!fs.existsSync(marker)) { setAutoStart(true); fs.writeFileSync(marker, '1'); }
    } catch (_e) { /* ignore */ }
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (watcher) { try { watcher.kill(); } catch (_e) {} }
});

app.on('window-all-closed', () => {
  clearInterval(cursorTimer);
  clearInterval(dragTimer);
  clearInterval(idleTimer);
  app.quit();
});
