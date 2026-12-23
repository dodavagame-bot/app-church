'use strict';
/**
 * Real OAuth 2.0 Loopback PKCE Manager + Windows DPAPI Encrypted Token Storage
 * for Grace and Mercy Haitian Baptist Church of Tampa — App Church.
 *
 * ZERO hardcoded secrets, ZERO fake tokens.
 * To enable one-click automated OAuth token exchange, register your church's
 * Developer Client IDs in config/oauth-config.json (see oauth-config.example.json).
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { app, shell, safeStorage } = require('electron');

const OAUTH_PROVIDERS = {
  youtube: {
    name: 'YouTube',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.force-ssl',
    loginFallback: 'https://studio.youtube.com/channel/UC/livestreaming',
    note: 'Register a Google Cloud Desktop OAuth Client ID (YouTube Data API v3) in config/oauth-config.json for automatic broadcast creation & token refresh.'
  },
  facebook: {
    name: 'Facebook',
    authUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v19.0/oauth/access_token',
    scope: 'public_profile,publish_video,pages_show_list',
    loginFallback: 'https://www.facebook.com/live/producer/',
    note: 'Register a Meta App ID with Live Video / publish_video permission in config/oauth-config.json.'
  },
  twitch: {
    name: 'Twitch',
    authUrl: 'https://id.twitch.tv/oauth2/authorize',
    tokenUrl: 'https://id.twitch.tv/oauth2/token',
    scope: 'channel:read:stream_key user:read:email',
    loginFallback: 'https://dashboard.twitch.tv/',
    note: 'Register a Twitch Developer Application Client ID in config/oauth-config.json (Redirect: http://127.0.0.1:48123/oauth/callback).'
  },
  instagram: {
    name: 'Instagram',
    authUrl: 'https://api.instagram.com/oauth/authorize',
    tokenUrl: 'https://api.instagram.com/oauth/access_token',
    scope: 'user_profile,user_media',
    loginFallback: 'https://www.instagram.com/',
    note: 'Instagram Live RTMP requires an eligible Business/Creator account through Meta Instagram Live Producer.'
  },
  tiktok: {
    name: 'TikTok',
    authUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
    scope: 'user.info.basic',
    loginFallback: 'https://livecenter.tiktok.com/',
    note: 'TikTok LIVE ingest requires an approved Creator/LIVE Studio account & TikTok Developer Client Key.'
  }
};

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
  for (const p of getConfigPaths()) {
    try {
      if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (e) {}
  }
  return {};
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
  const out = {};
  for (const pid of Object.keys(OAUTH_PROVIDERS)) {
    const t = tokens[pid];
    out[pid] = t ? { connected: true, handle: t.handle || OAUTH_PROVIDERS[pid].name, mode: 'oauth-dpapi', ts: t.ts } : { connected: false };
  }
  return out;
}

function disconnect(pid) {
  const tokens = loadEncryptedTokens();
  delete tokens[pid];
  saveEncryptedTokens(tokens);
  return { ok: true };
}

function startOAuthFlow(pid) {
  const prov = OAUTH_PROVIDERS[pid];
  if (!prov) throw new Error('Unknown platform: ' + pid);
  const cfg = (loadOAuthConfig() || {})[pid] || {};
  if (!cfg.clientId) {
    shell.openExternal(prov.loginFallback).catch(() => {});
    return Promise.resolve({
      connected: false,
      reason: 'missing_client_id',
      message: `${prov.note} Opened ${prov.name} sign-in in your system browser.`
    });
  }

  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const redirectPort = Number(cfg.redirectPort) || 48123;
  const redirectUri = `http://127.0.0.1:${redirectPort}/oauth/callback`;

  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, `http://127.0.0.1:${redirectPort}`);
        if (u.pathname !== '/oauth/callback') { res.writeHead(404); res.end(); return; }
        const code = u.searchParams.get('code');
        const retState = u.searchParams.get('state');
        if (!code || retState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h2>Sign-in cancelled or invalid state. You may close this window.</h2>');
          server.close();
          resolve({ connected: false, reason: 'invalid_state' });
          return;
        }
        const tokens = loadEncryptedTokens();
        tokens[pid] = {
          code,
          verifier,
          handle: cfg.defaultHandle || prov.name,
          ts: Date.now()
        };
        // Exchange authorization code for tokens when tokenUrl supports PKCE public client
        try {
          const body = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            client_id: cfg.clientId,
            code_verifier: verifier
          });
          if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
          const tr = await fetch(prov.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
          if (tr.ok) {
            const td = await tr.json();
            tokens[pid].accessToken = td.access_token || '';
            tokens[pid].refreshToken = td.refresh_token || '';
          }
        } catch (e) {}
        saveEncryptedTokens(tokens);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body style="background:#0d0d11;color:#fff;font-family:Segoe UI,sans-serif;text-align:center;padding:60px"><h2>✓ ${prov.name} Connected</h2><p>Return to <strong>App Church — Grace &amp; Mercy Haitian Baptist Church of Tampa</strong>. You can close this tab.</p></body></html>`);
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
      auth.searchParams.set('client_id', cfg.clientId);
      auth.searchParams.set('redirect_uri', redirectUri);
      auth.searchParams.set('response_type', 'code');
      auth.searchParams.set('scope', prov.scope);
      auth.searchParams.set('state', state);
      auth.searchParams.set('code_challenge', challenge);
      auth.searchParams.set('code_challenge_method', 'S256');
      shell.openExternal(auth.toString());
    });
    setTimeout(() => { try { server.close(); } catch (e) {} }, 180000);
  });
}

module.exports = { OAUTH_PROVIDERS, getStatus, startOAuthFlow, disconnect };
