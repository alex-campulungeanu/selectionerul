"use strict";

const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  shell,
  Tray,
  Menu,
  nativeImage,
  screen,
} = require("electron");
const path = require("node:path");

const copilot = require("./copilot");
const { getSelectedText } = require("./capture");
const updater = require("./updater");

const HOTKEY = "CommandOrControl+Shift+A";
const ICON_PATH = path.join(__dirname, "..", "assets", "icon.png");

const isDev = process.env.NODE_ENV === "development";

let win = null;
let tray = null;
let activeStream = null;

function createWindow() {
  const { width: screenWidth, height: screenHeight } =
    screen.getPrimaryDisplay().workAreaSize;
  const width = Math.floor(screenWidth / 3);
  const height = Math.floor(screenHeight / 2);
  win = new BrowserWindow({
    width,
    height,
    show: false,
    frame: false,
    resizable: true,
    icon: ICON_PATH,
    vibrancy: "sidebar",
    visualEffectState: "active",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL("http://localhost:5173");
    win.webContents.openDevTools({ mode: "bottom" });
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "renderer", "index.html"));
  }
  win.on("closed", () => (win = null));
}

function showWindow() {
  if (!win) createWindow();
  win.show();
  win.focus();
}

async function handleHotkey() {
  let selection = "";
  let error = null;
  try {
    selection = await getSelectedText();
  } catch (err) {
    error = err.message;
  }

  showWindow();
  win.webContents.send("selection", { text: selection, error });
}

function createTray() {
  // 1x1 transparent image keeps the tray slot without shipping an asset.
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle("SLC");
  tray.setToolTip(`Selectionerul — ${HOTKEY}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Ask about selection (${HOTKEY})`, click: handleHotkey },
      { label: "Open window", click: showWindow },
      { type: "separator" },
      { label: "Check for Updates…", click: () => updater.checkNow() },
      { type: "separator" },
      {
        label: "Sign out of Copilot",
        click: () => {
          copilot.logout();
          if (win) win.webContents.send("auth-changed", false);
        },
      },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
}

app.whenReady().then(() => {
  // Packaged builds get the icon from the bundle; dev runs need it set explicitly.
  if (process.platform === "darwin" && isDev) {
    app.dock?.setIcon(nativeImage.createFromPath(ICON_PATH));
  }

  createWindow();
  createTray();
  updater.init();

  if (!globalShortcut.register(HOTKEY, handleHotkey)) {
    console.error(
      `Failed to register hotkey ${HOTKEY} — another app may own it.`,
    );
  }
});

app.on("activate", showWindow); // clicking the dock icon reopens the window
app.on("window-all-closed", (e) => e.preventDefault()); // stay alive in the tray
app.on("will-quit", () => globalShortcut.unregisterAll());

/* ---------------------------------- IPC ---------------------------------- */

ipcMain.handle("auth:status", () => copilot.isAuthenticated());

ipcMain.handle("auth:start", async (event) => {
  const flow = await copilot.startDeviceFlow();
  shell.openExternal(flow.verificationUri);

  copilot
    .pollDeviceFlow(flow.deviceCode, flow.interval)
    .then(() => event.sender.send("auth-changed", true))
    .catch((err) => event.sender.send("auth-error", err.message));

  return { userCode: flow.userCode, verificationUri: flow.verificationUri };
});

ipcMain.handle("models:list", () => copilot.listModels());

ipcMain.handle("chat:send", async (event, { messages, model }) => {
  activeStream?.abort();
  activeStream = new AbortController();

  try {
    await copilot.streamChat({
      messages,
      model,
      signal: activeStream.signal,
      onDelta: (delta) => event.sender.send("chat:delta", delta),
    });
    event.sender.send("chat:done");
  } catch (err) {
    if (err.name == "AbortError") {
      event.sender.send("chat:done");
    } else {
      event.sender.send("chat:error", err.message);
    }
  } finally {
    activeStream = null;
  }
});

ipcMain.handle("chat:stop", () => activeStream?.abort());
ipcMain.handle("window:minimize", () => win?.minimize());
ipcMain.handle("window:hide", () => win?.hide());
