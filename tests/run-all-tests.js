'use strict';
/**
 * Automated QA Suite for Grace & Mercy — "app church"
 * Executes the EXACT <script> code embedded inside "app church.html"
 * plus static HTML/ID/offline audits and real binary SQLite 3 tests.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'app church.html');
const SAMPLES = path.join(ROOT, 'samples');

const html = fs.readFileSync(HTML_PATH, 'utf8');

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  [PASS] ' + name);
  } catch (err) {
    failed++;
    failures.push({ name, error: err.message });
    console.log('  [FAIL] ' + name + ' -> ' + err.message);
  }
}

console.log('=== Grace & Mercy app church — Automated QA Suite ===\n');

// 1. Offline-only audit & zero external dependencies
console.log('1) Offline & Static Integrity Audits');
test('Zero external CDN scripts, stylesheets, or font imports', () => {
  assert(!/<script[^>]+src\s*=\s*["']https?:/i.test(html), 'Found external <script src=http...>');
  assert(!/<link[^>]+href\s*=\s*["']https?:/i.test(html), 'Found external <link href=http...>');
  assert(!/@import\s+url\(["']?https?:/i.test(html), 'Found external @import url(http...)');
});

test('All inline <script> blocks and desktop JS files have valid syntax', () => {
  const re = /<script(?:\s+id="([^"]+)")?>([\s\S]*?)<\/script>/gi;
  let m, count = 0;
  while ((m = re.exec(html)) !== null) {
    count++;
    new vm.Script(m[2], { filename: m[1] || ('inline-' + count) });
  }
  assert(count >= 5, 'Expected >= 5 inline scripts, got ' + count);
  new vm.Script(fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8'), { filename: 'desktop/main.js' });
  new vm.Script(fs.readFileSync(path.join(ROOT, 'desktop', 'oauth-manager.js'), 'utf8'), { filename: 'desktop/oauth-manager.js' });
  new vm.Script(fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8'), { filename: 'desktop/preload.js' });
});

test('Every document.getElementById(...) target exists in HTML', () => {
  const idSet = new Set();
  let m;
  const idRe = /\bid="([^"]+)"/g;
  while ((m = idRe.exec(html)) !== null) idSet.add(m[1]);
  const callRe = /document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
  const missing = [];
  while ((m = callRe.exec(html)) !== null) {
    if (!idSet.has(m[1])) missing.push(m[1]);
  }
  assert(missing.length === 0, 'Missing DOM IDs: ' + [...new Set(missing)].join(', '));
});

test('All data-close modal targets exist in HTML', () => {
  const re = /data-close="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    assert(html.includes(`id="${m[1]}"`), 'Missing modal id: ' + m[1]);
  }
});

test('All 4 dedicated display views exist (front-left, front-right, confidence, program)', () => {
  ['front-left', 'front-right', 'confidence', 'program'].forEach(v => {
    assert(html.includes(`'${v}'`), 'Missing display role: ' + v);
  });
});

// 2. Load exact shipped gm-core-engine into VM sandbox
const coreMatch = html.match(/<script id="gm-core-engine">([\s\S]*?)<\/script>/);
assert(coreMatch, 'Could not find <script id="gm-core-engine"> in app church.html');

const sandbox = {
  console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Set, Map, BigInt,
  Uint8Array, DataView, ArrayBuffer, TextDecoder
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(coreMatch[1], sandbox, { filename: 'gm-core-engine' });
const C = sandbox.GM_CORE;

console.log('\n2) Built-In Self-Test Engine');
test('GM_CORE.runCoreSelfTest() passes 100%', () => {
  const rep = C.runCoreSelfTest();
  if (rep.failed > 0) {
    throw new Error(rep.results.filter(r => !r.pass).map(r => r.name + ': ' + r.error).join('; '));
  }
  assert(rep.passed >= 7, 'Expected >= 7 internal checks');
});

console.log('\n3) Real Sample File Importers (JSON, CSV, TXT, SQLite 3)');
test('Imports sample-song-pack-pd.json cleanly', () => {
  const raw = fs.readFileSync(path.join(SAMPLES, 'sample-song-pack-pd.json'), 'utf8');
  const res = C.GM_IMPORTERS.parseJSONPack(raw, {});
  assert.strictEqual(res.type, 'songs');
  assert.strictEqual(res.songs.length, 2);
  assert(res.songs[1].title.includes('Gras ak Mizèrikòd'), 'UTF-8 Kreyol title mismatch');
  assert(res.songs[1].sections.length === 2, 'Expected 2 sections');
});

test('Imports sample-bible-pack-pd.json cleanly', () => {
  const raw = fs.readFileSync(path.join(SAMPLES, 'sample-bible-pack-pd.json'), 'utf8');
  const res = C.GM_IMPORTERS.parseJSONPack(raw, {});
  assert.strictEqual(res.type, 'bible');
  assert.strictEqual(res.verses.length, 16);
});

test('Imports sample-bible-pd.csv cleanly', () => {
  const raw = fs.readFileSync(path.join(SAMPLES, 'sample-bible-pd.csv'), 'utf8');
  const parsed = C.GM_IMPORTERS.parseCSV(raw);
  const res = C.GM_IMPORTERS.classifyAndNormalizeRows(parsed.rows, {});
  assert.strictEqual(res.type, 'bible');
  assert.strictEqual(res.verses.length, 16);
  const fr = res.verses.find(v => v.book === 'Psaumes' && v.verse === 1);
  assert(fr && fr.text.includes('Éternel'), 'French UTF-8 accent lost in CSV');
});

test('Imports sample-songbook-template.csv & groups sections into songs', () => {
  const raw = fs.readFileSync(path.join(SAMPLES, 'sample-songbook-template.csv'), 'utf8');
  const parsed = C.GM_IMPORTERS.parseCSV(raw);
  const res = C.GM_IMPORTERS.classifyAndNormalizeRows(parsed.rows, {});
  assert.strictEqual(res.type, 'songs');
  assert.strictEqual(res.songs.length, 2);
  assert.strictEqual(res.songs[0].sections.length, 3);
  assert(res.songs[0].sections[0].chords.includes('[G]'), 'Chords not preserved from CSV');
  assert(!res.songs[0].sections[0].lyrics.includes('[G]'), 'Chords leaked into TV lyrics');
});

test('Imports sample-song-pd.txt cleanly', () => {
  const raw = fs.readFileSync(path.join(SAMPLES, 'sample-song-pd.txt'), 'utf8');
  const res = C.GM_IMPORTERS.parseTXT(raw, 'sample-song-pd.txt', {});
  assert.strictEqual(res.type, 'songs');
  assert.strictEqual(res.songs[0].title, 'Holy, Holy, Holy (Sample PD)');
  assert.strictEqual(res.songs[0].key, 'D');
  assert.strictEqual(res.songs[0].sections.length, 2);
});

test('Imports real SQLite 3 DB (sample-church-pd.sqlite) — Bible + Songs + UTF-8', () => {
  const buf = fs.readFileSync(path.join(SAMPLES, 'sample-church-pd.sqlite'));
  const res = C.GM_IMPORTERS.parseSQLitePack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), {});
  assert.strictEqual(res.type, 'mixed');
  assert.strictEqual(res.verses.length, 16, 'Expected 16 verses, got ' + res.verses.length);
  assert.strictEqual(res.songs.length, 2, 'Expected 2 songs, got ' + res.songs.length);
  const fr = res.verses.find(v => v.book === 'Jean' && v.verse === 16);
  assert(fr && fr.text.includes('éternelle') && fr.text.includes('aimé'), 'French UTF-8 corrupted in SQLite');
  const ht = res.songs.find(s => s.language === 'HT/FR');
  assert(ht && ht.sections.length === 2 && ht.title.includes('Mizèrikòd'), 'Kreyol song corrupted in SQLite');
});

test('Stress-tests Multi-Page Interior B-Tree + Overflow Page SQLite 3 (181 rows)', () => {
  const buf = fs.readFileSync(path.join(SAMPLES, 'test-multipage-btree.sqlite'));
  const res = C.GM_IMPORTERS.parseSQLitePack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), {});
  assert.strictEqual(res.meta.pageSize, 1024);
  assert.strictEqual(res.verses.length, 181, 'Expected 181 rows across interior B-tree pages, got ' + res.verses.length);
  const overflow = res.verses.find(v => v.book === 'OverflowBook');
  assert(overflow, 'Overflow row missing');
  assert(overflow.text.startsWith('OVERFLOW_START '), 'Overflow start mismatch');
  assert(overflow.text.endsWith(' OVERFLOW_END'), 'Overflow end truncated or corrupt');
  assert(overflow.text.length > 2500, 'Expected >2500 chars from overflow chain, got ' + overflow.text.length);
  assert(overflow.text.includes('Grâce & Miséricorde'), 'Overflow UTF-8 mismatch');
});

console.log('\n4) Bilingual Search, Mirror Sync & Network Failover Stress Tests');
test('Diacritic-insensitive search matches French/Kreyol words without accents', () => {
  // NOTE (v1 update): the shipped seed verse list is EMPTY by design, so this test now
  // searches the imported sample Bible pack instead of GM_PUBLIC_DOMAIN_DATA.verses.
  assert.strictEqual(C.GM_PUBLIC_DOMAIN_DATA.verses.length, 0, 'Seed verse list must start EMPTY');
  const pack = C.GM_IMPORTERS.parseJSONPack(fs.readFileSync(path.join(SAMPLES, 'sample-bible-pack-pd.json'), 'utf8'), {});
  const hits = C.GM_SEARCH.searchBible(pack.verses, 'eternel', 'LSG 1910 (PD)', 'KJV (PD)');
  assert(hits.length >= 2, 'Expected >= 2 LSG matches for "eternel"');
  assert(hits[0].secondary && hits[0].secondary.translation === 'KJV (PD)', 'Missing EN pair');
});

test('Song search finds songs by number, title, book, or lyric keyword', () => {
  assert(C.GM_SEARCH.searchSongs(C.GM_PUBLIC_DOMAIN_DATA.songs, '001').length === 1);
  assert(C.GM_SEARCH.searchSongs(C.GM_PUBLIC_DOMAIN_DATA.songs, 'wretch').length === 1);
  assert(C.GM_SEARCH.searchSongs(C.GM_PUBLIC_DOMAIN_DATA.songs, 'mizèrikòd').length === 1);
  assert(C.GM_SEARCH.searchSongs(C.GM_PUBLIC_DOMAIN_DATA.songs, '', '', 'HT').length === 1);
});

test('200 rapid Live switches produce strictly monotonic seq & zero hash collisions', () => {
  let st = C.createLiveState();
  const seen = new Set([st.hash]);
  for (let i = 1; i <= 200; i++) {
    const prev = st.seq;
    st = C.patchLiveState(st, { mode: 'slide', label: 'Slide ' + i, text: 'Line ' + i });
    assert.strictEqual(st.seq, prev + 1);
    assert(!seen.has(st.hash), 'Hash collision at ' + i);
    seen.add(st.hash);
  }
});

test('Simulated 10x RTMP disconnect/reconnect storm enforces buffer cap & recovers cleanly', () => {
  const eng = new C.StreamFailoverEngine({ maxBufferBytes: 100000 });
  eng.start(); eng.onConnected();
  for (let round = 0; round < 10; round++) {
    const wait = eng.onDisconnect('Drop #' + round);
    assert(wait > 0 && wait <= 15000, 'Invalid backoff: ' + wait);
    for (let p = 0; p < 50; p++) eng.enqueuePacket(10000, p % 10 === 0);
    assert(eng.bufferedBytes <= 100000, 'Buffer exceeded cap!');
    eng.onConnected();
    assert.strictEqual(eng.state, 'LIVE');
    assert.strictEqual(eng.bufferedBytes, 0);
  }
  eng.stop();
  assert.strictEqual(eng.state, 'IDLE');
});

console.log('\n4b) v1 Update — Bible Browser, Stage & Mirror Audits');
test('Bible browser: OT/NT radio filter, book/chapter/verse columns, 66-book canon', () => {
  assert(html.includes('id="bible-filter-ot"') && html.includes('id="bible-filter-nt"'), 'Missing OT/NT radio filter');
  assert(html.includes('Old Testament / Ancien Testament') && html.includes('New Testament / Nouveau Testament'), 'Missing bilingual radio labels');
  ['bible-book-list', 'bible-chapter-list', 'bible-verse-list'].forEach(id => assert(html.includes(`id="${id}"`), 'Missing column: ' + id));
  assert.strictEqual(C.BIBLE_BOOKS_66.length, 66, 'Canon must contain exactly 66 books');
  assert.strictEqual(C.BIBLE_BOOKS_66.filter(b => b.testament === 'OT').length, 39, 'Expected 39 OT books');
  assert.strictEqual(C.BIBLE_BOOKS_66.filter(b => b.testament === 'NT').length, 27, 'Expected 27 NT books');
  assert(C.BIBLE_BOOKS_66.find(b => b.en === 'John' && b.fr === 'Jean' && b.chapters === 21), 'John/Jean canon entry wrong');
  assert(C.BIBLE_BOOKS_66.find(b => b.en === 'Genesis' && b.fr === 'Genèse' && b.chapters === 50), 'Genesis/Genèse canon entry wrong');
});
test('Stage: exactly 2 top tiles (Camera Feed + Live Preview); staging deck & program tile removed', () => {
  assert(html.includes('monitors-2'), 'Missing monitors-2 layout');
  assert(!html.includes('monitors-3'), 'Old 3-monitor layout still present');
  assert(!html.includes('LIVE / PROGRAM'), 'LIVE / PROGRAM panel still present');
  assert(!html.includes('deck-grid') && !html.includes('deck-wrap'), 'Slide deck staging box still present');
  assert(html.includes('● CAMERA FEED') && html.includes('● LIVE PREVIEW'), 'Missing Camera Feed / Live Preview tiles');
});
test('Front TVs: single mirrored program control (no separate Left/Right open buttons)', () => {
  assert(html.includes('btn-open-dual-front'), 'Missing mirrored front TV control');
  assert(!html.includes('btn-open-front-left') && !html.includes('btn-open-front-right'), 'Separate Left/Right TV buttons still present');
  assert(html.includes('btn-open-confidence'), 'Confidence view control must be preserved');
});

console.log('\n4c) No-Auth Audit — app opens straight into the workspace (owner order 2026-12-23)');
test('No auth gate, no Firebase, no cloud sync: app opens straight into main workspace', () => {
  // No gate markup or auth UI strings anywhere in the shipped page
  ['auth-gate', 'btn-auth-login', 'btn-auth-signup', 'btn-auth-verified', 'btn-auth-resend',
   'auth-setup-notice', 'auth-email', 'auth-password', 'SETUP NEEDED', 'SIGN-IN NOT CONFIGURED',
   '"config/auth-config.js"', 'auth/auth.js', 'sync/cloud-sync.js', 'firebase', 'Log In', 'Sign Up', 'Log Out', 'Sign Out'
  ].forEach(s => assert(!html.includes(s), 'Auth leftover in HTML: ' + s));
  // Auth / sync files are gone from the package
  ['auth', 'sync', path.join('config', 'auth-config.js'), 'AUTH-SETUP.txt', 'firestore.rules', 'storage.rules'
  ].forEach(f => assert(!fs.existsSync(path.join(ROOT, f)), 'Auth file still packaged: ' + f));
  // electron-builder config no longer ships them either
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  const froms = [...pkg.build.files, ...pkg.build.extraResources]
    .filter(e => typeof e === 'object').map(e => e.from);
  ['../auth', '../sync', '../AUTH-SETUP.txt'].forEach(f =>
    assert(!froms.includes(f), 'Builder still packages: ' + f));
  // The main workspace is what loads first — no gate in front of it
  assert(html.includes('id="studio"'), 'Main studio workspace missing');
  assert(html.includes('id="splash"'), 'Startup splash missing');
});

console.log('\n4d) Bundled Song Library — cesperance.com import (owner order 2026-12-23)');
test('Bundled song dataset loads: every song has collection, number, title and full lyrics', () => {
  const dataPath = path.join(ROOT, 'songs', 'songs-data.js');
  assert(fs.existsSync(dataPath), 'songs/songs-data.js missing');
  const sb = { window: {} };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(dataPath, 'utf8'), sb, { filename: 'songs/songs-data.js' });
  const rows = sb.window.GM_SONGS;
  assert(Array.isArray(rows), 'GM_SONGS is not an array');
  assert.strictEqual(rows.length, 1375, 'Expected 1375 bundled songs, got ' + rows.length);
  const perCollection = {};
  const seenKeys = new Set();
  for (const r of rows) {
    assert(Array.isArray(r) && r.length === 7, 'Row must have 7 fields: ' + JSON.stringify(r).slice(0, 80));
    const [collection, number, title, language, cSlug, sSlug, sections] = r;
    assert(collection && number && title, 'Song missing collection/number/title: ' + JSON.stringify(r).slice(0, 80));
    assert(Array.isArray(sections) && sections.length >= 1, 'Song has no sections: ' + title);
    for (const sec of sections) {
      assert(sec[0], 'Section without label in: ' + title);
      assert(typeof sec[1] === 'string' && sec[1].trim().length > 0, 'Empty lyrics in ' + title + ' [' + sec[0] + ']');
    }
    const key = cSlug + '|' + sSlug;
    assert(!seenKeys.has(key), 'Duplicate song page: ' + key);
    seenKeys.add(key);
    perCollection[collection] = (perCollection[collection] || 0) + 1;
  }
  const expected = {
    "Chant D'Espérance": 481, 'Mélodies Joyeuses': 267,
    'Haiti Chante Avec Radio Lumière': 91, 'Échos Des Élus': 82,
    'La Voix Du Réveil': 63, 'Réveillons-Nous': 164,
    "L'ombre Du Réveil": 134, "Gloire À L'Agneau": 66,
    'Réveillons-Nous Chrétiens': 27
  };
  assert.deepStrictEqual(perCollection, expected, 'Per-collection counts mismatch: ' + JSON.stringify(perCollection));
  // Spot check: Chant d'Espérance #136 with its refrain, accents intact
  const s136 = rows.find(r => r[4] === 'chant-desperance' && r[1] === '136');
  assert(s136 && s136[2] === 'Tout joyeux bénissons le Seigneur', 'Chant d\'Espérance #136 missing/wrong');
  const refrain = s136[6].find(sec => sec[0] === 'Refrain');
  assert(refrain && refrain[1].includes('Gloire à Dieu! Gloire à Dieu!'), '#136 refrain lyrics wrong');
});

test('Song search matches lyric phrases, titles and numbers across the bundled library', () => {
  const sb = { window: {} };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'songs', 'songs-data.js'), 'utf8'), sb, { filename: 'songs/songs-data.js' });
  // Convert rows to app song records exactly like bundledSongRecords() in the page
  const records = sb.window.GM_SONGS.map(r => ({
    id: 'cesp-' + r[4] + '-' + r[5], number: r[1], title: r[2], author: '', book: r[0],
    language: r[3] || 'FR', key: '',
    sections: r[6].map(sec => ({ label: /^\d+$/.test(sec[0]) ? 'Verse ' + sec[0] : sec[0], lyrics: sec[1], chords: '' })),
    _bundled: 1
  }));
  // A phrase that exists ONLY inside lyrics (not in any title)
  const byLyric = C.GM_SEARCH.searchSongs(records, 'célestes phalanges');
  assert(byLyric.some(s => s.title === 'Tout joyeux bénissons le Seigneur'), 'Lyric-phrase search missed #136');
  // Accent-insensitive: same phrase without accents must hit the same song
  const noAccent = C.GM_SEARCH.searchSongs(records, 'celestes phalanges');
  assert(noAccent.some(s => s.title === 'Tout joyeux bénissons le Seigneur'), 'Accent-insensitive lyric search missed #136');
  // Title and number search, scoped by the book filter
  assert(C.GM_SEARCH.searchSongs(records, 'Tout joyeux bénissons').some(s => s.number === '136'), 'Title search missed #136');
  // #136 exists twice in Chant d'Espérance (French + Creole parallel numbering)
  const byNumber = C.GM_SEARCH.searchSongs(records, '136', 'Chant D\'Espérance');
  assert.strictEqual(byNumber.length, 2, 'Expected both #136 songs (FR + HT), got ' + byNumber.length);
  assert(byNumber.some(s => s.title === 'Tout joyeux bénissons le Seigneur'), 'FR #136 missing from number search');
});

test('Songs wiring: dataset script tag, bundled merge, builder ships songs/', () => {
  assert(html.includes('<script src="songs/songs-data.js"></script>'), 'Missing songs-data.js script tag');
  assert(html.includes('function bundledSongRecords()'), 'Missing bundledSongRecords()');
  assert(html.includes("library.songs.filter(s => !s._bundled)"), 'saveAll must not persist bundled songs');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  const froms = [...pkg.build.files, ...pkg.build.extraResources].filter(e => typeof e === 'object').map(e => e.from);
  assert(froms.filter(f => f === '../songs').length === 2, 'Builder must ship ../songs in files + extraResources');
  assert.strictEqual(pkg.version, '2.0.2', 'Version must be 2.0.2 (owner-ordered bump 2026-12-24)');
});

console.log('\n4e) Real Electron App — No Edge/Browser Launcher Audit (owner order 2026-12-24)');
test('No .url internet shortcuts or .lnk files anywhere in the package tree', () => {
  const found = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(url|lnk)$/i.test(e.name)) found.push(path.relative(ROOT, p));
    }
  })(ROOT);
  assert.deepStrictEqual(found, [], 'Browser shortcut files found: ' + found.join(', '));
});

test('Launcher scripts never open Edge/Chrome/a browser (no msedge, no --app=, no HTML shell-open)', () => {
  const launchers = ['Launch App Church.cmd', 'Create Desktop Shortcut.ps1', 'package-windows.ps1', 'publish-update.ps1'];
  for (const f of launchers) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ['msedge', '--app=', 'microsoft\\edge', 'chrome.exe', 'google\\chrome'].forEach(bad =>
      assert(!src.toLowerCase().includes(bad), f + ' still contains browser-launch string: ' + bad));
  }
  const cmd = fs.readFileSync(path.join(ROOT, 'Launch App Church.cmd'), 'utf8');
  assert(cmd.includes('app church.exe'), 'Launcher must start the packaged Electron exe when present');
  assert(cmd.includes('electron.exe'), 'Launcher must fall back to the bundled Electron runtime (desktop project)');
  assert(!/start\s+"[^"]*"\s+"%HTML_FILE%"/.test(cmd), 'Launcher must not shell-open the HTML file in a browser');
  assert(!cmd.includes('HTML_FILE'), 'Launcher must not reference the HTML file at all');
});

test('electron-builder config: real NSIS installer, App Church identity, own icon, shortcuts', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  const b = pkg.build;
  assert.strictEqual(pkg.version, '2.0.2', 'Version must be 2.0.2 (owner-ordered bump 2026-12-24)');
  assert.strictEqual(b.appId, 'com.appchurch.desktop',
    'appId must be exactly com.appchurch.desktop (owner order 2026-12-24), got: ' + b.appId);
  assert.strictEqual(b.directories && b.directories.output, 'dist',
    'electron-builder output must be desktop/dist so the installer lands at desktop/dist/App-Church-Setup-v<version>.exe');
  assert.strictEqual(b.productName, 'App Church', 'productName must be "App Church"');
  assert.deepStrictEqual(b.win.target, ['nsis'], 'win target must be nsis only');
  assert.strictEqual(b.win.artifactName, 'App-Church-Setup-v${version}.exe',
    'artifactName must produce App-Church-Setup-v<version>.exe (App-Church-Setup-v2.0.2.exe at the current version)');
  const iconPath = path.join(ROOT, 'desktop', b.win.icon);
  assert(fs.existsSync(iconPath), 'win.icon file missing: ' + b.win.icon);
  const ico = fs.readFileSync(iconPath);
  assert.strictEqual(ico.readUInt16LE(0), 0, 'ICO reserved field must be 0');
  assert.strictEqual(ico.readUInt16LE(2), 1, 'win.icon is not a valid ICO file');
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) sizes.push(ico[6 + i * 16] || 256);
  assert(sizes.includes(16) && sizes.includes(256),
    'ICO must include 16px and 256px entries for taskbar pinning, got: ' + sizes.join(','));
  assert.strictEqual(b.nsis.oneClick, false, 'NSIS must be the assisted installer (oneClick=false)');
  assert.strictEqual(b.nsis.perMachine, false, 'NSIS must be a standard per-user install (perMachine=false)');
  assert.strictEqual(b.nsis.createDesktopShortcut, true, 'Desktop shortcut must be created');
  assert.strictEqual(b.nsis.createStartMenuShortcut, true, 'Start Menu shortcut must be created');
  assert.strictEqual(b.nsis.shortcutName, 'App Church', 'Shortcut name must be exactly "App Church"');
  assert(pkg.scripts && /electron-builder --win nsis/.test(pkg.scripts['dist:win'] || ''),
    'dist:win script must build the NSIS installer');
});

test('GitHub Actions: build-windows.yml builds the real installer and publishes it to the version-derived release', () => {
  const wfPath = path.join(ROOT, '.github', 'workflows', 'build-windows.yml');
  assert(fs.existsSync(wfPath), 'Missing .github/workflows/build-windows.yml');
  const wf = fs.readFileSync(wfPath, 'utf8');
  assert(wf.includes('name: Build Windows Installer'), 'Workflow name must be "Build Windows Installer"');
  assert(wf.includes('workflow_dispatch'), 'Workflow must allow manual runs (workflow_dispatch)');
  assert(wf.includes('contents: write'), 'Workflow needs contents: write to upload the release asset');
  assert(wf.includes('runs-on: windows-latest'), 'Workflow must build on windows-latest');
  assert(wf.includes('actions/checkout@v4'), 'Workflow must use actions/checkout@v4');
  assert(wf.includes('actions/setup-node@v4'), 'Workflow must use actions/setup-node@v4');
  assert(wf.includes('npm install'), 'Workflow must npm install the desktop project');
  assert(wf.includes('npm run dist:win'), 'Workflow must run npm run dist:win');
  assert(wf.includes('--publish never'), 'electron-builder must build only (--publish never); the gh step is the single publisher');
  assert(wf.includes('actions/upload-artifact@v4'), 'Workflow must upload the exe as an artifact');
  // The release tag is DERIVED from desktop/package.json — never hardcoded.
  assert(wf.includes('desktop/package.json') && wf.includes('ConvertFrom-Json'), 'Workflow must read the version from desktop/package.json');
  assert(wf.includes('steps.ver.outputs.tag'), 'Workflow must thread the derived tag through its steps');
  assert(wf.includes('desktop/dist/App-Church-Setup-${{ steps.ver.outputs.tag }}.exe'), 'Workflow must reference the installer via the derived tag');
  assert(!wf.includes('gh release upload v2.0.0'), 'Workflow must not hardcode "gh release upload v2.0.0"');
  assert(!/gh release upload v\d/.test(wf), 'Workflow must not hardcode any release tag in gh release upload');
  assert(wf.includes('gh release view') || wf.includes('gh release list'), 'Workflow must check whether the version release already exists');
  assert(wf.includes('gh release create "$tag"'), 'Workflow must create the version release when it is missing');
  assert(wf.includes('gh release upload "$tag"'), 'Workflow must attach the assets to the derived-tag release via gh release upload');
  assert(wf.includes('--clobber'), 'gh release upload must use --clobber so re-runs replace the asset');
  assert(wf.includes('GITHUB_TOKEN'), 'Workflow must pass GH_TOKEN from secrets.GITHUB_TOKEN');
  // Legacy release.yml must not auto-fire and fight build-windows.yml over the release
  const legacy = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
  const onBlock = legacy.split('jobs:')[0];
  assert(!/^\s+push:/m.test(onBlock), 'release.yml automatic push trigger must stay disabled');
  assert(!/tags:/m.test(onBlock), 'release.yml automatic tag trigger must stay disabled');
});

console.log('\n4f) Feature Round — Bible Chapter Transport, Platform Connect/GO LIVE, Grace & Mercy Theme + Background Import (owner orders 2026-12-24)');
test('Bible stepping: sequential chapters within a book (Psalm 23 -> 24 -> 25 -> 26)', () => {
  let pos = { book: 'Psalms', chapter: 23 };
  for (const want of [24, 25, 26]) {
    pos = C.bibleStepChapter(pos.book, pos.chapter, 1);
    assert(pos && pos.book === 'Psalms' && pos.chapter === want, `Expected Psalms ${want}, got ${JSON.stringify(pos)}`);
  }
  pos = C.bibleStepChapter('Psalms', 24, -1);
  assert(pos && pos.book === 'Psalms' && pos.chapter === 23, 'Prev from Psalm 24 must land on Psalm 23');
});

test('Bible stepping: crosses book boundaries in both directions (incl. OT -> NT)', () => {
  let n = C.bibleStepChapter('Genesis', 50, 1);
  assert(n && n.book === 'Exodus' && n.chapter === 1, 'Genesis 50 +1 must be Exodus 1');
  n = C.bibleStepChapter('Exodus', 1, -1);
  assert(n && n.book === 'Genesis' && n.chapter === 50, 'Exodus 1 -1 must be Genesis 50');
  n = C.bibleStepChapter('Malachi', 4, 1);
  assert(n && n.book === 'Matthew' && n.chapter === 1 && n.testament === 'NT', 'Malachi 4 +1 must cross into Matthew 1 (NT)');
  n = C.bibleStepChapter('Matthew', 1, -1);
  assert(n && n.book === 'Malachi' && n.chapter === 4 && n.testament === 'OT', 'Matthew 1 -1 must cross back to Malachi 4 (OT)');
});

test('Bible stepping: end stops and single-chapter books', () => {
  assert.strictEqual(C.bibleStepChapter('Genesis', 1, -1), null, 'Prev at Genesis 1 must stop (null)');
  assert.strictEqual(C.bibleStepChapter('Revelation', 22, 1), null, 'Next at Revelation 22 must stop (null)');
  let n = C.bibleStepChapter('Obadiah', 1, 1);
  assert(n && n.book === 'Jonah' && n.chapter === 1, 'Obadiah (1 chapter) +1 must be Jonah 1');
  n = C.bibleStepChapter('Jude', 1, -1);
  assert(n && n.book === '3 John' && n.chapter === 1, 'Jude (1 chapter) -1 must be 3 John 1');
  n = C.bibleStepChapter('Philemon', 1, 1);
  assert(n && n.book === 'Hebrews' && n.chapter === 1, 'Philemon (1 chapter) +1 must be Hebrews 1');
  // Full walk: Genesis 1 -> Revelation 22 in exactly (total chapters - 1) steps
  const total = C.BIBLE_BOOKS_66.reduce((a, b) => a + b.chapters, 0);
  let pos = { book: 'Genesis', chapter: 1 }, steps = 0;
  while (true) {
    const nx = C.bibleStepChapter(pos.book, pos.chapter, 1);
    if (!nx) break;
    pos = nx; steps++;
    assert(steps <= total, 'Walk overran the canon');
  }
  assert.strictEqual(steps, total - 1, `Full-canon walk must take ${total - 1} steps, took ${steps}`);
  assert(pos.book === 'Revelation' && pos.chapter === 22, 'Walk must end at Revelation 22');
});

test('Bible transport wiring: stepSlide branches to chapter stepping only in Bible mode', () => {
  assert(html.includes('function stepBibleChapter(delta)'), 'Missing stepBibleChapter()');
  assert(html.includes('function bibleModeActive()'), 'Missing bibleModeActive()');
  assert(/function stepSlide\(delta\) \{\s*\/\/ Bible mode/.test(html), 'stepSlide must check Bible mode first');
  assert(html.includes("document.getElementById('btn-prev-slide').onclick = () => stepSlide(-1);"), 'Prev button must stay wired to stepSlide');
  assert(html.includes("document.getElementById('btn-next-slide').onclick = () => stepSlide(1);"), 'Next button must stay wired to stepSlide');
  assert(html.includes('showBibleVerse(bibleBook, bibleChapter, firstVerse, wasLive)'), 'Chapter step must display the new chapter (live when it was on air)');
});

test('Grace & Mercy theme: registered, pure black, blue dove emblem, clean branding, no orange', () => {
  const th = C.GM_THEMES.find(t => t.id === 'grace-mercy');
  assert(th, 'Grace & Mercy theme missing from GM_THEMES');
  assert.strictEqual(th.name, 'Grace & Mercy');
  assert.strictEqual(th.bgTop, '#000000', 'Theme background must be pure black (top)');
  assert.strictEqual(th.bgMid, '#000000', 'Theme background must be pure black (mid)');
  assert.strictEqual(th.bgBottom, '#000000', 'Theme background must be pure black (bottom)');
  assert.strictEqual(th.brandTitle, 'Grace & Mercy', 'Branding title must be "Grace & Mercy"');
  assert.strictEqual(th.brandSub, 'Haitian Baptist Church', 'Branding sub must be "Haitian Baptist Church"');
  // v2.0.2: the emblem is the professional dove PNG (blue water tones on
  // pure black, visually verified); the hand-drawn SVG is retired to an
  // unused fallback file.
  assert.strictEqual(th.emblem, 'assets/grace-mercy-dove.png', 'Theme must reference the professional dove PNG emblem');
  const pngPath = path.join(ROOT, 'assets', 'grace-mercy-dove.png');
  assert(fs.existsSync(pngPath), 'Emblem asset missing: assets/grace-mercy-dove.png');
  assert(fs.readFileSync(pngPath).subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    'Emblem must be a real PNG file');
  // No orange anywhere in the theme definition itself
  const def = JSON.stringify(th);
  assert(!/orange|#f97316|#fb923c|#ff8c00/i.test(def), 'Theme definition contains orange');
  // Renderer draws the emblem + theme branding on the idle/branding scene
  assert(html.includes('_emblemFor'), 'Renderer must support theme emblems');
  assert(html.includes('theme.brandTitle') && html.includes('theme.brandSub'), 'Idle branding must use the theme brand title/sub');
});

test('Custom background themes: import UI, media-store persistence, selectable + removable', () => {
  assert(html.includes('id="btn-add-bg-theme"'), 'Missing "Add Background Image" button in Themes panel');
  assert(html.includes('id="bg-theme-file-input"'), 'Missing background file input');
  assert(html.includes('accept="image/*"'), 'Background input must accept images only');
  assert(html.includes('async function addCustomBgTheme(file)'), 'Missing addCustomBgTheme()');
  assert(html.includes('async function removeCustomBgTheme(id)'), 'Missing removeCustomBgTheme()');
  assert(html.includes('GM_DB.putMedia'), 'Background image must be stored via the GM_DB media store');
  assert(html.includes('GM_DB.deleteMedia'), 'Removing a background theme must delete its stored image');
  assert(html.includes('customBg: true'), 'Imported backgrounds must be flagged as customBg themes');
  assert(html.includes('data-remove-theme'), 'Custom background cards must render a remove control');
  assert(html.includes('function syncThemeBackdrop()'), 'Theme backdrop must sync to preview/program renderers');
  assert(html.includes('backdropId: bgId'), 'Custom background must ride liveState.backdropId to the mirrored outputs');
});

test('Platform readiness: honest states for GO LIVE (ready only with a real OAuth token)', () => {
  const yt = C.GM_PLATFORMS.find(p => p.id === 'youtube');
  const fb = C.GM_PLATFORMS.find(p => p.id === 'facebook');
  const ig = C.GM_PLATFORMS.find(p => p.id === 'instagram');
  assert.strictEqual(C.platformReadiness(yt, null).state, 'not-connected');
  assert.strictEqual(C.platformReadiness(yt, { connected: true, handle: '@x', mode: 'session' }).state, 'needs-setup',
    'A manually-marked connection without an OAuth token must NOT count as stream-ready');
  assert.strictEqual(C.platformReadiness(yt, { connected: true, handle: '@x', mode: 'oauth-dpapi' }).state, 'ready');
  assert.strictEqual(C.platformReadiness(fb, { connected: true, handle: 'Page', mode: 'oauth-dpapi' }).state, 'ready');
  assert.strictEqual(C.platformReadiness(ig, { connected: true, handle: 'IG', mode: 'oauth-dpapi' }).state, 'manual-only',
    'Instagram Live runs through Live Producer and must never be reported as direct-push ready');
  assert(html.includes('function renderStreamReadiness()'), 'Multistream card must render per-platform readiness');
  assert(html.includes("if (!targets.length)"), 'GO LIVE must refuse to fake a live state when nothing is ready');
});

test('OAuth manager: placeholder Client ID -> setup_needed, no browser page opened, no fake connection', () => {
  // The shipped repo intentionally has NO real config/oauth-config.json
  assert(!fs.existsSync(path.join(ROOT, 'config', 'oauth-config.json')), 'A real oauth-config.json must not be shipped');
  const oauth = require(path.join(ROOT, 'desktop', 'oauth-manager.js'));
  assert.strictEqual(oauth.isPlaceholderClientId(''), true);
  assert.strictEqual(oauth.isPlaceholderClientId('YOUR_CLIENT_ID_HERE'), true);
  assert.strictEqual(oauth.isPlaceholderClientId('1234567890-abc123.apps.googleusercontent.com'), false);
  const st = oauth.getStatus();
  for (const pid of ['youtube', 'facebook', 'twitch', 'instagram', 'tiktok']) {
    assert.strictEqual(st[pid].connected, false, pid + ' must not be connected without tokens');
    assert.strictEqual(st[pid].setupNeeded, true, pid + ' must report setupNeeded without a Client ID');
  }
  const pre = oauth.connectPreflight('facebook');
  assert.strictEqual(pre.blocked, true, 'Connect must be blocked before any browser page opens');
  assert.strictEqual(pre.result.connected, false, 'Connect must not fake a connection without a Client ID');
  assert.strictEqual(pre.result.reason, 'setup_needed', 'Expected reason setup_needed, got: ' + pre.result.reason);
  assert(/Client ID/.test(pre.result.message), 'Setup message must name the missing Client ID');
  const flowPromise = oauth.startOAuthFlow('facebook');
  assert(flowPromise && typeof flowPromise.then === 'function', 'startOAuthFlow must return a promise');
  const src = fs.readFileSync(path.join(ROOT, 'desktop', 'oauth-manager.js'), 'utf8');
  const flowBody = src.slice(src.indexOf('function startOAuthFlow'));
  assert(!flowBody.includes('loginFallback'), 'startOAuthFlow must not open the provider login fallback page');
  assert(src.includes('setup_needed'), 'OAuth manager must surface the setup_needed state');
});

test('Connect UI: setup-needed instructions modal only (no manual fake-connect exists); connected state renders the provider handle', () => {
  assert(html.includes("res.reason === 'setup_needed'"), 'Renderer must handle the setup_needed result');
  assert(html.includes("platformSetup[pid] = true"), 'Renderer must remember the setup-needed state per platform');
  assert(html.includes('Setup needed — add the church Client ID'), 'Platforms list must show the setup-needed message');
  assert(html.includes('function openOAuthModal(p, note, opts)'), 'The platform modal must remain for setup-needed instructions');
  assert(!html.includes('btn-oauth-confirm'), 'The manual "Mark Connected" fake-connect button must be gone');
  assert(!html.includes('btn-oauth-open-browser'), 'The modal sign-in button must be gone (Connect lives on the platform card)');
  assert(html.includes("'✓ Connected · ' + esc(st.handle || p.handle)"), 'Connected platforms must render with their account/channel handle');
});

console.log('\n4g) Auto-Updater — electron-updater + GitHub Releases (owner orders 2026-12-24)');
test('Updater config: electron-updater dependency + GitHub publish provider, NSIS identity unchanged', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  assert(pkg.dependencies && pkg.dependencies['electron-updater'],
    'desktop/package.json must depend on electron-updater');
  assert.deepStrictEqual(pkg.build.publish,
    [{ provider: 'github', owner: 'dodavagame-bot', repo: 'app-church' }],
    'build.publish must point electron-updater at github dodavagame-bot/app-church');
  assert.strictEqual(pkg.version, '2.0.2', 'Version must be 2.0.2 (owner-ordered bump 2026-12-24)');
  assert.strictEqual(pkg.build.appId, 'com.appchurch.desktop', 'appId must stay com.appchurch.desktop');
  assert.strictEqual(pkg.build.win.artifactName, 'App-Church-Setup-v${version}.exe',
    'artifactName must stay App-Church-Setup-v${version}.exe');
  assert.strictEqual(pkg.build.nsis.oneClick, false, 'NSIS must stay the assisted installer (oneClick=false)');
});

test('Updater main-process wiring: IPC channels, events, UI-driven download, quitAndInstall', () => {
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
  assert(main.includes("require('electron-updater')"), 'main.js must require electron-updater');
  for (const ch of ['gm:update-check', 'gm:update-download', 'gm:update-install', 'gm:get-version', 'gm:update-status']) {
    assert(main.includes(ch), 'main.js missing updater channel: ' + ch);
  }
  for (const ev of ['checking-for-update', 'update-available', 'update-not-available', 'download-progress', 'update-downloaded']) {
    assert(main.includes("'" + ev + "'"), 'main.js missing autoUpdater event: ' + ev);
  }
  assert(/autoDownload\s*=\s*false/.test(main), 'autoDownload must be false (the UI drives the download)');
  assert(/autoInstallOnAppQuit\s*=\s*false/.test(main), 'autoInstallOnAppQuit must be false');
  assert(main.includes('quitAndInstall(false, true)'),
    'Install must use quitAndInstall(false, true): guided install + relaunch after');
  const pre = fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8');
  for (const fn of ['checkForUpdates', 'downloadUpdate', 'installUpdate', 'getAppVersion', 'onUpdateStatus']) {
    assert(pre.includes(fn), 'preload.js missing bridge method: ' + fn);
  }
});

test('Updater error mapping: offline vs rate-limited vs no-release vs not-installed are distinct and human', () => {
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
  assert(main.includes('you appear to be offline'), 'Offline error message missing');
  assert(main.includes('rate-limiting update checks'), 'Rate-limit error message missing (must differ from offline)');
  assert(main.includes('No published release was found'), 'No-release error message missing');
  assert(main.includes('running unpacked'), 'Not-installed fallback message missing');
  assert(main.includes('app-update\\.yml') || main.includes('app-update.yml'),
    'Error mapper must detect the missing app-update.yml (unpacked/portable) case');
  assert(main.includes('updaterErrorInfo'), 'main.js must route updater errors through updaterErrorInfo');
});

test('Updater UI: status-bar button + status line + settings entry, identical in both HTML copies', () => {
  const docsHtml = fs.readFileSync(path.join(ROOT, 'docs', 'app church.html'), 'utf8');
  assert.strictEqual(docsHtml, html, 'docs/app church.html must stay byte-identical to app church.html');
  for (const id of ['btn-check-updates', 'update-status', 'status-version', 'btn-check-updates-settings', 'settings-update-status', 'settings-version']) {
    assert(html.includes(`id="${id}"`), 'Missing updater UI element: ' + id);
  }
  assert(html.includes('Check for Updates'), 'Update button label missing');
  assert(html.includes('Restart & Install'), 'Ready-to-install button state missing');
  assert(html.includes('App Church v2.0.2'), 'Current version must be shown in the status bar');
  assert(html.includes('onUpdateStatus'), 'Renderer must subscribe to updater status events');
  assert(html.includes('installed Windows app'), 'Browser/no-bridge fallback message missing');
});

test('Updater pipeline: build-windows.yml uploads latest.yml + blockmap to the version release', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-windows.yml'), 'utf8');
  assert(wf.includes('desktop/dist/latest.yml'), 'Workflow must upload desktop/dist/latest.yml (updater metadata)');
  assert(wf.includes('*.exe.blockmap'), 'Workflow must upload the installer .exe.blockmap');
  assert(wf.includes('gh release upload "$tag"'), 'Workflow must attach assets to the version-derived release');
  assert(wf.includes('--clobber'), 'Release upload must keep --clobber');
  assert(wf.includes('$yml = "desktop/dist/latest.yml"') && /was not produced by electron-builder/.test(wf) && /in-app updater depends on latest\.yml/.test(wf),
    'Workflow must fail clearly if latest.yml is missing');
});

console.log('\n4h) SEO, Pages Landing Page & Stable Download Alias (owner orders 2026-12-24)');
const ALIAS_URL = 'https://github.com/dodavagame-bot/app-church/releases/latest/download/App-Church-Setup.exe';
const PAGES_URL = 'https://dodavagame-bot.github.io/app-church/';

test('README: H1 "App Church Dodava" + alias download link at the very top', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const lines = readme.split('\n').filter(l => l.trim().length > 0);
  assert.strictEqual(lines[0].trim(), '# App Church Dodava', 'README must start with the H1 "# App Church Dodava"');
  assert(readme.includes('App Church Dodava — Free church presentation software for Windows 11.'),
    'README missing the one-line description');
  const aliasIdx = readme.indexOf(ALIAS_URL);
  assert(aliasIdx > -1, 'README missing the stable alias download URL');
  assert(aliasIdx < readme.indexOf('## Install'), 'Alias download link must sit at the top, before the Install section');
  assert(readme.includes('Download Latest Windows Installer'), 'README missing the prominent download heading');
  assert(readme.includes('https://github.com/dodavagame-bot/app-church/releases/download/v2.0.2/App-Church-Setup-v2.0.2.exe'),
    'README missing the direct versioned v2.0.2 installer link');
  assert(readme.includes('More info'), 'README install steps must include the SmartScreen "More info" note');
  assert(!/app-church\.zip/.test(readme), 'README must not link the retired app-church.zip asset');
});

test('Pages landing page (docs/index.html): SEO title, meta description, OG tags', () => {
  const page = fs.readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
  assert(page.includes('<title>App Church Dodava - Download</title>'), 'Landing page <title> wrong');
  assert(page.includes('<meta name="description" content="App Church Dodava — free church presentation software for Windows 11.'),
    'Landing page meta description missing/wrong');
  assert(page.includes('<meta property="og:title" content="App Church Dodava - Download">'), 'og:title missing/wrong');
  assert(page.includes('<meta property="og:type" content="website">'), 'og:type missing');
  assert(page.includes('<meta property="og:url" content="' + PAGES_URL + '">'), 'og:url missing/wrong');
  assert(page.includes('<meta property="og:image" content="' + PAGES_URL + 'assets/logo-circle.png">'), 'og:image missing/wrong');
  assert(/<meta property="og:description" content="App Church Dodava/.test(page), 'og:description missing');
  assert(!/<script[^>]+src\s*=\s*["']https?:/i.test(page) && !/<link[^>]+href\s*=\s*["']https?:/i.test(page),
    'Landing page must be standalone (no external CSS/JS dependencies)');
});

test('Pages landing page: big Download button starts on the releases page; version auto-fills with fallback', () => {
  const page = fs.readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
  assert(page.includes('id="download-btn" href="https://github.com/dodavagame-bot/app-church/releases/latest"'),
    'Download button initial href must be the latest-release PAGE (never a guessed asset URL, so it cannot 404)');
  assert(page.includes(ALIAS_URL), 'Stable alias URL must remain in the page as the API-failure fallback href');
  assert(page.includes('Download for Windows'), 'Big "Download for Windows" button label missing');
  assert(!page.includes('releases/latest/download/app-church.zip'), 'Landing page must not link the retired app-church.zip asset');
  assert(page.includes('https://api.github.com/repos/dodavagame-bot/app-church/releases/latest'),
    'Version line must fetch the latest release from the GitHub API');
  assert(page.includes('Latest version: v2.0.2'), 'Static fallback "Latest version: v2.0.2" missing');
  assert(page.includes('tag_name'), 'Version script must display the release tag_name');
  assert(page.includes('https://github.com/dodavagame-bot/app-church/releases'), '"View all releases" link missing');
  assert(page.includes('More info'), 'Install steps must include the SmartScreen "More info" note');
});

test('Pages landing page: download button resolves the real installer via the GitHub API (404 fix)', () => {
  const page = fs.readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
  // Fetches the latest release JSON from the GitHub API (no auth).
  assert(page.includes("fetch(API_URL") || page.includes('fetch("https://api.github.com/repos/dodavagame-bot/app-church/releases/latest"') || page.includes("fetch('https://api.github.com/repos/dodavagame-bot/app-church/releases/latest'"),
    'Page must fetch the latest release from the GitHub API');
  assert(page.includes('https://api.github.com/repos/dodavagame-bot/app-church/releases/latest'),
    'GitHub API latest-release endpoint missing');
  assert(page.includes("'Accept': 'application/vnd.github+json'") || page.includes('"Accept": "application/vnd.github+json"'),
    'API fetch must send the GitHub Accept header');
  // Asset selection preference: versioned installer first, then the alias, then any .exe.
  assert(page.includes('/^App-Church-Setup-v.*\\.exe$/'),
    'Asset picker must prefer the versioned installer via /^App-Church-Setup-v.*\\.exe$/');
  assert(page.includes("a.name === 'App-Church-Setup.exe'") || page.includes('a.name === "App-Church-Setup.exe"'),
    'Asset picker must fall back to the exact alias name App-Church-Setup.exe');
  assert(page.includes('/\\.exe$/'), 'Asset picker must have the generic .exe fallback (never .blockmap/.zip)');
  // The button is upgraded to the asset's real browser_download_url.
  assert(page.includes('browser_download_url'), 'Button href must be set from the asset browser_download_url');
  assert(page.includes('btn.href = asset.browser_download_url'), 'Button must be wired to the fetched asset URL');
  // tag_name (+ size) is displayed.
  assert(page.includes('rel.tag_name') && page.includes('Latest version: '),
    'Fetched tag_name must be displayed as the latest version');
  assert(page.includes('asset.size'), 'Asset size must be displayed when available');
  // Fallback chain: on failure the href becomes the alias URL and the note
  // (linking to the releases/latest page) is revealed — never a bare 404.
  assert(page.includes('btn.href = ALIAS_URL'), 'Failure fallback must set the button href to the alias URL');
  assert(page.includes('id="download-note"'), 'Fallback note element missing');
  assert(page.includes('See all releases on GitHub'), 'Fallback note must link "See all releases on GitHub"');
  assert(page.includes('.catch(applyFallback)'), 'Fetch errors (offline / rate-limit) must route to the fallback');
});

test('docs/robots.txt + docs/sitemap.xml target the Pages root', () => {
  const robots = fs.readFileSync(path.join(ROOT, 'docs', 'robots.txt'), 'utf8');
  assert(/User-agent:\s*\*/.test(robots) && /Allow:\s*\//.test(robots), 'robots.txt must allow all crawlers');
  assert(robots.includes('Sitemap: ' + PAGES_URL + 'sitemap.xml'), 'robots.txt must reference the sitemap URL');
  const sitemap = fs.readFileSync(path.join(ROOT, 'docs', 'sitemap.xml'), 'utf8');
  assert(sitemap.includes('<loc>' + PAGES_URL + '</loc>'), 'sitemap.xml must list the Pages root URL');
  assert(sitemap.includes('<changefreq>monthly</changefreq>'), 'sitemap.xml changefreq must be monthly');
  assert(sitemap.includes('<priority>1.0</priority>'), 'sitemap.xml priority must be 1.0');
});

