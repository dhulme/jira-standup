# Standup App

Electron app for sprint standups with embedded browser windows.

## Installation

Use Node.js 22.12.0 or newer (required by `@electron/packager`).

```bash
npm install
```

## Running

```bash
npm start
```

## Build Windows EXE

```bash
npm run build:exe
```

The runnable executable is generated at:

`release-builds/Standup App-win32-x64/Standup App.exe`

Packaging uses the maintained `@electron/packager` package; its command is
still named `electron-packager`.

## Tests

```bash
npm test
```

Tests cover embedded panel layout and cleanup using Electron mocks.

## Features

- Left panel (200px): Standup timer at https://dhulme.uk/standup/
- Right panel (remaining width): JIRA board at https://redwoodtech.atlassian.net/jira/software/c/projects/WFM/boards/288

## Troubleshooting

Use View > Toggle Jira Developer Tools (Ctrl+Shift+I) to inspect the Jira
panel in a separate window. The View menu also provides developer tools for
the standup panel and the app window. Jira load and renderer failures are
reported in the terminal when running `npm start`.

Restart the app after changing its source. Rebuild the executable with
`npm run build:exe` to include changes in the packaged app.
