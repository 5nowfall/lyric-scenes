import { fetchLyrics, buildPhrases, DEMO } from './lyrics.js';
import * as Spotify from './spotify.js';

const $ = (id) => document.getElementById(id);
const store = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

const MIN_FLIP_MS = 700; // never flash black<->white faster than ~1.4 times a second (comfortable, and well under the photosensitivity limit)

const S = {
  mode: 'idle',                         // idle | demo | spotify
  clientId: store.get('clientId', ''),
  offsetMs: store.get('offGlobal', 0),  // lyric timing nudge; global default, overridden per song
  anchor: null,                         // smoothed Spotify clock: { id, progress, at, playing }
  track: null, trackId: null,
  phrases: [], hasLyrics: false, diff: null,
  demoStart: 0, curPhrase: -1, shownPhrase: -2,
  themeMode: store.get('themeMode', 'flip'), isDark: true, lastFlip: 0,
  pollTimer: null
};

// ---------- the song clock (ms) ----------
function songTime() {
  if (S.mode === 'demo') return ((performance.now() - S.demoStart) % DEMO.durationMs) + S.offsetMs;
  const A = S.anchor;
  if (S.mode === 'spotify' && A) return A.progress + (A.playing ? performance.now() - A.at : 0) + S.offsetMs;
  return 0;
}
const isActive = () => S.mode === 'demo' || (S.mode === 'spotify' && S.anchor?.playing);

// Fold a fresh Spotify reading into the clock. Small errors are corrected gently (no jumping text);
// seeks, pauses and track changes snap straight to the new position.
function feedClock(p) {
  const A = S.anchor;
  if (!A || A.id !== p.id || A.playing !== p.isPlaying) { S.anchor = { id: p.id, progress: p.progressMs, at: p.at, playing: p.isPlaying }; return; }
  const predicted = A.progress + (A.playing ? p.at - A.at : 0), err = p.progressMs - predicted;
  if (Math.abs(err) > 450) S.anchor = { id: p.id, progress: p.progressMs, at: p.at, playing: p.isPlaying };
  else A.progress += err * 0.3;
}

// ---------- black / white ----------
function applyTheme(dark) { S.isDark = dark; document.body.classList.toggle('dark', dark); document.body.classList.toggle('light', !dark); }
function nextTheme() {
  const now = performance.now();
  if (S.themeMode === 'dark') return true;
  if (S.themeMode === 'light') return false;
  if (now - S.lastFlip >= MIN_FLIP_MS) { S.lastFlip = now; return !S.isDark; }
  return S.isDark;
}

// ---------- the phrase ----------
function wrap(text, max = 9) {
  const lines = []; let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!cur) cur = w; else if ((cur + ' ' + w).length <= max) cur += ' ' + w; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function fit() {
  const el = $('phrase'), tx = $('txt'), maxW = innerWidth * 0.88, maxH = innerHeight * 0.8;
  let size = Math.min(innerHeight * 0.3, innerWidth * 0.2);
  for (let i = 0; i < 16; i++) {
    el.style.fontSize = size + 'px';
    const r = tx.getBoundingClientRect();
    if (r.width <= maxW && r.height <= maxH) break;
    size *= 0.92;
  }
}
let smearRaf = 0;
function smear() {
  cancelAnimationFrame(smearRaf);
  const tx = $('txt'), blur = $('smearBlur'), X = Math.min(innerWidth * 0.03, 44), t0 = performance.now(), D = 230;
  tx.style.filter = 'url(#smear)';
  const step = (n) => {
    const p = Math.min((n - t0) / D, 1), e = 1 - Math.pow(1 - p, 3), k = 1 - e;
    blur.setAttribute('stdDeviation', `${(X * k).toFixed(1)} 0`);
    tx.style.setProperty('--gx', `${(X * 0.35 * k).toFixed(1)}px`);
    tx.style.opacity = String(0.15 + 0.85 * e);
    if (p < 1) smearRaf = requestAnimationFrame(step); else { tx.style.filter = 'none'; tx.style.opacity = '1'; tx.style.setProperty('--gx', '0px'); }
  };
  smearRaf = requestAnimationFrame(step);
}
function showPhrase(text, flip = true) {
  if (flip) applyTheme(nextTheme());
  const tx = $('txt'); tx.textContent = '';
  for (const l of wrap(text)) { const s = document.createElement('span'); s.className = 'ln'; s.textContent = l; tx.appendChild(s); }
  tx.classList.remove('hidden'); fit(); smear();
}
const hidePhrase = () => { cancelAnimationFrame(smearRaf); const tx = $('txt'); tx.style.filter = 'none'; tx.classList.add('hidden'); };

