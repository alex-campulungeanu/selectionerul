# Selectionerul

Select text anywhere, ask GitHub Copilot, read the answer in a floating window.

## Overview

**Selectionerul** is a macOS desktop application that brings GitHub Copilot to your fingertips. Select any text on your screen, press a hotkey, and get instant AI-powered responses displayed in a sleek floating window without leaving your current application.

**I primarily use it for the useless but mandatory training courses at work that require answering questions after each module.**


## Features

- 🎯 **Quick Selection**: Select text anywhere on macOS and query Copilot instantly
- ⌨️ **Global Hotkey**: Press `Cmd+Shift+A` from any application to activate
- 🪟 **Floating Window**: Frameless, always-on-top window with a modern design
- 🔐 **GitHub Copilot Integration**: Authenticate with your GitHub account and use any available Copilot model
- 📡 **Streaming Responses**: Get real-time responses as they're generated
- 🎨 **Native macOS Integration**: Vibrancy effects and seamless app switching
- 🔄 **Auto-Update**: Pulls new versions from GitHub Releases in the background

## Requirements

- macOS 10.13 or later
- GitHub Copilot subscription or access
- Accessibility permissions for text selection (System Settings > Privacy & Security > Accessibility)

## Installation

### From Source

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd selectionerul
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the development version (starts the Vite dev server and Electron together, with hot reload):
   ```bash
   npm run dev
   ```

   Alternatively, build the renderer once and launch Electron against the static build:
   ```bash
   npm start
   ```

### Building for Distribution

To build a distributable `.dmg` for your current architecture:

```bash
npm run dist
```

Artifacts land in `release/`:

| File | Purpose |
| --- | --- |
| `Selectionerul-<version>-<arch>.dmg` | Manual install |
| `Selectionerul-<version>-<arch>-mac.zip` | Consumed by the auto-updater |
| `latest-mac.yml` | Update feed metadata |

The `.zip` is not optional. Squirrel.Mac can only apply updates from a ZIP, so a
dmg-only build would publish successfully but never update.

Because builds are signed with a self-signed certificate (see [Updates](#updates)),
macOS Gatekeeper blocks the app on first launch. Clear the quarantine flag after
installing:

```bash
xattr -cr /Applications/Selectionerul.app
```

## Usage

1. **First Launch**: 
   - Open Selectionerul
   - Click "Sign in with GitHub"
   - Follow the device code authentication flow
   - Your credentials are securely stored locally

2. **Querying Copilot**:
   - Select any text in any application
   - Press `Cmd+Shift+A`
   - The floating window appears with your selected text
   - Select a Copilot model from the dropdown (default: Claude)
   - Optionally add a custom prompt
   - Click "Send" or press Enter to get your response

3. **Window Controls**:
   - The window closes automatically when you click outside it
   - Drag to move the window
   - Resize from edges and corners

## Updates

Selectionerul updates itself from [GitHub Releases](https://github.com/alex-campulungeanu/selectionerul/releases) using `electron-updater`.

### How it works

1. On launch, and every 6 hours after that, the app fetches `latest-mac.yml` from the newest release and compares it to the running version.
2. If a newer version exists, the `.zip` artifact downloads in the background. Nothing is shown while this happens.
3. Once downloaded, a dialog offers **Restart now** or **Later**. Choosing Later leaves the update staged, and it installs automatically on next quit.
4. You can check on demand from the menu bar icon → **Check for Updates…**, which also reports when you're already up to date.

Updates are skipped entirely when the app is unpackaged, so `npm run dev` and `npm start` are unaffected.

The logic lives in [`src/updater.js`](src/updater.js).

### Why the app must be code signed

macOS installs updates through Squirrel.Mac, which verifies that the incoming build's code signature matches the installed app's before swapping it in. An unsigned build installs fine by hand but fails at this check, so it will never auto-update. There is no flag to disable the check — unlike Windows, the verification happens inside Squirrel's native code.

This does **not** require an Apple Developer Program membership. A self-signed certificate satisfies Squirrel, because the signature only has to be stable and self-consistent across releases.

### Enabling updates

Generate a certificate once:

```bash
./scripts/create-selfsigned-cert.sh
```

The script creates the keypair, imports it into your login keychain, marks it trusted, and writes the results to `~/.selectionerul-signing/`. It prompts for a password for the exported `.p12`, and macOS will prompt for your login password when applying trust.

Then add two repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `MAC_CERT_P12` | `pbcopy < ~/.selectionerul-signing/cert.p12.base64` |
| `MAC_CERT_PASSWORD` | The password chosen when running the script |

Until these exist, the release workflow still runs but publishes an unsigned build and emits a warning.

To produce a signed build locally:

```bash
CSC_NAME="Selectionerul Self Signed" npm run dist
```

> **Back up `cert.p12`.** Squirrel matches the update's signing identity against the installed app's. Regenerating the certificate means every already-installed copy silently stops updating and has to be reinstalled by hand.

### What self-signing does and doesn't fix

| | Self-signed | Apple Developer ID + notarization |
| --- | --- | --- |
| Auto-update works | ✅ | ✅ |
| Accessibility permission survives updates | ✅ | ✅ |
| Opens without `xattr -cr` on first install | ❌ | ✅ |
| Cost | Free | $99/year |

The permission point is worth noting: macOS ties Accessibility grants to code identity. Unsigned builds get a fresh identity every release, so the app drops out of the Accessibility list on each update. A stable signing identity means you grant it once.

### Publishing a release

```bash
# 1. Bump the version
npm version patch --no-git-tag-version

# 2. Commit and tag
git commit -am "Release v0.1.1"
git tag v0.1.1
git push && git push --tags
```

Pushing the tag triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which verifies the tag matches `package.json`, imports the signing certificate, builds a universal binary, and publishes the dmg, zip, and `latest-mac.yml` to a GitHub Release.

The tag must match the version in `package.json` or the workflow fails early — this guards against shipping a release whose update feed advertises the wrong version.

DO NOT FORGET TO RUN create-selfsigned-cert.sh
`
export GH_TOKEN=$(gh auth token)
CSC_NAME="Selectionerul Self Signed" npm run release
`

## Technical Details

### Architecture

- **Main Process** (`src/main.js`): Manages app lifecycle, hotkey registration, and system integration
- **Preload Script** (`src/preload.js`): Secure bridge between renderer and main process
- **Renderer** (`src/renderer/App.jsx`): React UI logic and user interactions, bootstrapped via Vite (`src/renderer/main.jsx`)
- **Capture Module** (`src/capture.js`): Clipboard-based text selection using AppleScript
- **Copilot Module** (`src/copilot.js`): GitHub Copilot OAuth and API integration
- **Updater Module** (`src/updater.js`): Background update checks against GitHub Releases

### Authentication

- Uses GitHub OAuth device flow for secure authentication
- Tokens are stored in `~/.selectionerul/auth.json`
- Automatic token refresh before expiration


## Permissions

Selectionerul requires the following macOS permissions:

- **Accessibility**: Required to capture selected text from any application
- **Screen Recording**: May be needed for some macOS versions to capture text
- **Network**: To communicate with GitHub Copilot APIs

Grant these permissions in System Settings > Privacy & Security when prompted..

## Development

### npm Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server + Electron with hot reload |
| `npm run build` | Build the renderer only |
| `npm start` | Build the renderer, then run Electron against it |
| `npm run dist` | Package a `.dmg` and `.zip` into `release/` |
| `npm run release` | Package universal and publish to GitHub Releases |
| `npm run icon` | Regenerate `icon.png` / `icon.icns` from `icon.svg` |
