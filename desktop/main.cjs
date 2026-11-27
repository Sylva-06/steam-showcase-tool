const {createDiskLibrary}=require('./lib/diskLibrary.cjs');
const {locales,translateNative}=require('./lib/localization.cjs');
let nativeLocale='zh';
function tr(text){return translateNative(text,nativeLocale)}
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  nativeTheme,
  net,
  protocol,
  session,
  shell
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {
  pathToFileURL
} = require('node:url');
const {
  HEADERS,
  resolveAsset
} = require('./lib/assets.cjs');
const {
  resolveDataDirectory,
  prepareDataDirectory
} = require('./lib/portableData.cjs');
protocol.registerSchemesAsPrivileged([{
  scheme: 'steam-artwork',
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true,
    stream: true
  }
}]);
app.setName('Steam Artwork Desktop');
const legacyDataDirectory = path.join(app.getPath('appData'), 'Steam Artwork Desktop');
// QA may isolate its profile; normal runs always use data beside the executable.
const testProfile = app.commandLine.getSwitchValue('desktop-test-profile');
const dataDirectory = resolveDataDirectory({
  packaged: app.isPackaged,
  executable: process.execPath,
  desktopDirectory: __dirname,
  testProfile
});
try {
  prepareDataDirectory(dataDirectory);
  app.setPath('userData', dataDirectory);
  app.setPath('sessionData', dataDirectory);
  app.setAppLogsPath(path.join(dataDirectory, 'logs'));
} catch {
  dialog.showErrorBox(tr("程序数据文件夹无法写入"), `无法在程序目录下创建或写入：\n${dataDirectory}\n\n请把整个程序文件夹放到有写入权限的位置（例如 D 盘普通文件夹），再重新启动。程序不会改用 C 盘 AppData 存储素材库。`);
  app.exit(1);
}
const diskLibrary = createDiskLibrary({dataDirectory,defaultRoot:path.join(testProfile?dataDirectory:(app.isPackaged?path.dirname(process.execPath):__dirname),'作品')});
const assetRoot = fs.existsSync(path.join(__dirname, 'web', 'index.html')) ? path.join(__dirname, 'web') : path.join(__dirname, '..', 'web', 'dist');
let mainWindow;
let lastSaveDirectory;
const saveSettingsFile = path.join(app.getPath('userData'), 'desktop-settings.json');
try {
  const saved = JSON.parse(fs.readFileSync(saveSettingsFile, 'utf8'));
  if (typeof saved.lastSaveDirectory === 'string' && fs.existsSync(saved.lastSaveDirectory)) lastSaveDirectory = saved.lastSaveDirectory;
} catch {/* First run or settings unavailable: use Downloads. */}
function storageInfo() {
  return {
    dataDirectory: app.getPath('userData'),
    libraryDirectory: path.join(app.getPath('sessionData'), 'IndexedDB'),
    exportDirectory: lastSaveDirectory || app.getPath('downloads'),
    hasExported: Boolean(lastSaveDirectory),
    version: app.getVersion(),
    legacyDataDirectory: !testProfile && fs.existsSync(path.join(legacyDataDirectory, 'IndexedDB')) ? legacyDataDirectory : null
  };
}
function openExternal(url) {
  try {
    if (new URL(url).protocol === 'https:') void shell.openExternal(url);
  } catch {/* Ignore malformed links. */}
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 920,
    minWidth: 920,
    minHeight: 660,
    title: tr("Steam 展柜工具"),
    icon: path.join(__dirname,'assets','icon.png'),
    backgroundColor: '#1d1d1f',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({
    url
  }) => {
    openExternal(url);
    return {
      action: 'deny'
    };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== new URL('steam-artwork://app').origin || !url.startsWith('steam-artwork://app/')) {
      event.preventDefault();
      openExternal(url);
    }
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.alt) return;
    if (input.key === 'F11' && !input.isAutoRepeat) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
    if (!(process.platform === 'darwin' ? input.meta : input.control)) return;
    const contents = mainWindow.webContents;
    if (!['0', '=', '+', '-'].includes(input.key)) return;
    event.preventDefault();
    if (input.key === '0') {
      contents.zoomLevel = 0;
    } else {
      const step = input.key === '-' ? -1 : 1;
      contents.zoomLevel = Math.max(-3, Math.min(5, contents.zoomLevel + step));
    }
  });
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  mainWindow.once('ready-to-show', () => {if(!testProfile||!app.commandLine.hasSwitch('desktop-test-hidden'))mainWindow.show()});
  mainWindow.on('page-title-updated', event => event.preventDefault());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  void mainWindow.loadURL('steam-artwork://app/');
}
if (!app.requestSingleInstanceLock()) app.quit();else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    const trustedSender = event => event.sender === mainWindow?.webContents && event.senderFrame?.url.startsWith('steam-artwork://app/');
    const libraryHandler = (name, action) => ipcMain.handle('library:' + name, async (event, ...args) => {
      if (!trustedSender(event)) throw new Error(tr('无法访问作品目录。'));
      try {
        return await action(...args);
      } catch (error) {
        const translated = error instanceof Error ? tr(error.message) : null;
        if (translated && translated !== error.message) throw new Error(translated);
        throw error;
      }
    });
    libraryHandler('info',()=>diskLibrary.info());
    libraryHandler('open-root',async()=>{const {root}=await diskLibrary.info();await fs.promises.mkdir(root,{recursive:true});return shell.openPath(root)});
    libraryHandler('list',()=>diskLibrary.list());
    libraryHandler('save',entry=>diskLibrary.save(entry));
    libraryHandler('read-file',(id,index)=>diskLibrary.readFile(id,index));
    libraryHandler('thumbnail',(id,index)=>diskLibrary.readThumbnail(id,index));
    libraryHandler('notes',(id,notes)=>diskLibrary.updateNotes(id,notes));
    libraryHandler('remove',id=>diskLibrary.remove(id));
    libraryHandler('clear',()=>diskLibrary.clear());
    libraryHandler('open-folder',async id=>shell.openPath(await diskLibrary.folder(id)));
    libraryHandler('open-file',async(id,index)=>shell.openPath(await diskLibrary.filePath(id,index)));
    libraryHandler('choose-root',async()=>{
      const choice=await dialog.showOpenDialog(mainWindow,{title:tr('选择作品保存文件夹'),properties:['openDirectory','createDirectory'],defaultPath:(await diskLibrary.info()).root});
      return choice.canceled?null:diskLibrary.setRoot(choice.filePaths[0]);
    });
    libraryHandler('relink',async id=>{
      const choice=await dialog.showOpenDialog(mainWindow,{title:tr('重新定位作品文件夹'),properties:['openDirectory']});
      return choice.canceled?null:diskLibrary.relink(id,choice.filePaths[0]);
    });
    ipcMain.handle('desktop:storage-info', async event => {
      if (!trustedSender(event)) throw new Error(tr("无法读取存储信息。"));
      return {...storageInfo(),libraryDirectory:(await diskLibrary.info()).root};
    });
    ipcMain.handle('desktop:set-locale', (event, locale) => {
      if (!trustedSender(event) || !['en', 'zh'].includes(locale)) throw new Error('Invalid locale');
      nativeLocale = locale;
      mainWindow.setTitle(tr('Steam 展柜工具'));
      return locale;
    });
    ipcMain.handle('desktop:set-theme', (event, theme) => {
      if (!trustedSender(event) || theme !== 'dark') throw new Error(tr("无效的主题设置。"));
      nativeTheme.themeSource = theme;
      mainWindow.setBackgroundColor('#0b0b0c');
      return theme;
    });
    ipcMain.handle('desktop:open-folder', (event, kind) => {
      if (!trustedSender(event) || !['data', 'exports', 'legacy'].includes(kind)) throw new Error(tr("无法打开此文件夹。"));
      if (kind === 'legacy' && !storageInfo().legacyDataDirectory) return tr("没有检测到旧版素材库。");
      return shell.openPath(kind === 'legacy' ? legacyDataDirectory : kind === 'data' ? app.getPath('userData') : storageInfo().exportDirectory);
    });
    protocol.handle('steam-artwork', async request => {
      const asset = await resolveAsset(assetRoot, request.url);
      if (!asset) return new Response('Not found', {
        status: 404,
        headers: HEADERS
      });
      const response = await net.fetch(pathToFileURL(asset.path).href);
      return new Response(response.body, {
        headers: {
          ...HEADERS,
          'Content-Type': asset.type
        }
      });
    });
    // Artwork processing never contacts a CDN or website. User-clicked external links use the browser.
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      callback({
        cancel: !/^(steam-artwork:|blob:|data:|devtools:|chrome-devtools:|file:)/.test(details.url)
      });
    });
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
    session.defaultSession.on('will-download', (_event, item, contents) => {
      const downloadUrl = item.getURL();
      item.setSaveDialogOptions({
        title: tr("保存制作结果"),
        defaultPath: path.join(lastSaveDirectory || app.getPath('downloads'), path.basename(item.getFilename()))
      });
      item.once('done', (_downloadEvent, state) => {
        if (downloadUrl.startsWith('blob:steam-artwork://app/') && contents && !contents.isDestroyed()) {
          void contents.executeJavaScript(`URL.revokeObjectURL(${JSON.stringify(downloadUrl)})`).catch(() => {});
        }
        if (state === 'completed') {
          lastSaveDirectory = path.dirname(item.getSavePath());
          try {
            fs.mkdirSync(app.getPath('userData'), {
              recursive: true
            });
            fs.writeFileSync(saveSettingsFile, JSON.stringify({
              lastSaveDirectory
            }));
          } catch {/* Export succeeded even if remembering the folder fails. */}
        }
        if (state === 'interrupted' && mainWindow) void dialog.showMessageBox(mainWindow, {
          type: 'error',
          message: tr("文件保存失败，请重新保存。")
        });
      });
    });
    nativeTheme.themeSource='dark';
    Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  }).catch(error => {
    dialog.showErrorBox(tr("程序启动失败"), error.message);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
}
