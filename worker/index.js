// Cloudflare Worker: Google sign-in and cloud saves for Nightwatch.
// Handles /api/*; every other request is served from the static game files.
//
// Needs two things on the Worker (see README):
//   GOOGLE_CLIENT_ID  variable: the Google OAuth web client ID (set in the dashboard)
//   SAVES             KV namespace binding: holds saves and sessions (declared in wrangler.jsonc)
//
// Stored data is keyed by the Google account ID only. No name or email is kept.

const SESSION_DAYS = 30;
const COOKIE = 'nw_session';
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

let certCache = { keys: [], at: 0 };

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
});

function b64urlBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64urlJson = s => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function googleKey(kid) {
  const fresh = Date.now() - certCache.at < 3600e3;
  let jwk = fresh && certCache.keys.find(k => k.kid === kid);
  if (!jwk) {
    const r = await fetch(GOOGLE_CERTS);
    if (!r.ok) throw new Error('could not fetch Google keys');
    certCache = { keys: (await r.json()).keys || [], at: Date.now() };
    jwk = certCache.keys.find(k => k.kid === kid);
  }
  if (!jwk) throw new Error('unknown signing key');
  return crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

// Verifies a Google ID token and returns the Google account ID (the "sub" claim).
async function verifyGoogleToken(token, clientId) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const header = b64urlJson(parts[0]);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('unexpected token type');
  const key = await googleKey(header.kid);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad signature');
  const c = b64urlJson(parts[1]);
  const now = Date.now() / 1000;
  if (c.aud !== clientId) throw new Error('token is for another app');
  if (!ISSUERS.includes(c.iss)) throw new Error('wrong issuer');
  if (typeof c.exp !== 'number' || c.exp < now - 30) throw new Error('token expired');
  if (typeof c.sub !== 'string' || !/^\d{1,40}$/.test(c.sub)) throw new Error('no account id');
  return c.sub;
}

// Keeps only the fields the game uses, so nothing else can be stored.
function cleanSave(input) {
  const out = { stars: {}, best: {}, mute: false, seenHelp: false };
  if (!input || typeof input !== 'object') return out;
  const stars = input.stars && typeof input.stars === 'object' ? input.stars : {};
  for (const k of Object.keys(stars).slice(0, 50)) {
    const v = Math.floor(Number(stars[k]));
    if (/^\d{1,3}$/.test(k) && v >= 1 && v <= 3) out.stars[k] = v;
  }
  // best: highest night reached in endless realms and bonus play
  const best = input.best && typeof input.best === 'object' ? input.best : {};
  for (const k of Object.keys(best).slice(0, 50)) {
    const v = Math.floor(Number(best[k]));
    if (/^\d{1,3}$/.test(k) && v >= 1 && v <= 9999) out.best[k] = v;
  }
  out.mute = input.mute === true;
  out.seenHelp = input.seenHelp === true;
  return out;
}

// Stars and high scores never go down: each realm keeps the best result from either side.
function mergeSaves(stored, incoming, settingsFrom) {
  const a = cleanSave(stored), b = cleanSave(incoming), out = cleanSave(null);
  for (const k of new Set([...Object.keys(a.stars), ...Object.keys(b.stars)])) {
    out.stars[k] = Math.max(a.stars[k] || 0, b.stars[k] || 0);
  }
  for (const k of new Set([...Object.keys(a.best), ...Object.keys(b.best)])) {
    out.best[k] = Math.max(a.best[k] || 0, b.best[k] || 0);
  }
  out.seenHelp = a.seenHelp || b.seenHelp;
  out.mute = (settingsFrom === 'stored' && stored ? a : b).mute;
  return out;
}

function readCookie(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([A-Za-z0-9_-]{20,100})'));
  return m ? m[1] : null;
}
const setCookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function sessionUser(request, env) {
  const token = readCookie(request);
  if (!token) return null;
  return env.SAVES.get('sess:' + await sha256Hex(token));
}

async function readSave(env, sub) {
  try { return JSON.parse(await env.SAVES.get('save:' + sub)); } catch (e) { return null; }
}

async function readBody(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return null;
  const text = await request.text();
  if (text.length > 20000) return null;
  try { return JSON.parse(text); } catch (e) { return null; }
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const route = request.method + ' ' + url.pathname.replace(/\/+$/, '');
  const clientId = env.GOOGLE_CLIENT_ID, ready = !!(clientId && env.SAVES);

  if (route === 'GET /api/session') {
    if (!ready) return json({ clientId: null, signedIn: false });
    const sub = await sessionUser(request, env);
    if (!sub) return json({ clientId, signedIn: false });
    return json({ clientId, signedIn: true, save: cleanSave(await readSave(env, sub)) });
  }

  if (request.method === 'GET') return json({ error: 'not found' }, 404);
  if (!ready) return json({ error: 'cloud saves are not configured' }, 503);
  // Changes are only accepted from the game's own pages.
  if (request.headers.get('origin') !== url.origin) return json({ error: 'forbidden' }, 403);

  if (route === 'POST /api/login') {
    const body = await readBody(request);
    if (!body) return json({ error: 'bad request' }, 400);
    let sub;
    try { sub = await verifyGoogleToken(body.credential, clientId); }
    catch (e) { return json({ error: 'sign-in could not be verified' }, 401); }
    const stored = await readSave(env, sub);
    const merged = mergeSaves(stored, body.save, 'stored');
    if (JSON.stringify(merged) !== JSON.stringify(stored && cleanSave(stored))) {
      await env.SAVES.put('save:' + sub, JSON.stringify(merged));
    }
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await env.SAVES.put('sess:' + await sha256Hex(token), sub, { expirationTtl: SESSION_DAYS * 86400 });
    return json({ signedIn: true, save: merged }, 200, { 'set-cookie': setCookie(token, SESSION_DAYS * 86400) });
  }

  if (route === 'POST /api/logout') {
    const token = readCookie(request);
    if (token) await env.SAVES.delete('sess:' + await sha256Hex(token));
    return json({ signedIn: false }, 200, { 'set-cookie': setCookie('', 0) });
  }

  if (route === 'PUT /api/save') {
    const sub = await sessionUser(request, env);
    if (!sub) return json({ error: 'not signed in' }, 401);
    const body = await readBody(request);
    if (!body) return json({ error: 'bad request' }, 400);
    const stored = await readSave(env, sub);
    const merged = mergeSaves(stored, body.save, 'incoming');
    if (JSON.stringify(merged) !== JSON.stringify(stored && cleanSave(stored))) {
      await env.SAVES.put('save:' + sub, JSON.stringify(merged));
    }
    return json({ save: merged });
  }

  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/')) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  },
};