test('Workflow: stable alias App-Church-Setup.exe copied + uploaded, latest.yml steps intact', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-windows.yml'), 'utf8');
  assert(wf.includes('App-Church-Setup-v*.exe'), 'Alias step must find the versioned installer by pattern (no hardcoded version)');
  assert(/Copy-Item[^\n]*App-Church-Setup\.exe/.test(wf), 'Alias step must Copy-Item to App-Church-Setup.exe');
  assert(wf.includes('desktop/dist/App-Church-Setup.exe'), 'Alias must be in the artifact + release upload lists');
  const ghLine = wf.split('\n').find(l => l.includes('gh release upload')) || wf;
  assert(wf.includes('"desktop/dist/App-Church-Setup.exe"'), 'gh release upload must include the alias asset');
  assert(wf.includes('desktop/dist/latest.yml') && wf.includes('*.exe.blockmap'),
    'latest.yml + blockmap steps from the updater round must stay intact');
  assert(!/(Set-Content|Add-Content|Out-File)[^\n]*latest\.yml/.test(wf),
    'Workflow must never edit latest.yml contents (electron-builder generates it; the alias stays out of it)');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  assert.strictEqual(pkg.build.win.artifactName, 'App-Church-Setup-v${version}.exe',
    'electron-builder win.artifactName must stay versioned (updater depends on it)');
});

