"use strict";

// macOS: grab the text currently selected in the frontmost app by
// simulating Cmd+C and reading the clipboard, then restoring it.
const { clipboard } = require("electron");
const { execFile } = require("node:child_process");

const SENTINEL = "\u0000selectionerul-empty\u0000";

function sendCopyKeystroke() {
  return new Promise((resolve, reject) => {
    execFile(
      "osascript",
      [
        "-e",
        'tell application "System Events" to keystroke "c" using command down',
      ],
      (err) => (err ? reject(err) : resolve()),
    );
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Returns the selected text, or "" if nothing was selected.
 * Requires Accessibility permission (System Settings > Privacy & Security).
 */
async function getSelectedText() {
  const previous = clipboard.readText();

  // Sentinel lets us tell "user copied nothing" apart from "user re-copied the
  // same text that was already on the clipboard".
  clipboard.writeText(SENTINEL);

  try {
    await sendCopyKeystroke();
  } catch (err) {
    clipboard.writeText(previous);
    throw new Error(
      "Could not simulate Cmd+C. Grant Accessibility permission to Selectionerul in " +
        "System Settings > Privacy & Security > Accessibility.",
    );
  }

  let selection = "";
  for (let i = 0; i < 20; i++) {
    await sleep(25);
    const current = clipboard.readText();
    if (current !== SENTINEL) {
      selection = current;
      break;
    }
  }

  clipboard.writeText(previous);
  return selection.trim();
}

module.exports = { getSelectedText };
