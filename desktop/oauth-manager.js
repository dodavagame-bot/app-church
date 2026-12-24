'use strict';
/**
 * Real OAuth 2.0 Loopback PKCE Manager + Windows DPAPI Encrypted Token Storage
 * for Grace and Mercy Haitian Baptist Church of Tampa — App Church.
 *
 * ZERO hardcoded secrets, ZERO fake tokens.
 * To enable one-click automated OAuth token exchange, register your church's
 * Developer Client IDs in config/oauth-config.json (see oauth-config.example.json).
 *
 * Connect flow (per platform): clicking Connect opens the provider's OWN
 * authorization page in the system browser — a clean sign-in, never an
 * assumed existing session. The provider redirects back to the loopback
 * callback (http://127.0.0.1:<port>/oauth/callback), the code is exchanged
 * for tokens, the tokens are stored encrypted (Windows DPAPI via
 * safeStorage), and the account/channel name is fetched from the provider
 * when it offers a profile endpoint.
 *
 * If the platform's Client ID is missing or still a placeholder, the raw
 * OAuth flow (startOAuthFlow) stops BEFORE opening any provider page and
 * reports reason 'setup_needed'. The Connect entry point the app actually
 * calls (startConnect) never dead-ends there: for an unconfigured platform
 * it opens the platform's official developer console in the browser (where
 * the church creates the free app / Client ID) and reports 'setup_needed'
 * so the UI can show its in-app Client ID field; the ID is saved through
 * saveClientId into the app's own config store (userData) — no manual
 * config-file editing, no stream keys, ever. A platform is marked
 * connected ONLY after a real OAuth callback succeeds.
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Electron is only present inside the desktop app. The guarded require lets
// this module also load in plain Node (tests, tooling) with safe fallbacks.
let _electron = {};
try { _electron = require('electron'); } catch (e) { _electron = {}; }
const app = _electron.app || { getPath: () => process.cwd() };
let shell = _electron.shell || { openExternal: async () => false };
const safeStorage = _electron.safeStorage || null;

const OAUTH_PROVIDERS = {
  youtube: {
    name: 'YouTube',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.force-ssl',
    pkce: true,
    profileUrl: 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    loginFallback: 'https://studio.youtube.com/channel/UC/livestreaming',
    note: 'Register a Google Cloud Desktop OAuth Client ID (YouTube Data API v3) in config/oauth-config.json for automatic broadcast creation & token refresh.'
  },
  facebook: {
    name: 'Facebook',
    authUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v19.0/oauth/access_token',
    scope: 'public_profile,publish_video,pages_show_list',
    pkce: false,
    profileUrl: 'https://graph.facebook.com/v19.0/me?fields=name',
    loginFallback: 'https://www.facebook.com/live/producer/',
    note: 'Register a Meta App ID with Live Video / publish_video permission in config/oauth-config.json.'
  },
  twitch: {
    name: 'Twitch',
    authUrl: 'https://id.twitch.tv/oauth2/authorize',
    tokenUrl: 'https://id.twitch.tv/oauth2/token',
    scope: 'channel:read:stream_key user:read:email',
    pkce: true,
    profileUrl: 'https://api.twitch.tv/helix/users',
    loginFallback: 'https://dashboard.twitch.tv/',
    note: 'Register a Twitch Developer Application Client ID in config/oauth-config.json (Redirect: http://127.0.0.1:48123/oauth/callback).'
  },
  instagram: {
    name: 'Instagram',
    authUrl: 'https://api.instagram.com/oauth/authorize',
    tokenUrl: 'https://api.instagram.com/oauth/access_token',
    scope: 'user_profile,user_media',
    pkce: false,
    profileUrl: '',
    loginFallback: 'https://www.instagram.com/',
    note: 'Instagram Live RTMP requires an eligible Business/Creator account through Meta Instagram Live Producer.'
  },
  tiktok: {
    name: 'TikTok',
    authUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
    scope: 'user.info.basic',
    pkce: false,
    profileUrl: '',
    loginFallback: 'https://livecenter.tiktok.com/',
    note: 'TikTok LIVE ingest requires an approved Creator/LIVE Studio account & TikTok Developer Client Key.'
  }
};

// Official developer / app-registration pages. When a platform has no real
// church Client ID yet, clicking Connect opens THIS page in the default
// browser (so the church can create the free app and copy its Client ID)
// instead of dead-ending in an in-app menu.
const DEV_CONSOLE_URLS = {
  youtube: 'https://console.cloud.google.com/apis/credentials',
  facebook: 'https://developers.facebook.com/apps/',
  instagram: 'https://developers.facebook.com/apps/',
  twitch: 'https://dev.twitch.tv/console/apps',
  tiktok: 'https://developers.tiktok.com/'
};

// A Client ID counts as NOT configured when it is empty or still an obvious
// placeholder copied from the example file / docs.
function isPlaceholderClientId(v) {
  if (v === undefined || v === null) return true;
  const s = String(v).trim();
  if (!s) return true;
  if (/^(your|xxx+|todo|tbd|placeholder|changeme|change-me|example|sample|test|none|null|client[_-]?id|app[_-]?id)/i.test(s)) return true;
  if (/your[-_ ]|placeholder|change[-_ ]?me/i.test(s)) return true;
  return false;
}

function getTokenFilePath() {
  return path.join(app.getPath('userData'), 'oauth-tokens.enc');
}

function getConfigPaths() {
  return [
    path.join(process.cwd(), 'config', 'oauth-config.json'),
    path.join(__dirname, '..', 'config', 'oauth-config.json'),
    path.join(app.getPath('userData'), 'oauth-config.json')
  ];
}

function loadOAuthConfig() {
  // Merge every config source in path order, per platform: later sources
  // override earlier ones, so the app's own saved config (userData — where
  // saveClientId writes) always wins over any shipped/cwd config file.
  const merged = {};
  for (const p of getConfigPaths()) {
    try {
      if (!fs.existsSync(p)) continue;
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (!j || typeof j !== 'object') continue;
      for (const pid of Object.keys(j)) {
        if (j[pid] && typeof j[pid] === 'object') {
          merged[pid] = Object.assign({}, merged[pid], j[pid]);
        }
      }
    } catch (e) {}
  }
  return merged;
}

function getUserConfigPath() {
  return path.join(app.getPath('userData'), 'oauth-config.json');
}

// Save a church Client ID for one platform into the app's own config store
// (userData/oauth-config.json, merged over any existing config). This is
// what the in-app "Client ID" field + Save button calls through the native
// bridge — the user never edits a config file by hand. Placeholder-looking
// values are refused: a fake ID must never flip a platform to "configured".
function saveClientId(pid, clientId) {
  if (!OAUTH_PROVIDERS[pid]) return { ok: false, message: 'Unknown platform: ' + pid };
  const id = String(clientId || '').trim();
  if (isPlaceholderClientId(id)) {
    return { ok: false, message: 'That does not look like a real Client ID yet — copy the full ID from the developer page.' };
  }
  const cfg = loadOAuthConfig() || {};
  cfg[pid] = Object.assign({}, cfg[pid], { clientId: id });
  const f = getUserConfigPath();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(cfg, null, 2), 'utf8');
  return { ok: true, configured: !isPlaceholderClientId(((loadOAuthConfig() || {})[pid] || {}).clientId) };
}

// Per-platform configuration state: is a real (non-placeholder) church
// Client ID present in config/oauth-config.json?
function getConfigStatus() {
  const cfg = loadOAuthConfig() || {};
  const out = {};
  for (const pid of Object.keys(OAUTH_PROVIDERS)) {
    const c = cfg[pid] || {};
    out[pid] = { configured: !isPlaceholderClientId(c.clientId) };
  }
  return out;
}

function loadEncryptedTokens() {
  const f = getTokenFilePath();
  if (!fs.existsSync(f)) return {};
  try {
    const buf = fs.readFileSync(f);
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return JSON.parse(safeStorage.decryptString(buf));
    }
    return JSON.parse(buf.toString('utf8'));
  } catch (e) {
    return {};
  }
}

function saveEncryptedTokens(map) {
  const f = getTokenFilePath();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const raw = JSON.stringify(map);
  if (safeStorage && safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(f, safeStorage.encryptString(raw));
  } else {
    fs.writeFileSync(f, raw, 'utf8');
  }
}

function getStatus() {
  const tokens = loadEncryptedTokens();
  const cfgStatus = getConfigStatus();
  const out = {};
  for (const pid of Object.keys(OAUTH_PROVIDERS)) {
    const t = tokens[pid];
    if (t) {
      out[pid] = { connected: true, handle: t.handle || OAUTH_PROVIDERS[pid].name, mode: 'oauth-dpapi', ts: t.ts };
    } else {
      out[pid] = { connected: false, setupNeeded: !cfgStatus[pid].configured };
    }
  }
  return out;
}

// Provider token-revocation endpoints used on Disconnect (best effort):
// the locally stored token is ALWAYS cleared, even when the provider's
// revoke call cannot be reached.
const REVOKE_URLS = {
  youtube: 'https://oauth2.googleapis.com/revoke',
  twitch: 'https://id.twitch.tv/oauth2/revoke'
};

async function disconnect(pid) {
  const tokens = loadEncryptedTokens();
  const t = tokens[pid];
  const revokeUrl = REVOKE_URLS[pid];
  if (t && t.accessToken && revokeUrl) {
    try {
      const cfg = (loadOAuthConfig() || {})[pid] || {};
      const body = new URLSearchParams({ token: t.accessToken });
      if (pid === 'twitch' && cfg.clientId) body.set('client_id', cfg.clientId);
      await fetch(revokeUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    } catch (e) { /* offline or provider error — the local session is still cleared below */ }
  }
  delete tokens[pid];
  saveEncryptedTokens(tokens);
  return { ok: true };
}