console.log('\n4i) v2.0.1 Round — Grace & Mercy Screen Clearing, Browser OAuth Only, Multi-Platform GO LIVE (owner orders 2026-12-24 17:12 EST)');
test('Grace & Mercy scene patch: clears any slide and selects the emblem scene', () => {
  const patch = C.graceMercyScenePatch();
  assert.strictEqual(patch.themeId, 'grace-mercy');
  assert.strictEqual(patch.mode, 'idle', 'Emblem scene must be the idle/branding scene');
  assert.strictEqual(patch.scene, 'idle');
  assert.strictEqual(patch.backdropId, 'grace-mercy', 'Emblem scene must carry the explicit backdropId marker');
  assert.strictEqual(patch.text, ''), assert.strictEqual(patch.sub, ''), assert.strictEqual(patch.chords, '');
  assert.strictEqual(patch.isBible, false);
  assert.strictEqual(patch.blackout, false);
  // Apply it over a live Bible verse: the verse is gone from the state.
  let st = C.createLiveState();
  st = C.patchLiveState(st, { mode: 'slide', scene: 'slides', label: 'Psaumes 23:1', text: 'L\'Éternel est mon berger', sub: 'The LORD is my shepherd', isBible: true, themeId: 'sunday-service', backdropId: 'bgimg-x' });
  st = C.patchLiveState(st, C.graceMercyScenePatch());
  assert.strictEqual(st.mode, 'idle');
  assert.strictEqual(st.text, '', 'Verse text must be cleared');
  assert.strictEqual(st.sub, '', 'Verse sub-text must be cleared');
  assert.strictEqual(st.themeId, 'grace-mercy');
  assert.strictEqual(st.backdropId, 'grace-mercy');
  assert.strictEqual(st.isBible, false, 'Bible state must be exited');
});

