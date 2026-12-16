// Lyrics: fetch synced (LRC) lyrics from LRCLIB, then cut them into short phrases timed by syllables.
const CACHE = (id) => `lyr2:${id}`;
const LEAD = 0.07; // show a phrase this many seconds early so the blur-in has settled right on the beat

export function parseLRC(lrc) {
  const lines = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const m of stamps) lines.push({ t: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text });
  }
  return lines.sort((a, b) => a.t - b.t);
}

async function lrclib(path, params) {
  const r = await fetch(`https://lrclib.net/api/${path}?` + new URLSearchParams(params), { headers: { 'Lrclib-Client': 'lyric-scenes (personal use)' } });
  return r.ok ? r.json() : null;
}
const stripJunk = (s) => s.replace(/\s*[-–]\s*(remaster(ed)?|live|single version|radio edit|mono|stereo|\d{4}).*$/i, '').replace(/\s*[(\[](feat|with|remaster|live)[^)\]]*[)\]]/gi, '').trim();

// Returns { lines, diff } where diff = how many seconds the lyric file's song length differs from yours (null if unknown).
export async function fetchLyrics(track) {
  try { const hit = localStorage.getItem(CACHE(track.id)); if (hit) return JSON.parse(hit); } catch {}
  const dur = track.durationMs / 1000;
  let best = null;
  const consider = (res) => {
    if (!res?.syncedLyrics) return;
    const diff = res.duration ? Math.abs(res.duration - dur) : 99;
    if (!best || diff < best.diff) best = { res, diff };
  };
  try {
    consider(await lrclib('get', { track_name: track.title, artist_name: track.artist, album_name: track.album, duration: Math.round(dur) }));
    if (!best || best.diff > 2) consider(await lrclib('get', { track_name: stripJunk(track.title), artist_name: track.artist.split(',')[0], duration: Math.round(dur) }));
    if (!best || best.diff > 2) {
      const list = await lrclib('search', { track_name: stripJunk(track.title), artist_name: track.artist.split(',')[0] });
      (list || []).forEach(consider); // picks whichever recording is closest in length to the one you're playing
    }
  } catch (e) { console.warn('lyrics fetch failed', e); }
  const out = best ? { lines: parseLRC(best.res.syncedLyrics), diff: best.diff === 99 ? null : best.diff } : { lines: null, diff: null };
  try { localStorage.setItem(CACHE(track.id), JSON.stringify(out)); } catch {}
  return out;
}

// ---- timing helpers ----
const CJK = /[぀-ヿ㐀-鿿가-힯]/g;
export function syllables(text) {
  let n = (text.match(CJK) || []).length;
  const latin = text.replace(CJK, ' ').toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of latin) {
    let s = (w.replace(/'/g, '').match(/[aeiouy]+/g) || []).length;
    if (/[^aeiouy]e$/.test(w) && !/le$/.test(w) && s > 1) s--; // silent final e
    n += Math.max(s, 1);
  }
  return Math.max(n, 1);
}

// "Merry Christmas, please don't call" -> comma/period boundaries first, then at most 4 words per chunk
export function chunkLine(text) {
  const out = [];
  for (const part of text.split(/(?<=[,.;:!?—])\s+/).filter(Boolean)) {
    const words = part.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const n = Math.ceil(words.length / 4), per = Math.ceil(words.length / n);
    for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(' '));
  }
  return out;
}

// lines [{t,text}] -> phrases [{start,end,text}], seconds
export function buildPhrases(lines) {
  const phrases = [];
  for (let i = 0; i < lines.length; i++) {
    const { t, text } = lines[i];
    if (!text || /^\[.*\]$/.test(text)) continue; // blank = instrumental gap
    const chunks = chunkLine(text);
    if (!chunks.length) continue;
    const syl = chunks.map(syllables), totalSyl = syl.reduce((a, b) => a + b, 0);
    const next = lines[i + 1] ? lines[i + 1].t : t + 6;
    const window = Math.max(next - t, 0.4);
    const sing = totalSyl * 0.3 + 0.4;                  // typical time it takes to sing this many syllables
    // tight lines use the whole window; a long gap after the line means the singing ended well before the next line
    const dur = window <= sing * 1.6 || window <= 3.5 ? window : Math.min(window, Math.max(sing * 1.6, 2.4));
    const span = Math.max(dur - 0.05, 0.4);
    let cursor = t;
    chunks.forEach((c, k) => {
      const d = (syl[k] / totalSyl) * span;
      const last = k === chunks.length - 1;
      phrases.push({ start: Math.max(cursor - LEAD, 0), end: last ? t + dur : cursor + d, text: c });
      cursor += d;
    });
  }
  return phrases;
}

// Original placeholder lyrics (written for this app) so demo mode needs no Spotify and no copyrighted text.
export const DEMO = {
  id: 'demo', title: 'Demo: Snowed In', artist: 'lyric-scenes', album: '', durationMs: 56000,
  lines: [
    [0.5, 'The streetlight hums above my head'], [4.0, 'and the snow forgets where it began'],
    [7.6, 'I keep my hands inside my coat'], [11.2, "like I'm holding on to something small"],
    [14.8, 'No bus has come for hours now'], [18.4, "but I'm not ready to go home"],
    [22.0, 'The red seats wait beside me'], [25.6, 'as empty as the phone'],
    [29.2, 'I will count the falling lights'], [32.8, 'until the morning finds me here'],
    [36.4, 'And if you ever wonder where I went'], [40.4, 'look for footprints in the snow'],
    [44.0, "they won't last long"], [47.6, 'but neither will the cold'], [52.0, ''],
  ].map(([t, text]) => ({ t, text })),
};
