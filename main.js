'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SMOKE = process.env.ARJO_RESIZE_SMOKE === '1';
const ALLOWED_EXTERNAL = new Set([
  'https://github.com/ARJ-CODEX',
  'https://arj-apps.pages.dev', 'https://arj-apps.pages.dev/',
  'https://arj-donate.pages.dev', 'https://arj-donate.pages.dev/',
]);
let win = null;
const INDEX_URL = require('url').pathToFileURL(path.join(__dirname, 'src', 'index.html')).href;
function fromMainWindow(e) { return win && !win.isDestroyed() && e.sender === win.webContents; }
function atomicWrite(file, data, mode) {
  // Follow a symlinked destination (e.g. dotfiles-managed config) instead of
  // replacing the link itself with a regular file.
  try { if (fs.lstatSync(file).isSymbolicLink()) file = fs.realpathSync(file); } catch (_) {}
  const tmp = file + '.tmp-' + crypto.randomBytes(6).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(tmp, data, mode ? { mode } : undefined);
    fs.renameSync(tmp, file);
  } catch (err) { try { fs.unlinkSync(tmp); } catch (_) {} throw err; }
  if (mode) { try { fs.chmodSync(file, mode); } catch (_) {} }
}
function safeBaseName(name) {
  const base = path.basename(String(name || 'output'));
  return base.replace(/[\\/:*?"<>|\0-\x1f]/g, '_').slice(0, 180) || 'output';
}
function createWindow() {
  win = new BrowserWindow({
    width: 1120, height: 760, minWidth: 460, minHeight: 520,
    title: 'ARJO Resize', backgroundColor: '#14100d',
    icon: path.join(__dirname, 'assets', 'icon-256.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (ALLOWED_EXTERNAL.has(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== INDEX_URL) { e.preventDefault(); if (ALLOWED_EXTERNAL.has(url)) shell.openExternal(url); }
  });
  win.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.on('closed', () => { win = null; });
}
function registerIpc() {
  ipcMain.handle('app:open-external', (e, url) => {
    if (!fromMainWindow(e)) return { ok: false, error: 'Rejected.' };
    if (ALLOWED_EXTERNAL.has(url)) { shell.openExternal(url); return { ok: true }; }
    return { ok: false, error: 'Link not allowed.' };
  });

  ipcMain.handle('resize:save-batch', async (e, files) => {
    if (!fromMainWindow(e)) return { ok: false, error: 'Rejected.' };
    if (!Array.isArray(files) || !files.length || files.length > 200)
      return { ok: false, error: 'Invalid batch.' };
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose output folder', properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    const folder = r.filePaths[0];
    const results = [];
    for (const f of files) {
      try {
        if (!f || typeof f.base64 !== 'string' || !f.base64 ||
            f.base64.length > 90 * 1024 * 1024 ||
            !/^[A-Za-z0-9+/]+={0,2}$/.test(f.base64) || f.base64.length % 4 !== 0)
          throw new Error('Invalid or too-large image data.');
        let name = safeBaseName(f.name);
        let dest = path.join(folder, name);
        for (let n = 2; fs.existsSync(dest); n++) {
          const dot = name.lastIndexOf('.');
          const cand = dot > 0 ? name.slice(0, dot) + ' (' + n + ')' + name.slice(dot) : name + ' (' + n + ')';
          dest = path.join(folder, cand);
          if (n > 999) throw new Error('Too many name collisions.');
        }
        const data = Buffer.from(f.base64, 'base64');
        if (!data.length) throw new Error('Empty image data.');
        atomicWrite(dest, data);
        results.push({ ok: true, path: dest });
      } catch (err) { results.push({ ok: false, error: err.message }); }
    }
    return { ok: true, folder, results };
  });

}
async function runSmoke() {
  const out = { ok: false, checks: [] };
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('load timeout')), 20000);
      win.webContents.once('did-finish-load', () => { clearTimeout(t); resolve(); });
    });
    await new Promise((r) => setTimeout(r, 700));
    out.app = await win.webContents.executeJavaScript(`(async () => {
   const c = document.createElement('canvas'); c.width = 800; c.height = 600;
   const x = c.getContext('2d'); x.fillStyle = '#c41420'; x.fillRect(0, 0, 800, 600);
   x.fillStyle = '#e8b028'; x.fillRect(100, 100, 300, 200);
   const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
   const dt = new DataTransfer();
   dt.items.add(new File([blob], 'smoke-' + 'x'.repeat(120) + '.png', { type: 'image/png' }));
   dt.items.add(new File(['not an image'], 'notes.txt', { type: 'text/plain' }));
   const input = document.querySelector('#fileInput');
   input.files = dt.files;
   input.dispatchEvent(new Event('change'));
   await new Promise((r) => setTimeout(r, 900));
   const cards = document.querySelectorAll('#fileList .card').length;
   const preview = !document.querySelector('#previewPanel').hidden;
   const plan = window.ResizeCore.planBatch([{ name: 'a.png', width: 4000, height: 3000 }],
     { mode: 'maxdim', maxDim: 1600 });
   return { ok: cards === 2 && preview && plan[0].target.width === 1600,
            cards, preview, summary: document.querySelector('#summary').textContent };
 })()`);
    const drawer = await win.webContents.executeJavaScript(`(() => {
      document.querySelector('#menuBtn').click();
      const d = document.querySelector('#drawer');
      const r = d.querySelector('.arj-menu-foot').getBoundingClientRect();
      return { open: d.classList.contains('is-open'),
               footInView: r.bottom <= window.innerHeight + 1 && r.top >= 0,
               menuLinks: d.querySelectorAll('.arj-links a').length };
    })()`);
    await new Promise((r) => setTimeout(r, 350));
    out.drawer = drawer;
    await win.webContents.executeJavaScript(`document.querySelector('#drawerClose').click()`);
    if (process.env.ARJO_RESIZE_SHOT) {
      const image = await win.webContents.capturePage();
      fs.writeFileSync(process.env.ARJO_RESIZE_SHOT, image.toPNG());
    }
    for (const [w, h] of [[1120, 760], [820, 620], [520, 700], [480, 560]]) {
      win.setSize(w, h);
      await new Promise((r) => setTimeout(r, 320));
      const report = await win.webContents.executeJavaScript(`(() => {
        const de = document.documentElement;
        const footer = document.querySelector('.arj-footer');
        const main = document.querySelector('main');
        const fr = footer.getBoundingClientRect(); const mr = main.getBoundingClientRect();
        let worst = 0;
        document.querySelectorAll('.card,.panel,.toolbar,.banner').forEach((el) => {
          worst = Math.max(worst, el.scrollWidth - el.clientWidth);
        });
        return { innerW: window.innerWidth, scrollW: de.scrollWidth, clientW: de.clientWidth,
          hOverflow: de.scrollWidth > de.clientWidth + 1, cardOverflow: worst,
          footerOverlapsMain: fr.top < mr.bottom - 1,
          links: document.querySelectorAll('.arj-links a').length,
          copyText: (document.querySelector('.arj-footer .arj-copy') || {}).textContent || '',
          hasGuide: !!document.querySelector('#view-guide'),
          bridge: typeof window.appApi, core: typeof window.ResizeCore };
      })()`);
      out.checks.push({ size: w + 'x' + h, ...report });
    }
    out.ok = drawer.open && drawer.footInView && drawer.menuLinks === 3 &&
      (!out.app || out.app.ok !== false) &&
      out.checks.every((c) => !c.hOverflow && c.cardOverflow <= 1 && !c.footerOverlapsMain &&
        c.links === 6 && c.copyText.trim() === '© A.R.J' && c.hasGuide &&
        c.bridge === 'object' && c.core === 'object');
  } catch (err) { out.error = err.message; }
  console.log('ARJO_RESIZE_SMOKE ' + JSON.stringify(out));
  app.exit(out.ok ? 0 : 1);
}
const gotLock = app.requestSingleInstanceLock();
if (!gotLock && !SMOKE) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    if (SMOKE) {
      const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'arjo-resize-smoke-'));
      app.setPath('userData', dir);
    }
    
    registerIpc();
    createWindow();
    if (SMOKE) runSmoke();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  
}