// Best-effort account/channel name lookup after a successful token exchange.
// Returns '' when the provider offers no profile endpoint or the call fails;
// the caller then falls back to the configured default handle.
async function fetchProfileName(pid, prov, accessToken, clientId) {
  if (!prov.profileUrl || !accessToken) return '';
  try {
    const headers = { Authorization: 'Bearer ' + accessToken };
    if (pid === 'twitch' && clientId) headers['Client-Id'] = clientId;
    const r = await fetch(prov.profileUrl, { headers });
    if (!r.ok) return '';
    const j = await r.json();
    if (pid === 'youtube') {
      const item = j && j.items && j.items[0];
      return (item && item.snippet && item.snippet.title) || '';
    }
    if (pid === 'facebook') return j.name || '';
    if (pid === 'twitch') {
      const u = j && j.data && j.data[0];
      return (u && (u.display_name || u.login)) || '';
    }
    return '';
  } catch (e) {
    return '';
  }
}

// Synchronous preflight for a Connect attempt. When the platform's Client
// ID is missing/placeholder, the flow is blocked with a 'setup_needed'
// result — no browser page is opened and no connection is faked.
function connectPreflight(pid) {
  const prov = OAUTH_PROVIDERS[pid];
  if (!prov) throw new Error('Unknown platform: ' + pid);
  const cfg = (loadOAuthConfig() || {})[pid] || {};
  if (isPlaceholderClientId(cfg.clientId)) {
    return {
      blocked: true,
      result: {
        connected: false,
        reason: 'setup_needed',
        message: `Setup needed: add the church's ${prov.name} Client ID in config/oauth-config.json (copy config/oauth-config.example.json), then click Connect again. ${prov.note}`
      }
    };
  }
  return { blocked: false, cfg };
}

