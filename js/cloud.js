// Optional Google sign-in and cloud saves.
// Only switches on when the site is served with the /api Worker (Cloudflare)
// and they are configured. Anywhere else the game stays guest-only, saving in the browser.
(function () {
  'use strict';
  const TD = window.TD;
  const C = TD.cloud = { available: false, signedIn: false, busy: false, error: '' };
  let clientId = null, gsiReady = false, synced = '', timer = 0;

  const snapshot = () => JSON.stringify({ stars: TD.save.stars, best: TD.save.best || {}, mute: !!TD.save.mute, seenHelp: !!TD.save.seenHelp });
  const changed = () => { if (TD.onCloudChange) TD.onCloudChange(); };

  function api(method, path, body, keepalive) {
    return fetch('api/' + path, {
      method, credentials: 'same-origin', keepalive: !!keepalive,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(r => r.json().then(j => ({ ok: r.ok, status: r.status, data: j })));
  }

  // Take the account's save as the truth: the server has already merged in ours.
  function adopt(save) {
    TD.save.stars = Object.assign({}, save.stars);
    TD.save.best = Object.assign({}, save.best);
    TD.save.mute = !!save.mute; TD.save.seenHelp = !!save.seenHelp;
    TD.muted = TD.save.mute;
    synced = snapshot();
    localPersist();
  }

  // Resolves to true once the account holds everything this browser does.
  function push(keepalive) {
    clearTimeout(timer); timer = 0;
    if (!C.signedIn || snapshot() === synced) return Promise.resolve(C.signedIn);
    const sent = snapshot();
    return api('PUT', 'save', { save: JSON.parse(sent) }, keepalive).then(r => {
      if (r.ok) { synced = sent; C.error = ''; return true; }
      else if (r.status === 401) { C.signedIn = false; C.error = 'Signed out. Sign in again to keep saving.'; changed(); }
      return false;
    }).catch(() => false); // offline: the browser save still holds it, retried on the next change
  }

  // Every local save also schedules a cloud save, sent only if something changed.
  const localPersist = TD.persist;
  TD.persist = function () {
    localPersist();
    if (C.signedIn && snapshot() !== synced && !timer) timer = setTimeout(() => push(), 1500);
  };
  window.addEventListener('pagehide', () => push(true));

  function onCredential(resp) {
    C.busy = true; C.error = ''; changed();
    api('POST', 'login', { credential: resp.credential, save: JSON.parse(snapshot()) }).then(r => {
      C.busy = false;
      if (r.ok) { C.signedIn = true; adopt(r.data.save); }
      else C.error = 'Sign-in failed. Please try again.';
      changed();
    }).catch(() => { C.busy = false; C.error = 'Sign-in failed. Check your connection.'; changed(); });
  }

  C.signOut = function () {
    // Only clear this browser once the account has everything, so an offline sign-out loses nothing.
    const stay = () => { if (C.signedIn) C.error = 'Could not sign out safely. Check your connection and try again.'; changed(); };
    const done = () => {
      // Back to a fresh guest, so the next person on this browser does not inherit the account's stars.
      C.signedIn = false; C.error = ''; synced = '';
      TD.clearRuns();
      TD.save.stars = {}; TD.save.best = {}; localPersist();
      try { window.google.accounts.id.disableAutoSelect(); } catch (e) { /* ignore */ }
      changed();
    };
    push().then(saved => (saved ? api('POST', 'logout', {}).then(r => (r.ok ? done() : stay())) : stay())).catch(stay);
  };

  // Called by the menu each time it is drawn.
  C.mount = function (box) {
    if (!C.available) return;
    const privacy = Object.assign(document.createElement('a'), { href: 'privacy.html', textContent: 'Privacy', className: 'cloud-link' });
    if (C.signedIn) {
      box.appendChild(Object.assign(document.createElement('span'), { className: 'cloud-on', textContent: C.error || 'Progress is saved to your Google account' }));
      const b = Object.assign(document.createElement('button'), { className: 'btn small', textContent: 'Sign out' });
      b.onclick = C.signOut; box.appendChild(b);
    } else if (C.busy) {
      box.appendChild(Object.assign(document.createElement('span'), { textContent: 'Signing in…' }));
    } else {
      const slot = document.createElement('div'); slot.className = 'gsi'; box.appendChild(slot);
      if (gsiReady) window.google.accounts.id.renderButton(slot, { theme: 'filled_black', size: 'medium', shape: 'pill', text: 'signin_with' });
      box.appendChild(Object.assign(document.createElement('span'), { textContent: C.error || 'Sign in to keep your stars on every device' }));
    }
    box.appendChild(privacy);
  };

  function loadGoogle() {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      window.google.accounts.id.initialize({ client_id: clientId, callback: onCredential, auto_select: false });
      gsiReady = true; changed();
    };
    document.head.appendChild(s);
  }

  if (location.protocol.startsWith('http')) {
    api('GET', 'session').then(r => {
      if (!r.ok || !r.data.clientId) return;
      clientId = r.data.clientId; C.available = true;
      if (r.data.signedIn) {
        // Fold in anything earned in this browser since the last sync, and send it if it is new.
        C.signedIn = true;
        const remote = r.data.save, best = (a, b) => { const o = Object.assign({}, a); Object.keys(b || {}).forEach(k => { o[k] = Math.max(o[k] || 0, b[k] || 0); }); return o; };
        adopt({ stars: best(remote.stars, TD.save.stars), best: best(remote.best, TD.save.best), mute: remote.mute, seenHelp: remote.seenHelp || TD.save.seenHelp });
        synced = JSON.stringify({ stars: remote.stars, best: remote.best || {}, mute: !!remote.mute, seenHelp: !!remote.seenHelp });
        push();
      }
      loadGoogle(); changed();
    }).catch(() => { /* no /api here (for example GitHub Pages): guest play only */ });
  }
})();