// ---------- scheduler: no per-frame loop; wake only when something on screen has to change ----------
let timer = 0;
function schedule(ms = 0) {
  clearTimeout(timer);
  if (S.mode === 'idle' || document.hidden) return;
  timer = setTimeout(() => schedule(tick()), ms);
}
// shows what belongs on screen right now, returns how many ms until it needs to look again
function tick() {
  if (!isActive() && S.mode === 'spotify') return 1500;
  const t = songTime() / 1000;
  const title = () => (S.track?.title || '').replace(/\s*[-–(].*$/, '');
  if (!S.hasLyrics) {
    if (S.shownPhrase !== -4 && S.track) { showPhrase(title(), false); S.shownPhrase = -4; }
    return 1500;
  }
  const P = S.phrases;
  let i = S.curPhrase;
  if (i < 0 || i >= P.length || t < P[i].start || (P[i + 1] && t >= P[i + 1].start)) {
    i = -1; for (let k = P.length - 1; k >= 0; k--) if (t >= P[k].start) { i = k; break; }
  }
  S.curPhrase = i;
  let next;
  if (i >= 0 && t < P[i].end + 0.05) {
    if (S.shownPhrase !== i) { showPhrase(P[i].text); S.shownPhrase = i; }
    next = Math.min(P[i].end + 0.05, P[i + 1] ? P[i + 1].start : Infinity);
  } else if (i < 0 && S.mode === 'spotify' && S.track) {
    if (S.shownPhrase !== -3) { showPhrase(title(), false); S.shownPhrase = -3; } // song title during the intro
    next = P[0].start;
  } else {
    if (S.shownPhrase !== -1) { hidePhrase(); S.shownPhrase = -1; }
    next = P[i + 1] ? P[i + 1].start : Infinity;
  }
  return Math.min(Math.max((next - t) * 1000, 8), 1000); // never sleep longer than 1s, so clock corrections are picked up
}
addEventListener('visibilitychange', () => schedule(0));

// ---------- modes ----------
function setLyrics(res) {
  const lines = res?.lines || null;
  S.phrases = lines ? buildPhrases(lines) : []; S.hasLyrics = S.phrases.length > 0; S.diff = res?.diff ?? null;
  S.curPhrase = -1; S.shownPhrase = -2; hidePhrase(); schedule(0);
}
function startDemo() {
  clearTimeout(S.pollTimer); S.mode = 'demo'; S.demoStart = performance.now(); S.track = { title: DEMO.title };
  S.offsetMs = store.get('offGlobal', 0); setLyrics({ lines: DEMO.lines }); hud(DEMO.title, DEMO.artist); closeSetup(); schedule(0);
}
function hud(title, artist) {
  $('hud-title').textContent = title; $('hud-artist').textContent = artist;
  $('hud').classList.add('show'); clearTimeout(hud.t); hud.t = setTimeout(() => $('hud').classList.remove('show'), 5000);
}
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 1800); }

async function poll() {
  let wait = 2000; // seeks are caught within 2s; between polls the local clock keeps time
  try {
    const p = await Spotify.getPlayback(S.clientId);
    if (!p) { S.anchor = null; S.track = null; wait = 5000; if (S.shownPhrase !== -1) { hidePhrase(); S.shownPhrase = -1; } }
    else {
      feedClock(p); S.track = p; schedule(0);
      if (!p.isPlaying) wait = 4000;
      if (p.id !== S.trackId) {
        S.trackId = p.id; S.offsetMs = store.get('off:' + p.id, store.get('offGlobal', 0));
        setLyrics(null); S.shownPhrase = -2; hud(p.title, p.artist);
        const res = await fetchLyrics(p);
        if (S.trackId === p.id) { setLyrics(res); if (res?.diff > 3) toast('Lyrics are for a slightly different version. Use [ ] to adjust'); }
      }
    }
  } catch (e) {
    if (e.retryAfter) wait = e.retryAfter * 1000 + 500;
    else { console.warn(e); wait = 4000; if (/not logged in|token/i.test(e.message)) { openSetup(e.message); return; } }
  }
  if (S.mode === 'spotify') S.pollTimer = setTimeout(poll, wait);
}
function startPolling() { clearTimeout(S.pollTimer); S.mode = 'spotify'; poll(); }

async function connect() {
  const id = $('clientId').value.trim();
  if (!id) { $('err').textContent = 'Paste your Spotify Client ID first.'; return; }
  if (!window.native) { $('err').textContent = 'Spotify login only works inside the Mac app.'; return; }
  $('err').textContent = 'Opening Spotify in your browser…';
  try { S.clientId = id; store.set('clientId', id); await Spotify.login(id); closeSetup(); startPolling(); }
  catch (e) { $('err').textContent = 'Login failed: ' + e.message; }
}

// ---------- setup panel + keys ----------
function openSetup(msg = '') { $('setup').classList.add('open'); $('err').textContent = msg; $('clientId').value = S.clientId; }
function closeSetup() { $('setup').classList.remove('open'); }
$('redirect').textContent = Spotify.REDIRECT_URI;
$('connect').onclick = connect; $('demo').onclick = startDemo;

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'f') window.native?.toggleFullscreen();
  else if (k === 't') window.native?.toggleOnTop().then((v) => toast(v ? 'Kept on top' : 'Normal window'));
  else if (k === 'c') { S.themeMode = { flip: 'dark', dark: 'light', light: 'flip' }[S.themeMode]; store.set('themeMode', S.themeMode); if (S.themeMode !== 'flip') applyTheme(S.themeMode === 'dark'); toast(S.themeMode === 'flip' ? 'Black and white' : S.themeMode === 'dark' ? 'Black only' : 'White only'); }
  else if (k === 's') $('setup').classList.contains('open') ? closeSetup() : openSetup();
  else if (e.key === '[' || e.key === ']' || e.key === '{' || e.key === '}') {
    const d = (e.shiftKey ? 500 : 100) * (e.key === ']' || e.key === '}' ? 1 : -1);
    S.offsetMs += d; schedule(0); store.set('offGlobal', S.offsetMs); if (S.trackId) store.set('off:' + S.trackId, S.offsetMs);
    toast(`Lyric timing ${S.offsetMs >= 0 ? '+' : ''}${(S.offsetMs / 1000).toFixed(1)}s`);
  }
});
let idleT; addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2200); });
addEventListener('resize', () => { if (!$('txt').classList.contains('hidden')) fit(); });

// ---------- boot ----------
applyTheme(S.themeMode !== 'light');
document.fonts.ready.then(() => {
  if (S.clientId && Spotify.hasTokens() && window.native) startPolling(); else openSetup();
});
window.__app = { S, startDemo, setDemoTime: (ms) => { S.demoStart = performance.now() - ms; } }; // for testing