test('Grace & Mercy: a verse can be shown after the theme, and re-applying the theme clears it again', () => {
  let st = C.patchLiveState(C.createLiveState(), C.graceMercyScenePatch());
  // Verse click after the theme: the screen switches to the verse.
  st = C.patchLiveState(st, { mode: 'slide', scene: 'slides', label: 'Jean 3:16', text: 'Car Dieu a tant aimé le monde', sub: 'For God so loved the world', isBible: true });
  assert.strictEqual(st.mode, 'slide');
  assert(st.text.includes('Dieu'), 'Verse must be on screen after the theme');
  // Clicking the Grace & Mercy theme again erases the verse again.
  st = C.patchLiveState(st, C.graceMercyScenePatch());
  assert.strictEqual(st.mode, 'idle');
  assert.strictEqual(st.text, '', 'Re-applying the theme must clear the verse again');
  assert.strictEqual(st.backdropId, 'grace-mercy');
});

test('Grace & Mercy wiring: theme selection routes through applyThemeSelection and clears Bible mode + deck', () => {
  assert(html.includes('function applyThemeSelection(id)'), 'Missing applyThemeSelection()');
  assert(html.includes("if (id === 'grace-mercy')"), 'applyThemeSelection must special-case the grace-mercy theme');
  assert(html.includes('pushLive(C.graceMercyScenePatch())'), 'Grace & Mercy apply must push the cleared emblem scene live');
  assert(html.includes('bibleMode = false;'), 'Grace & Mercy apply must exit Bible mode');
  assert(/applyThemeSelection\(el\.dataset\.tid\)/.test(html), 'Theme grid cards must route through applyThemeSelection');
  assert(html.includes('applyThemeSelection(id);'), 'Preset chips must route through applyThemeSelection');
  assert(html.includes("bgId === 'grace-mercy'"), 'syncThemeBackdrop must treat the grace-mercy marker as no image backdrop');
  assert(html.includes("id === 'grace-mercy') { renderer.setBackdrop(null); return; }"), 'Output views must clear any image backdrop for the emblem scene');
  assert(html.includes("theme.id === 'grace-mercy' ? theme.accent : theme.text"), 'Emblem scene must draw the church name in blue (theme accent)');
});

