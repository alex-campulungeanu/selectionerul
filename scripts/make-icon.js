"use strict";

// Renders assets/icon.svg to a transparent PNG via Electron, then builds icon.icns.
// Run with: npm run icon
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const SIZE = 1024;
const ASSETS = path.join(__dirname, "..", "assets");
const SVG = path.join(ASSETS, "icon.svg");
const PNG = path.join(ASSETS, "icon.png");
const ICNS = path.join(ASSETS, "icon.icns");

const html = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;background:transparent;width:${SIZE}px;height:${SIZE}px;overflow:hidden}
  svg{display:block;width:${SIZE}px;height:${SIZE}px}
</style>
${fs.readFileSync(SVG, "utf8")}`;

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    useContentSize: true,
    webPreferences: { offscreen: true },
  });

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  // Give the compositor a frame to settle before capturing.
  await new Promise((r) => setTimeout(r, 500));

  const image = await win.webContents.capturePage();
  fs.writeFileSync(PNG, image.toPNG());
  win.destroy();

  const iconset = path.join(ASSETS, "icon.iconset");
  fs.rmSync(iconset, { recursive: true, force: true });
  fs.mkdirSync(iconset);
  for (const s of [16, 32, 128, 256, 512]) {
    for (const [px, name] of [
      [s, `icon_${s}x${s}.png`],
      [s * 2, `icon_${s}x${s}@2x.png`],
    ]) {
      execFileSync("sips", ["-z", String(px), String(px), PNG, "--out", path.join(iconset, name)], {
        stdio: "ignore",
      });
    }
  }
  execFileSync("iconutil", ["-c", "icns", iconset, "-o", ICNS]);
  fs.rmSync(iconset, { recursive: true, force: true });

  console.log(`wrote ${PNG} and ${ICNS}`);
  app.quit();
});
