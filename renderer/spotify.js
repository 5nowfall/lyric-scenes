// Spotify: Authorization Code + PKCE (no client secret), then poll "currently playing".
const REDIRECT = 'http://127.0.0.1:8888/callback';
const SCOPES = 'user-read-currently-playing user-read-playback-state';
const LS = 'spotify:tokens';

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pkcePair() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}

export const REDIRECT_URI = REDIRECT;
export const hasTokens = () => !!localStorage.getItem(LS);
export const logout = () => localStorage.removeItem(LS);

function save(t, prev) {
  const tokens = { access: t.access_token, refresh: t.refresh_token || prev?.refresh, expires: Date.now() + (t.expires_in - 60) * 1000 };
  localStorage.setItem(LS, JSON.stringify(tokens));
  return tokens;
}
async function tokenRequest(body) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  if (!r.ok) throw new Error('Spotify token error ' + r.status);
  return r.json();
}

export async function login(clientId) {
  const { verifier, challenge } = await pkcePair();
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES,
    code_challenge_method: 'S256', code_challenge: challenge, state
  });
  const code = await window.native.spotifyAuth(url);
  const t = await tokenRequest({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
  save(t);
}

async function accessToken(clientId) {
  let tokens = JSON.parse(localStorage.getItem(LS) || 'null');
  if (!tokens) throw new Error('not logged in');
  if (Date.now() > tokens.expires) {
    const t = await tokenRequest({ client_id: clientId, grant_type: 'refresh_token', refresh_token: tokens.refresh });
    tokens = save(t, tokens);
  }
  return tokens.access;
}

// Returns null when nothing is playing, otherwise a snapshot with a local timestamp for interpolation.
export async function getPlayback(clientId) {
  const token = await accessToken(clientId);
  const t0 = performance.now();
  const r = await fetch('https://api.spotify.com/v1/me/player/currently-playing?additional_types=track', { headers: { Authorization: 'Bearer ' + token } });
  const t1 = performance.now();
  if (r.status === 204) return null;
  if (r.status === 429) { const e = new Error('rate limited'); e.retryAfter = +(r.headers.get('Retry-After') || 5); throw e; }
  if (!r.ok) throw new Error('Spotify API error ' + r.status);
  const j = await r.json();
  if (!j?.item || j.currently_playing_type !== 'track') return null;
  return {
    id: j.item.id, title: j.item.name, artist: j.item.artists.map((a) => a.name).join(', '), album: j.item.album?.name || '',
    durationMs: j.item.duration_ms, progressMs: j.progress_ms, isPlaying: j.is_playing,
    at: (t0 + t1) / 2 // response was generated about mid-flight
  };
}