test('Streaming panel: NO manual inputs — no stream key, no RTMP URL, no channel-name field, no advanced menu', () => {
  ['id="rtmp-url"', 'id="rtmp-key"', 'id="oauth-handle-input"', 'Advanced (Manual RTMP', 'Manual RTMP',
   'btn-copy-ffmpeg', 'btn-sim-drop', 'Mark Connected', 'backupRtmp'
  ].forEach(s => assert(!html.includes(s), 'Manual streaming leftover in HTML: ' + s));
  // Platform cards carry only name, status and a Connect/Disconnect button.
  assert(html.includes("${ok ? 'Disconnect' : 'Connect'}"), 'Platform cards must toggle Connect / Disconnect');
  assert(html.includes('function disconnectPlatform(pid)'), 'Missing disconnectPlatform()');
  assert(html.includes('native.oauthDisconnect(pid)'), 'Disconnect must clear the native OAuth token');
  assert(html.includes('function startPlatformConnect(pid)'), 'Missing startPlatformConnect()');
  assert(html.includes('native.oauthConnect(pid)'), 'Connect must run the native browser OAuth flow');
});

test('OAuth manager: loopback callback serves the exact Connected page; failure pages stay failures', () => {
  const src = fs.readFileSync(path.join(ROOT, 'desktop', 'oauth-manager.js'), 'utf8');
  assert(src.includes('Connected! You can now go back to App Church.'), 'Callback success page must say exactly "Connected! You can now go back to App Church."');
  assert(src.includes("'/oauth/callback'") && src.includes("'/callback'"), 'Loopback server must handle /oauth/callback and the /callback alias');
  assert(src.includes('http.createServer'), 'OAuth flow must run the local loopback callback server');
  assert(src.includes('shell.openExternal'), 'Connect must open the platform OAuth page in the default browser');
  assert(src.includes('Connection failed.'), 'Callback failures must serve a plain failure page');
  assert(src.includes('oauth2.googleapis.com/revoke') && src.includes('id.twitch.tv/oauth2/revoke'),
    'Disconnect must best-effort revoke the provider token');
  // TikTok rides the same framework with its official client_key/JSON exchange.
  assert(src.includes("'client_key'"), 'TikTok authorize must use client_key');
  assert(src.includes('client_key: cfg.clientId'), 'TikTok token exchange must send client_key');
  const oauth = require(path.join(ROOT, 'desktop', 'oauth-manager.js'));
  for (const pid of ['youtube', 'facebook', 'twitch', 'instagram', 'tiktok']) {
    const pre = oauth.connectPreflight(pid);
    assert.strictEqual(pre.blocked, true, pid + ': placeholder Client ID must block Connect');
    assert.strictEqual(pre.result.reason, 'setup_needed', pid + ': expected setup_needed');
  }
});