function startOAuthFlow(pid) {
  const prov = OAUTH_PROVIDERS[pid];
  if (!prov) throw new Error('Unknown platform: ' + pid);
  const pre = connectPreflight(pid);
  if (pre.blocked) return Promise.resolve(pre.result);
  const cfg = pre.cfg;

  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const redirectPort = Number(cfg.redirectPort) || 48123;
  const redirectUri = `http://127.0.0.1:${redirectPort}/oauth/callback`;

  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, `http://127.0.0.1:${redirectPort}`);
        // Loopback callback: the canonical path is /oauth/callback (the
        // redirect URI registered with the providers); /callback is
        // accepted as an alias so either registered form completes.
        if (u.pathname !== '/oauth/callback' && u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
        const authError = u.searchParams.get('error');
        if (authError) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>Connection failed. Sign-in was not completed — you can close this tab and try Connect again in App Church.</h2>');
          server.close();
          resolve({ connected: false, reason: 'access_denied', message: `${prov.name} sign-in returned: ${authError}` });
          return;
        }
        const code = u.searchParams.get('code');
        const retState = u.searchParams.get('state');
        if (!code || retState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>Connection failed. Sign-in was cancelled or the response was invalid — you can close this tab and try Connect again in App Church.</h2>');
          server.close();
          resolve({ connected: false, reason: 'invalid_state' });
          return;
        }
        // Exchange the authorization code for real tokens. If the provider
        // refuses the exchange, nothing is stored and nothing is marked
        // connected — the failure is reported, not hidden.
        let td = null;
        if (pid === 'tiktok') {
          // TikTok Login Kit: JSON token endpoint keyed by client_key.
          try {
            const tr = await fetch(prov.tokenUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                client_key: cfg.clientId,
                client_secret: cfg.clientSecret || '',
                code,
                grant_type: 'authorization_code',
                redirect_uri: redirectUri
              })
            });
            if (tr.ok) {
              const j = await tr.json();
              if (j && j.access_token) td = j;
              else if (j && j.data && j.data.access_token) td = j.data;
            }
          } catch (e) {}
        } else {
          const body = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            client_id: cfg.clientId
          });
          if (prov.pkce) body.set('code_verifier', verifier);
          if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
          try {
            const tr = await fetch(prov.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
            if (tr.ok) td = await tr.json();
          } catch (e) {}
        }
        if (!td || !td.access_token) {
          res.writeHead(502, { 'Content-Type': 'text/html' });
          res.end(`<h2>Connection failed. ${prov.name} did not complete the sign-in — you can close this tab and try Connect again in App Church.</h2>`);
          server.close();
          resolve({ connected: false, reason: 'token_exchange_failed', message: `${prov.name} did not return an access token. Check the Client ID/Secret in config/oauth-config.json.` });
          return;
        }
        const profileName = await fetchProfileName(pid, prov, td.access_token, cfg.clientId);
        const tokens = loadEncryptedTokens();
        tokens[pid] = {
          accessToken: td.access_token,
          refreshToken: td.refresh_token || '',
          handle: profileName || cfg.defaultHandle || prov.name,
          ts: Date.now()
        };
        saveEncryptedTokens(tokens);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<!doctype html><html><head><meta charset="utf-8"><title>App Church — Connected</title></head><body style="background:#0d0d11;color:#fff;font-family:Segoe UI,Arial,sans-serif;text-align:center;padding:70px 20px"><h1 style="color:#7cc4ff">Connected! You can now go back to App Church.</h1><p>${prov.name} is now linked to <strong>App Church — Grace &amp; Mercy Haitian Baptist Church of Tampa</strong>. You can close this tab.</p></body></html>`);
        server.close();
        resolve({ connected: true, handle: tokens[pid].handle, mode: 'oauth-dpapi', ts: tokens[pid].ts });
      } catch (err) {
        server.close();
        resolve({ connected: false, reason: err.message });
      }
    });

    server.on('error', (err) => resolve({ connected: false, reason: 'loopback_error', message: err.message }));
    server.listen(redirectPort, '127.0.0.1', () => {
      const auth = new URL(prov.authUrl);
      // TikTok's authorize endpoint takes client_key instead of client_id.
      auth.searchParams.set(pid === 'tiktok' ? 'client_key' : 'client_id', cfg.clientId);
      auth.searchParams.set('redirect_uri', redirectUri);
      auth.searchParams.set('response_type', 'code');
      auth.searchParams.set('scope', prov.scope);
      auth.searchParams.set('state', state);
      if (prov.pkce) {
        auth.searchParams.set('code_challenge', challenge);
        auth.searchParams.set('code_challenge_method', 'S256');
      }
      shell.openExternal(auth.toString());
    });
    setTimeout(() => { try { server.close(); } catch (e) {} }, 180000);
  });
}

// The Connect entry point the app calls (gm:oauth-connect). It NEVER
// dead-ends in an internal menu:
//  - Configured platform (real church Client ID saved): runs the real
//    browser OAuth flow — the provider's official authorize page opens in
//    the default browser via shell.openExternal (startOAuthFlow).
//  - Unconfigured platform (Client ID missing/placeholder): STILL opens
//    the browser immediately, to the platform's official developer console
//    (DEV_CONSOLE_URLS) where the church creates the free app / Client ID,
//    and resolves with reason 'setup_needed' + the exact guidance text so
//    the renderer opens its in-app Client ID field for that platform.
// Nothing is ever marked connected here — that happens only inside
// startOAuthFlow after a real callback + token exchange succeeds.
async function startConnect(pid) {
  const prov = OAUTH_PROVIDERS[pid];
  if (!prov) throw new Error('Unknown platform: ' + pid);
  const pre = connectPreflight(pid);
  if (!pre.blocked) return startOAuthFlow(pid);
  const devConsoleUrl = DEV_CONSOLE_URLS[pid] || '';
  let opened = false;
  if (devConsoleUrl) {
    try { opened = !!(await shell.openExternal(devConsoleUrl)); } catch (e) { opened = false; }
  }
  return {
    connected: false,
    reason: 'setup_needed',
    devConsoleUrl,
    devConsoleOpened: opened,
    message: 'Browser opened: create the free app ID there, paste it here once.'
  };
}

module.exports = {
  OAUTH_PROVIDERS, DEV_CONSOLE_URLS, getStatus, getConfigStatus, isPlaceholderClientId,
  connectPreflight, startOAuthFlow, startConnect, saveClientId, getUserConfigPath, disconnect,
  // Test hook: lets the QA suite substitute a recording shell to prove which
  // URL Connect opens for configured vs unconfigured platforms.
  setShellForTests: (s) => { if (s && typeof s.openExternal === 'function') shell = s; }
};
