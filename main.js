const { app, BrowserWindow, WebContentsView, Menu, ipcMain, shell } = require('electron');
const path = require('path');

const JIRA_BOARD_URL = 'https://redwoodtech.atlassian.net/jira/software/c/projects/WFM/boards/288';

const ALLOWED_HOSTNAMES = [
  'redwoodtech.atlassian.net',            // Jira board itself
  'id.atlassian.com',                     // Atlassian login
  'auth.atlassian.com',                   // Atlassian SSO auth
  'www.recaptcha.net',                    // CAPTCHA challenge during login
  'login.microsoftonline.com',            // Microsoft SSO login (used behind Atlassian SSO)
  'aadcdn.msauth.net',                    // Microsoft SSO CDN assets
  'eu-mobile.events.data.microsoft.com',  // Microsoft SSO telemetry ping
];

let mainWindow;
let leftView;
let rightView;

function createMenu() {
  const openDevTools = (contents) => {
    if (contents.isDevToolsOpened()) {
      contents.closeDevTools();
    } else {
      contents.openDevTools({ mode: 'detach' });
    }
  };

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        {
          label: 'Toggle Jira Developer Tools',
          accelerator: 'CommandOrControl+Shift+I',
          click: () => rightView && openDevTools(rightView.webContents)
        },
        {
          label: 'Toggle Standup Developer Tools',
          click: () => leftView && openDevTools(leftView.webContents)
        },
        {
          label: 'Toggle App Developer Tools',
          click: () => mainWindow && openDevTools(mainWindow.webContents)
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' },
    { role: 'help' }
  ]));
}

function loadJiraUrl(url) {
  rightView.webContents.loadURL(url).catch((error) => {
    if (error.code !== 'ERR_ABORTED') {
      console.error('Failed to load Jira:', error.code || error.message);
    }
  });
}

function isJiraOrSSOUrl(targetUrl) {
  try {
    const url = new URL(targetUrl);
    return (url.protocol === 'http:' || url.protocol === 'https:')
        && ALLOWED_HOSTNAMES.includes(url.hostname);
  } catch {
    return false;
  }
}

function routeExternalUrl(targetUrl) {
  if (isJiraOrSSOUrl(targetUrl)) {
    return false;
  }

  shell.openExternal(targetUrl);
  return true;
}

function handleJiraNavigation(targetUrl) {
  if (routeExternalUrl(targetUrl)) {
    return;
  }

  if (rightView && rightView.webContents.getURL() !== targetUrl) {
    loadJiraUrl(targetUrl);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    fullscreen: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // Load a simple HTML page with the Unassigned button
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  leftView = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  mainWindow.contentView.addChildView(leftView);
  const buttonHeight = 30; // Height for the Unassigned button
  const leftViewWidth = 200;
  leftView.webContents.loadURL('https://dhulme.uk/standup/');

  // Listen for custom events from the standup page
  leftView.webContents.on('did-finish-load', () => {
    // Zoom out the standup panel
    leftView.webContents.setZoomFactor(0.9);
    
    leftView.webContents.executeJavaScript(`
      window.addEventListener('update-jira-id', (e) => {
        if (e.detail && e.detail.jiraId) {
          window.electronAPI.updateJiraUrl(e.detail.jiraId);
        }
      });
    `);
  });

  rightView = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  mainWindow.contentView.addChildView(rightView);
  rightView.webContents.setWindowOpenHandler(({ url }) => {
    handleJiraNavigation(url);
    return { action: 'deny' };
  });
  rightView.webContents.on('will-navigate', (event, url) => {
    if (routeExternalUrl(url)) {
      event.preventDefault();
    }
  });
  rightView.webContents.on('render-process-gone', (_event, details) => {
    console.error('Jira renderer exited:', details.reason, details.exitCode);
  });
  rightView.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) {
      console.error('Jira navigation failed:', code, description);
    }
  });
  loadJiraUrl(JIRA_BOARD_URL);

  const layoutViews = () => {
    const { width, height } = mainWindow.isFullScreen()
      ? mainWindow.getBounds()
      : mainWindow.getContentBounds();
    leftView.setBounds({ x: 0, y: buttonHeight, width: leftViewWidth, height: height - buttonHeight });
    rightView.setBounds({ x: leftViewWidth, y: 0, width: width - leftViewWidth, height });
  };
  mainWindow.on('resize', layoutViews);
  mainWindow.on('enter-full-screen', layoutViews);
  mainWindow.on('leave-full-screen', layoutViews);
  mainWindow.once('ready-to-show', layoutViews);
  layoutViews();

  const views = [leftView, rightView];
  mainWindow.once('closed', () => {
    for (const view of views) {
      if (!view.webContents.isDestroyed()) {
        view.webContents.close();
      }
    }
    leftView = null;
    rightView = null;
    mainWindow = null;
  });
}

// Listen for unassigned button click from the main window
ipcMain.on('show-unassigned', () => {
  if (rightView) {
    loadJiraUrl(`${JIRA_BOARD_URL}?filter=${encodeURIComponent(`assignee = `)}`);
  }
});

// Listen for JIRA URL update requests from the standup page
ipcMain.on('update-jira-url', (event, jiraFilter) => {
  if (rightView && jiraFilter) {
    loadJiraUrl(`${JIRA_BOARD_URL}?filter=${encodeURIComponent(`assignee = ${jiraFilter}`)}`);
  }
});

app.whenReady().then(() => {
  createMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
 