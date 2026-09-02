"use strict";

// GitHub Copilot API client: OAuth device flow + token exchange + streaming chat.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const CLIENT_ID = "Iv1.b507a08c87ecfe98"; // GitHub Copilot for VS Code
const DEVICE_CODE_URL = "https://github.com/login/device/code";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const COPILOT_TOKEN_URL = "https://api.github.com/copilot_internal/v2/token";
const API_BASE = "https://api.githubcopilot.com";

const AUTH_FILE = path.join(os.homedir(), ".selectionerul", "auth.json");

const EDITOR_HEADERS = {
  "Editor-Version": "vscode/1.95.0",
  "Editor-Plugin-Version": "copilot-chat/0.23.2",
  "Copilot-Integration-Id": "vscode-chat",
  "User-Agent": "GitHubCopilotChat/0.23.2",
};

let copilotToken = null; // { token, expiresAt }

function readAuth() {
  try {
    return JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"));
  } catch {
    return null;
  }
}

function writeAuth(data) {
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  fs.writeFileSync(AUTH_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function isAuthenticated() {
  return Boolean(readAuth()?.oauthToken);
}

function logout() {
  copilotToken = null;
  try {
    fs.rmSync(AUTH_FILE);
  } catch {}
}

/** Step 1 of device flow: get a user code to type into github.com/login/device. */
async function startDeviceFlow() {
  const res = await fetch(DEVICE_CODE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: CLIENT_ID, scope: "read:user" }),
  });
  if (!res.ok) throw new Error(`device code request failed: ${res.status}`);
  const json = await res.json();
  return {
    deviceCode: json.device_code,
    userCode: json.user_code,
    verificationUri: json.verification_uri,
    interval: json.interval || 5,
  };
}

/** Step 2: poll until the user approves in the browser. */
async function pollDeviceFlow(
  deviceCode,
  intervalSeconds = 5,
  timeoutMs = 15 * 60 * 1000,
) {
  const deadline = Date.now() + timeoutMs;
  let interval = intervalSeconds;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval * 1000));

    const res = await fetch(ACCESS_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });
    const json = await res.json();

    if (json.access_token) {
      writeAuth({ oauthToken: json.access_token });
      return true;
    }
    if (json.error === "authorization_pending") continue;
    if (json.error === "slow_down") {
      interval = json.interval || interval + 5;
      continue;
    }
    throw new Error(
      json.error_description || json.error || "authorization failed",
    );
  }
  throw new Error("device flow timed out");
}

/** Exchange the long-lived OAuth token for a short-lived Copilot API token. */
async function getCopilotToken() {
  if (copilotToken && copilotToken.expiresAt - 60_000 > Date.now()) {
    return copilotToken.token;
  }
  const auth = readAuth();
  if (!auth?.oauthToken) throw new Error("not signed in");

  const res = await fetch(COPILOT_TOKEN_URL, {
    headers: {
      Authorization: `token ${auth.oauthToken}`,
      Accept: "application/json",
      ...EDITOR_HEADERS,
    },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      logout();
      throw new Error(
        "Copilot access denied — sign in again or check your subscription",
      );
    }
    throw new Error(`copilot token exchange failed: ${res.status}`);
  }
  const json = await res.json();
  copilotToken = {
    token: json.token,
    expiresAt: (json.expires_at ?? 0) * 1000,
  };
  return copilotToken.token;
}

async function listModels() {
  const token = await getCopilotToken();
  const res = await fetch(`${API_BASE}/models`, {
    headers: { Authorization: `Bearer ${token}`, ...EDITOR_HEADERS },
  });
  if (!res.ok) throw new Error(`models request failed: ${res.status}`);
  const json = await res.json();
  return (json.data || [])
    .filter((m) => m.capabilities?.type === "chat")
    .map((m) => ({ id: m.id, name: m.name || m.id }));
}

/**
 * Stream a chat completion. Calls onDelta(textChunk) for each token.
 * `signal` is an AbortSignal so the UI can cancel.
 */
async function streamChat({ messages, model = "gpt-4o", onDelta, signal }) {
  const token = await getCopilotToken();

  const res = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...EDITOR_HEADERS,
    },
    body: JSON.stringify({ model, messages, stream: true, temperature: 0.2 }),
  });

  if (!res.ok) {
    throw new Error(`chat request failed: ${res.status} ${await res.text()}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "" || payload === "[DONE]") continue;
      try {
        const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (delta) onDelta(delta);
      } catch {
        // ignore malformed keep-alive chunks
      }
    }
  }
}

module.exports = {
  startDeviceFlow,
  pollDeviceFlow,
  isAuthenticated,
  logout,
  listModels,
  streamChat,
};
