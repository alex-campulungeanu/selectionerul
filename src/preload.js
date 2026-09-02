"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const on = (channel) => (cb) => {
  const listener = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld("selectionerul", {
  authStatus: () => ipcRenderer.invoke("auth:status"),
  startAuth: () => ipcRenderer.invoke("auth:start"),
  listModels: () => ipcRenderer.invoke("models:list"),
  send: (messages, model) =>
    ipcRenderer.invoke("chat:send", { messages, model }),
  stop: () => ipcRenderer.invoke("chat:stop"),
  minimize: () => ipcRenderer.invoke("window:minimize"),
  hide: () => ipcRenderer.invoke("window:hide"),

  onSelection: on("selection"),
  onDelta: on("chat:delta"),
  onDone: on("chat:done"),
  onError: on("chat:error"),
  onAuthChanged: on("auth-changed"),
  onAuthError: on("auth-error"),
});