test('GO LIVE plan: every ready platform streams; manual-only never blocks; refusal is generic', () => {
  const plats = C.GM_PLATFORMS;
  const ready = { connected: true, handle: '@x', mode: 'oauth-dpapi' };
  // Only Twitch ready -> Twitch only, and nothing in the plan mentions YouTube.
  let plan = C.goLivePlan(plats, { twitch: ready });
  assert.strictEqual(JSON.stringify(plan.targetIds), JSON.stringify(['twitch']), 'Only-Twitch-ready must target Twitch alone');
  assert.strictEqual(plan.refusal, '');
  assert(!JSON.stringify(plan).includes('YouTube'), 'Plan with only Twitch ready must not mention YouTube');
  // All push-capable platforms ready -> all stream together; Instagram is a note, not a target.
  plan = C.goLivePlan(plats, { youtube: ready, facebook: ready, twitch: ready, instagram: ready, tiktok: ready });
  assert.strictEqual(JSON.stringify(plan.targetIds.slice().sort()), JSON.stringify(['facebook', 'twitch', 'youtube']),
    'All ready platforms must stream simultaneously');
  assert.strictEqual(plan.notes.length, 2, 'Instagram + TikTok must be reported as manual-only notes');
  assert(plan.notes.every(n => /Live Producer|LIVE Studio|Live starts/.test(n)), 'Manual-only notes must explain the Live Producer route');
  // Nothing connected -> one generic refusal, no platform demanded.
  plan = C.goLivePlan(plats, {});
  assert.strictEqual(plan.targets.length, 0);
  assert(plan.refusal.length > 0, 'Zero-ready plan must carry a refusal reason');
  assert(!/YouTube|Twitch|Facebook/.test(plan.refusal), 'Refusal must be generic — never demand a specific platform');
  // Renderer wiring: GO LIVE consumes the plan and pushes every target at once.
  assert(html.includes('C.goLivePlan(C.GM_PLATFORMS, connectedAccounts)'), 'GO LIVE must use GM_CORE.goLivePlan');
  assert(html.includes('native.startMultistream({ targets: plan.targetIds, rtmpUrls })'), 'GO LIVE must start all planned targets in one multistream call');
  assert(html.includes('toast(plan.refusal, \'warn\')'), 'GO LIVE must surface the generic refusal once');
});

