const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function createApp() {
  const windows = [];
  const views = [];
  const app = new EventEmitter();
  app.whenReady = () => Promise.resolve();

  class WebContents extends EventEmitter {
    loadURL(url) {
      this.url = url;
      return Promise.resolve();
    }
    setWindowOpenHandler() {}
    isDestroyed() { return this.destroyed; }
    close() {
      assert.ok(!this.destroyed, 'web contents must only be closed once');
      this.destroyed = true;
    }
  }

  class BrowserWindow extends EventEmitter {
    constructor() {
      super();
      this.fullscreen = true;
      this.webContents = new WebContents();
      this.children = [];
      this.contentView = { addChildView: (view) => this.children.push(view) };
      windows.push(this);
    }
    loadFile() {}
    isFullScreen() { return this.fullscreen; }
    getBounds() { return { width: 1920, height: 1080 }; }
    getContentBounds() { return { width: 1400, height: 874 }; }
    static getAllWindows() { return []; }
  }

  class WebContentsView {
    constructor() {
      this.webContents = new WebContents();
      views.push(this);
    }
    setBounds(bounds) { this.bounds = { ...bounds }; }
  }

  const electron = {
    app, BrowserWindow, WebContentsView,
    Menu: { buildFromTemplate: (template) => template, setApplicationMenu() {} },
    ipcMain: new EventEmitter(),
    shell: {}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8'), {
    require: (name) => name === 'electron' ? electron : require(name),
    __dirname, console, URL, process
  });
  return { app, windows, views, ipcMain: electron.ipcMain };
}

test('WebContentsViews attach and fill the window across fullscreen transitions', async () => {
  const { windows, views } = createApp();
  await Promise.resolve();
  const [window] = windows;
  assert.deepEqual(window.children, views);
  assert.deepEqual(views[0].bounds, { x: 0, y: 30, width: 200, height: 1050 });
  assert.deepEqual(views[1].bounds, { x: 200, y: 0, width: 1720, height: 1080 });

  window.fullscreen = false;
  window.emit('leave-full-screen');
  assert.deepEqual(views[0].bounds, { x: 0, y: 30, width: 200, height: 844 });
  assert.deepEqual(views[1].bounds, { x: 200, y: 0, width: 1200, height: 874 });

  window.fullscreen = true;
  window.emit('enter-full-screen');
  assert.equal(views[1].bounds.height, 1080);
});

test('closing a window releases its views and allows a new window', async () => {
  const { app, windows, views, ipcMain } = createApp();
  await Promise.resolve();
  views[0].webContents.destroyed = true;
  windows[0].emit('closed');
  assert.equal(views[1].webContents.destroyed, true);
  assert.doesNotThrow(() => ipcMain.emit('show-unassigned'));

  app.emit('activate');
  assert.equal(windows.length, 2);
  assert.equal(views[2].webContents.destroyed, undefined);
  assert.equal(windows[1].children.length, 2);
});
