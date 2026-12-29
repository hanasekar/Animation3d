const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const filters = [{ name: 'Rig & Animate project', extensions: ['rasproj'] }];
const allowed = new Set(); // only paths the user picked, or recent projects
const recentFile = () => path.join(app.getPath('userData'), 'recent.json');
const recent = () => { try { return JSON.parse(fs.readFileSync(recentFile())); } catch { return []; } };
const remember = file => {
  allowed.add(file);
  fs.writeFileSync(recentFile(), JSON.stringify([file, ...recent().filter(f => f !== file)].slice(0, 8)));
};

ipcMain.handle('recent', () => { const list = recent(); list.forEach(f => allowed.add(f)); return list; });
ipcMain.handle('save', async (e, file, doc, glb) => {
  if (!file || !allowed.has(file)) file = (await dialog.showSaveDialog({ filters })).filePath;
  if (!file) return null;
  // Write to a temporary file first so a failed save cannot corrupt the project.
  fs.writeFileSync(file + '.tmp', JSON.stringify({ ...doc, glb: Buffer.from(glb).toString('base64') }));
  fs.renameSync(file + '.tmp', file);
  remember(file);
  return file;
});
ipcMain.handle('open', async (e, file) => {
  if (!file || !allowed.has(file)) file = (await dialog.showOpenDialog({ filters, properties: ['openFile'] })).filePaths[0];
  if (!file) return null;
  const { glb, ...doc } = JSON.parse(fs.readFileSync(file, 'utf8'));
  remember(file);
  return { path: file, doc, glb: new Uint8Array(Buffer.from(glb, 'base64')) };
});

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 1280, height: 760, backgroundColor: '#17191d', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.webContents.on('will-prevent-unload', e => {
    if (dialog.showMessageBoxSync(win, { message: 'Discard unsaved changes?', buttons: ['Discard', 'Cancel'], cancelId: 1 }) === 0) e.preventDefault();
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
});
app.on('window-all-closed', () => app.quit());