test('Version 2.0.2: package.json, status bar, README + Pages fallback all track the bump', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, '2.0.2', 'desktop/package.json version must be 2.0.2');
  assert.strictEqual(pkg.build.win.artifactName, 'App-Church-Setup-v${version}.exe',
    'artifactName template must stay versioned (produces App-Church-Setup-v2.0.2.exe)');
  assert(html.includes('App Church v2.0.2'), 'Status bar must show App Church v2.0.2');
  assert(html.includes("VERSION: '2.0.2'"), 'GM_CONSTANTS.VERSION must be 2.0.2');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert(readme.includes('releases/download/v2.0.2/App-Church-Setup-v2.0.2.exe'), 'README versioned link must track v2.0.2');
  assert(readme.includes('releases/latest/download/App-Church-Setup.exe'), 'README stable alias link must stay unchanged');
  const page = fs.readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
  assert(page.includes('Latest version: v2.0.2'), 'Pages static fallback must say "Latest version: v2.0.2"');
  const notes = fs.readFileSync(path.join(ROOT, 'RELEASE_NOTES.md'), 'utf8');
  assert(/Grace & Mercy/.test(notes) && /OAuth/.test(notes) && /Go Live/i.test(notes),
    'RELEASE_NOTES.md must brief the release notes the workflow publishes');
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-windows.yml'), 'utf8');
  assert(wf.includes('RELEASE_NOTES.md'), 'Workflow must use RELEASE_NOTES.md when creating a new release');
});

console.log('\n4j) v2.0.2 Round — Professional Dove PNG, Connect Always Opens the Browser (owner orders 2026-12-24 18:13 EST)');
test('Dove emblem: idle scene renders the professional PNG in both HTML copies; PNG ships in assets/ and docs/assets/', () => {
  assert(html.includes("emblem: 'assets/grace-mercy-dove.png'"), 'Grace & Mercy theme must use the professional dove PNG');
  assert(!html.includes("emblem: 'assets/grace-mercy-dove.svg'"), 'The hand-drawn SVG must no longer be the theme emblem');
  const docsHtml = fs.readFileSync(path.join(ROOT, 'docs', 'app church.html'), 'utf8');
  assert(docsHtml.includes("emblem: 'assets/grace-mercy-dove.png'"), 'docs/ copy of the app must use the dove PNG too');
  const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  for (const rel of ['assets/grace-mercy-dove.png', 'docs/assets/grace-mercy-dove.png']) {
    const f = path.join(ROOT, rel);
    assert(fs.existsSync(f), 'Missing dove PNG: ' + rel);
    assert(fs.readFileSync(f).subarray(0, 4).equals(pngHead), rel + ' is not a real PNG');
  }
  assert(fs.existsSync(path.join(ROOT, 'assets', 'grace-mercy-dove.svg')), 'The SVG must stay in the repo as an unused fallback');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  assert(JSON.stringify(pkg.build.extraResources).includes('"../assets"'),
    'extraResources must ship the whole assets/ folder (dove PNG included)');
});

