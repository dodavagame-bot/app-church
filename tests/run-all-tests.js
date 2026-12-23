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
  const hits = C.GM_SEARCH.searchBible(C.GM_PUBLIC_DOMAIN_DATA.verses, 'eternel', 'LSG 1910 (PD)', 'KJV (PD)');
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
