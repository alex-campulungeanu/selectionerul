"use strict";

// Auto-update against GitHub Releases. macOS applies updates from the published
// .zip artifact, so package.json must keep "zip" in the mac target list.
const { app, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let manualCheck = false;
let installing = false;
let timer = null;

function reportManual(type, message, detail) {
  if (!manualCheck && !installing) return;
  manualCheck = false;
  installing = false;
  dialog.showMessageBox({ type, message, detail, buttons: ["OK"] });
}

function init() {
  // Unpackaged runs have no update feed and would throw on startup.
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-not-available", () => {
    reportManual(
      "info",
      "You're up to date.",
      `Selectionerul ${app.getVersion()} is the latest version.`,
    );
  });

  autoUpdater.on("error", (err) => {
    console.error("update check failed:", err);
    reportManual(
      "error",
      installing ? "Update could not be installed." : "Update check failed.",
      err?.message ?? String(err),
    );
  });

  autoUpdater.on("update-downloaded", async ({ version }) => {
    manualCheck = false;
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: `Selectionerul ${version} is ready to install.`,
      detail: "The app will restart to finish updating.",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      // Squirrel.Mac rejects builds whose signature doesn't match the installed
      // app and reports it only through "error"; surface it instead of doing nothing.
      installing = true;
      // window-all-closed is prevented in main.js, so force the quit path.
      app.removeAllListeners("window-all-closed");
      autoUpdater.quitAndInstall();
    }
  });

  autoUpdater.checkForUpdates().catch(() => {});
  timer = setInterval(
    () => autoUpdater.checkForUpdates().catch(() => {}),
    CHECK_INTERVAL_MS,
  );
  app.on("will-quit", () => clearInterval(timer));
}

function checkNow() {
  if (!app.isPackaged) {
    dialog.showMessageBox({
      type: "info",
      message: "Updates are disabled in development.",
      detail: "Run a packaged build to test the updater.",
      buttons: ["OK"],
    });
    return;
  }
  manualCheck = true;
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = { init, checkNow };