test('Connect chain: renderer -> preload -> main -> oauth-manager hops all match', () => {
  const preload = fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
  const mgr = fs.readFileSync(path.join(ROOT, 'desktop', 'oauth-manager.js'), 'utf8');
  assert(html.includes('native.oauthConnect(pid)'), 'Renderer Connect must call churchNative.oauthConnect');
  assert(preload.includes("oauthConnect: (platform) => ipcRenderer.invoke('gm:oauth-connect', platform)"),
    'Preload must bridge oauthConnect to gm:oauth-connect');
  assert(main.includes("ipcMain.handle('gm:oauth-connect'"), 'Main must handle gm:oauth-connect');
  assert(main.includes('oauth.startConnect(pid)'),
    'Main must route Connect through oauth.startConnect (the v2.0.1 route into startOAuthFlow dead-ended at the preflight modal)');
  assert(mgr.includes('async function startConnect(pid)'), 'oauth-manager must provide the startConnect dispatcher');
  assert(mgr.includes('shell.openExternal'), 'oauth-manager must open pages via shell.openExternal');
});

test('Client ID save path: in-app field + Save wired through preload + main into the app config store', () => {
  const preload = fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
  const mgr = fs.readFileSync(path.join(ROOT, 'desktop', 'oauth-manager.js'), 'utf8');
  assert(html.includes('data-save-client-id'), 'Platform card must render a Save button for the Client ID');
  assert(html.includes('data-client-id-for'), 'Platform card must render the Client ID text field');
  assert(html.includes('Browser opened: create the free app ID there, paste it here once.'),
    'Setup panel must carry the exact guidance text');
  assert(html.includes('native.oauthSaveClientId(pid, val)'), 'Save must go through the native bridge');
  assert(preload.includes("oauthSaveClientId: (platform, clientId) => ipcRenderer.invoke('gm:oauth-save-client-id', platform, clientId)"),
    'Preload must bridge oauthSaveClientId to gm:oauth-save-client-id');
  assert(main.includes("ipcMain.handle('gm:oauth-save-client-id'"), 'Main must handle gm:oauth-save-client-id');
  assert(main.includes('oauth.saveClientId(pid, clientId)'), 'Main must call oauth.saveClientId');
  assert(mgr.includes('function saveClientId(pid, clientId)'), 'oauth-manager must implement saveClientId');
  // The setup-needed result must NOT open the old modal dead end anymore:
  const at = html.indexOf("res.reason === 'setup_needed'");
  assert(at >= 0, 'Renderer must handle the setup_needed result');
  assert(!html.slice(at, at + 800).includes('openOAuthModal'),
    'setup_needed must expand the in-card Client ID panel, not the modal');
});

test('Developer console map: every platform points at its official app-registration page', () => {
  const oauth = require(path.join(ROOT, 'desktop', 'oauth-manager.js'));
  assert.deepStrictEqual(oauth.DEV_CONSOLE_URLS, {
    youtube: 'https://console.cloud.google.com/apis/credentials',
    facebook: 'https://developers.facebook.com/apps/',
    instagram: 'https://developers.facebook.com/apps/',
    twitch: 'https://dev.twitch.tv/console/apps',
    tiktok: 'https://developers.tiktok.com/'
  });
});

test('OAuth behavior probe: unconfigured Connect opens the developer console; saveClientId persists; configured Connect opens the authorize URL', () => {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-oauth-probe-'));
  const probeSrc = [
    "'use strict';",
    "const Module = require('module');",
    "const fs = require('fs');",
    "const path = require('path');",
    "const http = require('http');",
    "const home = process.argv[3];",
    "const opened = [];",
    "const fakeElectron = {",
    "  app: { getPath: () => home },",
    "  shell: { openExternal: async (url) => { opened.push(url); return true; } },",
    "  safeStorage: null",
    "};",
    "const origLoad = Module._load;",
    "Module._load = function (req) {",
    "  if (req === 'electron') return fakeElectron;",
    "  return origLoad.apply(this, arguments);",
    "};",
    "process.chdir(home);",
    "const oauth = require(process.argv[2]);",
    "Module._load = origLoad;",
    "(async () => {",
    "  const out = {};",
    "  opened.length = 0;",
    "  const r1 = await oauth.startConnect('twitch');",
    "  out.unconfigured = { reason: r1.reason, opened: opened.slice(), devConsoleUrl: r1.devConsoleUrl, message: r1.message };",
    "  const sv = oauth.saveClientId('twitch', 'twitch-real-client-id-123');",
    "  out.save = { ok: sv.ok, configured: sv.configured };",
    "  out.statusAfterSave = oauth.getConfigStatus().twitch;",
    "  out.savedFileExists = fs.existsSync(path.join(home, 'oauth-config.json'));",
    "  opened.length = 0;",
    "  const p = oauth.startConnect('twitch');",
    "  for (let i = 0; i < 60 && !opened.length; i++) await new Promise(r => setTimeout(r, 100));",
    "  out.configuredOpened = opened.slice();",
    "  await new Promise((resolve) => {",
    "    const req = http.get('http://127.0.0.1:48123/oauth/callback?error=access_denied&state=probe', (res) => { res.resume(); res.on('end', resolve); });",
    "    req.on('error', resolve);",
    "  });",
    "  const r3 = await p;",
    "  out.configuredResult = { connected: r3.connected, reason: r3.reason };",
    "  console.log(JSON.stringify(out));",
    "  process.exit(0);",
    "})().catch((e) => { console.error('PROBE ERROR', e && e.message); process.exit(3); });"
  ].join('\n');
  const probePath = path.join(tmp, 'probe.js');
  fs.writeFileSync(probePath, probeSrc);
  try {
    const out = execFileSync(process.execPath,
      [probePath, path.join(ROOT, 'desktop', 'oauth-manager.js'), tmp],
      { timeout: 30000, encoding: 'utf8' });
    const r = JSON.parse(out.trim().split('\n').pop());
    // Unconfigured: Connect opens the Twitch developer console, not a menu.
    assert.strictEqual(r.unconfigured.reason, 'setup_needed');
    assert.deepStrictEqual(r.unconfigured.opened, ['https://dev.twitch.tv/console/apps'],
      'Unconfigured Connect must open the developer console in the browser');
    assert.strictEqual(r.unconfigured.devConsoleUrl, 'https://dev.twitch.tv/console/apps');
    assert.strictEqual(r.unconfigured.message, 'Browser opened: create the free app ID there, paste it here once.');
    // Save: persists into the app config store and flips the platform to configured.
    assert.strictEqual(r.save.ok, true, 'saveClientId must accept a real-looking Client ID');
    assert.strictEqual(r.save.configured, true, 'Platform must report configured right after save');
    assert.strictEqual(r.savedFileExists, true, 'saveClientId must write the userData oauth-config.json');
    assert.strictEqual(r.statusAfterSave.configured, true, 'getConfigStatus must see the saved Client ID');
    // Configured: Connect opens the official authorize URL with the saved ID + loopback redirect.
    assert.strictEqual(r.configuredOpened.length, 1, 'Configured Connect must open exactly one browser page');
    const url = r.configuredOpened[0];
    assert(url.startsWith('https://id.twitch.tv/oauth2/authorize'), 'Configured Connect must open the Twitch authorize URL, got: ' + url);
    assert(url.includes('client_id=twitch-real-client-id-123'), 'Authorize URL must carry the saved Client ID');
    assert(url.includes('redirect_uri=http%3A%2F%2F127.0.0.1%3A48123%2Foauth%2Fcallback'),
      'Authorize URL must use the loopback redirect');
    // The denied callback resolves as a failure — never a fake connection.
    assert.strictEqual(r.configuredResult.connected, false);
    assert.strictEqual(r.configuredResult.reason, 'access_denied');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

console.log('\n5) Licensing & Branding Checks');
test('Contains Grace and Mercy Tampa branding, ICO icon, folders & 5 platforms', () => {
  assert(html.includes('Grace &amp; Mercy Haitian Baptist Church'), 'Missing full church branding');
  assert(html.includes('Bring the Gospel to Your Door.'), 'Missing tagline');
  assert(html.includes('@graceandmercy011'), 'Missing YouTube handle');
  assert(html.includes('Public Domain'), 'Missing Public Domain disclosure');
  assert(fs.existsSync(path.join(ROOT, 'assets', 'app-church.ico')), 'Missing Windows ICO file');
  ['songs', 'bibles', 'themes', 'recordings', 'docs', 'config'].forEach(f => {
    assert(fs.existsSync(path.join(ROOT, f)), 'Missing folder: ' + f);
  });
  assert(fs.existsSync(path.join(ROOT, 'docs', 'index.html')), 'Missing GitHub Pages index.html');
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
if (failed > 0) {
  console.log('\nFailures:', failures);
  process.exit(1);
}
