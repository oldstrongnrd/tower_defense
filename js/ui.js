// Nightwatch — DOM interface, input, screens and the main loop.
(function () {
  const TD = window.TD, W = TD.W, H = TD.H, G = TD.G;
  const $ = id => document.getElementById(id);
  const stage = $('stage'), canvas = $('game'), overlay = $('overlay'), panel = $('panel');
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  TD.mouse = { x: 0, y: 0, inside: false };
  let scale = 1, panelFor = null, cards = {};

  // --------------------------------------------------------------- layout
  function resize() {
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = 'scale(' + scale + ')';
    stage.style.left = (window.innerWidth - W * scale) / 2 + 'px';
    stage.style.top = (window.innerHeight - H * scale) / 2 + 'px';
    const px = Math.min(2560, Math.round(W * scale * Math.min(2, window.devicePixelRatio || 1)));
    canvas.width = Math.max(640, px); canvas.height = Math.round((canvas.width * H) / W);
  }
  window.addEventListener('resize', resize);

  function icon(draw, size, h) {
    const c = el('canvas'); c.width = size * 2; c.height = (h || size) * 2;
    const x = c.getContext('2d'); x.scale(2, 2); draw(x); return c;
  }
  const stars = n => '<span class="stars">' + [1, 2, 3].map(i => '<i class="' + (i <= n ? 'on' : '') + '">★</i>').join('') + '</span>';

  // ------------------------------------------------------------ build bar
  function buildCards() {
    const box = $('cards');
    TD.BUILD_ORDER.forEach(type => {
      const def = TD.TOWERS[type];
      const b = el('button', 'card');
      b.appendChild(icon(x => { x.translate(31, 44); x.scale(0.82, 0.82); TD.drawTower(x, type, 0, 0, -0.6, [0, 0], 0, 0); }, 62));
      b.appendChild(el('span', 'cost', def.cost));
      b.appendChild(el('kbd', 'key', def.key));
      b.appendChild(el('span', 'nm', def.name));
      b.appendChild(el('div', 'tip', '<b>' + def.name + '</b>' + def.desc));
      b.onclick = () => choose(type);
      box.appendChild(b);
      cards[type] = b;
    });
  }

  function choose(type) {
    if (G.phase !== 'day' && G.phase !== 'night') return;
    G.placing = G.placing === type ? null : type;
    if (G.placing) select(null);
    TD.sfx('click');
  }

  function select(t) { G.selected = t; G.uiDirty = true; }

  // ------------------------------------------------------ selection panel
  function renderPanel() {
    const t = G.selected;
    panelFor = t;
    if (!t) { panel.hidden = true; return; }
    panel.hidden = false;
    panel.className = t.x > W / 2 ? 'left' : 'right';
    panel.innerHTML = '';
    panel.appendChild(el('h3', '', t.def.name));
    const close = el('button', 'close', '✕'); close.onclick = () => select(null); panel.appendChild(close);
    panel.appendChild(el('div', 'sub', '<span id="pStats"></span>'));
    if (!t.def.econ && !t.castle && !t.def.noAim) {
      const modes = el('div', 'modes');
      [['first', 'First'], ['last', 'Last'], ['strong', 'Strong'], ['close', 'Close']].forEach(([m, label]) => {
        const b = el('button', t.mode === m ? 'on' : '', label);
        b.title = 'Target the ' + (m === 'first' ? 'enemy nearest your keep' : m === 'last' ? 'enemy furthest back' : m === 'strong' ? 'toughest enemy' : 'closest enemy');
        b.onclick = () => { t.mode = m; TD.sfx('click'); G.uiDirty = true; };
        modes.appendChild(b);
      });
      panel.appendChild(modes);
    }
    t.def.paths.forEach((p, pi) => {
      const box = el('div', 'path ' + (pi ? 'b' : 'a'));
      box.appendChild(el('div', 'ph', '<span>' + p.name + ' <kbd>' + (pi ? 'X' : 'Z') + '</kbd></span><span class="pips">' + [0, 1, 2].map(i => '<i class="' + (i < t.tiers[pi] ? 'on' : '') + '"></i>').join('') + '</span>'));
      const st = TD.upState(t, pi), up = p.ups[t.tiers[pi]];
      const b = el('button', 'up');
      if (st === 'max') { b.innerHTML = '<b>Path complete</b><span></span>'; b.disabled = true; }
      else if (st === 'locked') { b.innerHTML = '<b>' + up.name + '</b><span></span><small>Locked — only one path can reach tier 3.</small>'; b.disabled = true; }
      else { b.innerHTML = '<b>' + up.name + '</b><span class="c">' + TD.upCost(t, pi) + '</span><small>' + up.desc + '</small>'; b.dataset.cost = TD.upCost(t, pi); b.onclick = () => TD.upgrade(t, pi); }
      box.appendChild(b);
      panel.appendChild(box);
    });
    if (!t.castle) {
      const s = el('button', 'sell', 'Sell for ' + TD.sellValue(t) + ' gold');
      s.onclick = () => TD.sell(t);
      panel.appendChild(s);
    } else panel.appendChild(el('div', 'hint', 'Garrison arms the keep. Champion strengthens your hero.'));
  }

  // --------------------------------------------------------------- sync
  const cache = {};
  function set(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; return true; } return false; }

  function smithText(t) {
    const s = t.stats, near = o => Math.hypot(o.x - t.x, o.y - t.y) <= s.range;
    const n = G.towers.filter(o => o !== t && o.type !== 'smith' && !o.def.econ && near(o)).length;
    if (t.frozenT > 0) return 'Frozen: no buffs until he thaws';
    return n + (n === 1 ? ' tower' : ' towers') + ' with +' + s.atk + ' attack · hero ' + (G.hero.down <= 0 && near(G.hero) ? 'is inside' : 'is outside') + ' (+' + s.heroHp + ' health' + (s.heroAtk ? ', +' + s.heroAtk + ' attack' : '') + ')';
  }

  function sync() {
    const playing = G.phase === 'day' || G.phase === 'night';
    stage.classList.toggle('playing', playing);
    if (!playing) { panel.hidden = true; $('paused').hidden = true; return; }
    if (set('gold', Math.floor(G.gold))) { /* affordability refreshed below */ }
    if (set('lives', Math.max(0, G.lives))) { const s = $('lives').parentNode; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
    const night = G.phase === 'night';
    set('night', (night ? 'Night ' : 'Day ') + (G.night + 1) + (G.map.endless || G.bonus ? '' : ' / ' + G.map.nights));
    $('phase').classList.toggle('night', night);
    $('phaseIc').className = 'ic ' + (night ? 'moon' : 'sun');
    TD.BUILD_ORDER.forEach(type => {
      const c = cards[type], cost = TD.costOf(type);
      c.classList.toggle('poor', G.gold < cost);
      c.classList.toggle('sel', G.placing === type);
      const ce = c.querySelector('.cost'); if (ce.textContent != cost) ce.textContent = cost;
    });
    canvas.classList.toggle('placing', !!G.placing);
    const sb = $('startBtn');
    sb.disabled = night;
    const label = night ? (G.queue.length + G.enemies.length) + ' enemies left' : 'Start Night ' + (G.night + 1);
    if (cache.sb !== label) { cache.sb = label; sb.firstElementChild.textContent = label; sb.lastElementChild.textContent = night ? 'Hold the line' : 'Space'; }
    const h = G.hero;
    $('heroHp').style.width = (h.down > 0 ? 0 : Math.max(0, (h.hp / TD.heroMaxHp()) * 100)) + '%';
    const rb = $('rallyBtn');
    rb.disabled = h.down > 0 || h.rallyCd > 0;
    if (set('heroName', h.def.name) | set('specialName', h.def.special.name)) rb.title = h.def.special.name + ': ' + h.def.special.desc;
    $('rallyCd').style.width = h.rallyCd > 0 ? (1 - h.rallyCd / TD.heroCd()) * 100 + '%' : '0';
    $('paused').hidden = !G.paused;
    $('pauseBtn').classList.toggle('on', !!G.paused);
    if (G.uiDirty || panelFor !== G.selected) { renderPanel(); G.uiDirty = false; }
    const t = G.selected;
    if (t) {
      const ps = $('pStats');
      if (ps) {
        const txt = t.def.econ ? 'Pays ' + t.stats.income + ' gold each dawn' + (t.stats.interest ? ' + ' + Math.round(t.stats.interest * 100) + '% interest' : '')
          : t.castle ? 'Health ' + Math.max(0, G.lives) + ' / ' + G.maxLives + (t.stats.dmg ? ' · ' + Math.round(t.dealt) + ' damage' : '') + ' · Hero ' + Math.round(h.dealt) + ' damage'
          : t.type === 'smith' ? smithText(t)
          : (t.turrets ? t.turrets.length + ' / ' + t.stats.turrets + ' turrets' + (t.site ? ' (building)' : t.turrets.length < t.stats.turrets ? ' (no room)' : '') + ' · ' : '') + Math.round(t.dealt) + ' damage · ' + t.kills + ' kills' + (t.buffed ? ' · hero buff' : '') + (t.forge ? ' · +' + t.forge.atk + ' attack from Blacksmith' : '');
        if (ps.textContent !== txt) ps.textContent = txt;
      }
      panel.querySelectorAll('.up[data-cost]').forEach(b => b.classList.toggle('poor', G.gold < +b.dataset.cost));
    }
  }

  // ---------------------------------------------------------------- input
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  canvas.addEventListener('pointermove', e => { const p = toWorld(e); TD.mouse.x = p.x; TD.mouse.y = p.y; TD.mouse.inside = true; });
  canvas.addEventListener('pointerleave', () => { TD.mouse.inside = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (G.phase !== 'day' && G.phase !== 'night') return;
    const p = toWorld(e);
    TD.mouse.x = p.x; TD.mouse.y = p.y; TD.mouse.inside = true;
    if (e.button === 2) { if (G.placing) G.placing = null; else moveHero(p); return; }
    if (G.placing) {
      const type = G.placing, t = TD.place(type, p.x, p.y);
      if (t && !(e.shiftKey && G.gold >= TD.costOf(type))) G.placing = null;
      return;
    }
    let hit = null, best = 30;
    for (const t of G.towers) { const d = Math.min(Math.hypot(t.x - p.x, t.y - 12 - p.y), ...(t.ships || []).map(u => Math.hypot(u.x - p.x, u.y - TD.SKY_ALT - 20 - p.y))); if (d < best) { best = d; hit = t; } }
    if (!hit && Math.abs(p.x - G.castle.x) < 66 && p.y > G.castle.y - 100 && p.y < G.castle.y + 36) hit = G.castle;
    if (hit) { select(hit === G.selected ? null : hit); TD.sfx('click'); return; }
    if (G.selected) { select(null); return; }
    moveHero(p);
  });
  function moveHero(p) { if (G.hero.down > 0) return; G.hero.tx = p.x; G.hero.ty = p.y; }

  function cycleSpeed() { G.speed = G.speed >= 3 ? 1 : G.speed + 1; $('speedBtn').textContent = G.speed + '×'; $('speedBtn').classList.toggle('on', G.speed > 1); }
  function togglePause() { if (G.phase === 'day' || G.phase === 'night') G.paused = !G.paused; }
  function toggleMute() { TD.muted = !TD.muted; TD.save.mute = TD.muted; TD.persist(); $('muteBtn').style.opacity = TD.muted ? 0.4 : 1; }

  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.target && e.target.tagName === 'INPUT' && k !== ' ') return;
    TD.keys[k] = true;
    if (e.repeat) return;
    const playing = G.phase === 'day' || G.phase === 'night';
    if (k === 'escape') { if (overlay.classList.contains('show') && playing) hideOverlay(); else if (G.placing) G.placing = null; else select(null); return; }
    if (!playing || overlay.classList.contains('show')) return;
    if (k === ' ') { e.preventDefault(); TD.startNight(); }
    else if (k === 'q') TD.rally();
    else if (k === 'f') cycleSpeed();
    else if (k === 'p') togglePause();
    else if (k === 'm') toggleMute();
    else if (/^[0-9]$/.test(k) && TD.BUILD_ORDER.some(b => TD.TOWERS[b].key === k)) choose(TD.BUILD_ORDER.find(b => TD.TOWERS[b].key === k));
    else if (G.selected && k === 'z') TD.upgrade(G.selected, 0);
    else if (G.selected && k === 'x') TD.upgrade(G.selected, 1);
    else if (G.selected && !G.selected.castle && (k === 'backspace' || k === 'delete')) TD.sell(G.selected);
    else if (G.selected && !G.selected.castle && !G.selected.def.econ && !G.selected.def.noAim && k === 'tab') {
      e.preventDefault(); const m = ['first', 'last', 'strong', 'close']; G.selected.mode = m[(m.indexOf(G.selected.mode) + 1) % 4]; G.uiDirty = true;
    }
    if (k.startsWith('arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { TD.keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { TD.keys = {}; });

  $('startBtn').onclick = () => TD.startNight();
  $('rallyBtn').onclick = () => TD.rally();
  $('speedBtn').onclick = cycleSpeed;
  $('pauseBtn').onclick = togglePause;
  $('muteBtn').onclick = toggleMute;
  $('helpBtn').onclick = () => showHelp();
  // By day everything is saved, so leaving is free. At night the fighting so far would be lost.
  $('menuBtn').onclick = () => {
    if (G.phase === 'night' && !confirm('Leave now? You can continue later from the day before this night.')) return;
    TD.saveRun(); TD.persist(); showMenu();
  };
  window.addEventListener('pagehide', () => TD.saveRun());
  document.addEventListener('visibilitychange', () => { if (document.hidden) TD.saveRun(); });
  $('auto').onchange = e => { G.auto = e.target.checked; G.autoT = 1.5; e.target.blur(); };

  // -------------------------------------------------------------- screens
  function show(node, solid) {
    overlay.innerHTML = ''; overlay.appendChild(node);
    overlay.classList.add('show'); overlay.classList.toggle('solid', !!solid);
    G.overlayPause = true;
  }
  function hideOverlay() { overlay.classList.remove('show'); G.overlayPause = false; }

  function mapThumb(map) {
    return icon(x => {
      const th = TD.THEMES[map.theme], s = 208 / W;
      x.fillStyle = th.ground; x.fillRect(0, 0, 208, 117);
      x.lineCap = 'round'; x.lineJoin = 'round';
      [[11, th.edge], [8, th.road]].forEach(([w, col]) => {
        x.lineWidth = w; x.strokeStyle = col;
        map.paths.forEach(p => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0] * s, q[1] * s) : x.moveTo(q[0] * s, q[1] * s))); x.stroke(); });
      });
      x.fillStyle = '#d9d2c1'; x.fillRect(map.castle.x * s - 9, map.castle.y * s - 8, 18, 14);
      x.fillStyle = th.roof || '#3b5fa8'; x.beginPath(); x.moveTo(map.castle.x * s - 11, map.castle.y * s - 8); x.lineTo(map.castle.x * s, map.castle.y * s - 19); x.lineTo(map.castle.x * s + 11, map.castle.y * s - 8); x.fill();
    }, 208, 117);
  }

  let menuHoliday = null; // which section of the menu is open
  const nights = n => n + (n === 1 ? ' night' : ' nights');

  function showMenu() {
    G.phase = 'menu'; G.selected = null; G.placing = null; G.paused = false;
    const s = el('div', 'sheet');
    s.appendChild(el('h1', 'title', 'NIGHT<span>WATCH</span>'));
    s.appendChild(el('div', 'tag', 'Build by day. Ride out and hold the line by night.'));
    const dr = el('div', 'diffs'); dr.appendChild(el('span', 'diff-label', 'Difficulty'));
    Object.keys(TD.DIFFS).forEach(k => {
      const d = TD.DIFFS[k], b = el('button', 'diff ' + k + (TD.diff() === d ? ' on' : ''), d.name);
      b.title = d.desc; b.onclick = () => { TD.save.diff = k; TD.persist(); TD.sfx('click'); showMenu(); };
      dr.appendChild(b);
    });
    s.appendChild(dr); s.appendChild(el('div', 'diff-desc', TD.diff().desc));
    // Two sections: the main realms and the holiday realms. The menu opens on the one last played.
    if (menuHoliday == null) menuHoliday = !!(G.map && G.map.holiday);
    const tabs = el('div', 'tabs');
    [['Realms', false], ['Holidays', true]].forEach(([label, hol]) => {
      const n = TD.MAPS.filter(m => !!m.holiday === hol).length;
      const b = el('button', 'tab' + (hol ? ' holiday' : '') + (menuHoliday === hol ? ' on' : ''), label + ' <i>' + n + '</i>');
      b.onclick = () => { menuHoliday = hol; TD.sfx('click'); showMenu(); };
      tabs.appendChild(b);
    });
    s.appendChild(tabs);
    const maps = el('div', 'maps' + (menuHoliday ? ' holidays' : ''));
    TD.MAPS.forEach((m, i) => {
      if (!!m.holiday !== menuHoliday) return;
      // The bonus realm is always open. A realm you have already cleared stays open too, so saves from before the intro realm existed keep their progress.
      const locked = !m.bonus && i > 0 && !(TD.save.stars[TD.MAPS[i - 1].id] > 0) && !(TD.save.stars[m.id] > 0);
      const b = el('button', 'map' + (locked ? ' locked' : '') + (m.bonus ? ' bonus' : ''));
      b.appendChild(mapThumb(m));
      b.appendChild(el('b', '', m.name));
      b.appendChild(el('small', '', locked ? 'Clear ' + TD.MAPS[i - 1].name + ' to unlock.' : m.desc));
      const best = (TD.save.best || {})[TD.bestKey(m)] || 0;
      b.appendChild(el('div', 'row', '<span>' + (m.endless ? 'Endless' : m.nights + ' nights') + ' · ' + m.paths.length + (m.paths.length > 1 ? ' roads' : ' road') + '</span>' + (m.endless ? '<span class="best">' + (best ? 'Best: ' + nights(best) : 'No record') + '</span>' : stars(TD.save.stars[m.id] || 0))));
      if (best && !m.endless) b.appendChild(el('div', 'row', '<span class="best">Best: ' + nights(best) + '</span>'));
      const run = TD.runs[m.id];
      if (run && !locked) b.appendChild(el('div', 'saved', (run.bonus ? 'Bonus play' : 'In progress') + ' · Day ' + (run.night + 1)));
      if (!locked) b.onclick = () => { TD.sfx('click'); if (TD.runs[m.id]) showSaved(i); else showPerks(i); };
      maps.appendChild(b);
    });
    s.appendChild(maps);
    const links = el('div', 'links');
    const latest = TD.MAPS.map((m, i) => i).filter(i => TD.runs[TD.MAPS[i].id]).sort((a, b) => TD.runs[TD.MAPS[b].id].at - TD.runs[TD.MAPS[a].id].at)[0];
    if (latest != null) { const c = el('button', 'btn primary', 'Continue ' + TD.MAPS[latest].name + ' · Day ' + (TD.runs[TD.MAPS[latest].id].night + 1)); c.onclick = () => resume(latest); links.appendChild(c); }
    const hb = el('button', 'btn', 'How to play'); hb.onclick = () => showHelp(true); links.appendChild(hb);
    const a = el('a', 'btn', 'Play the classic version'); a.href = 'legacy/classic.html'; links.appendChild(a);
    s.appendChild(links);
    if (TD.cloud && TD.cloud.available) { const c = el('div', 'cloud'); TD.cloud.mount(c); s.appendChild(c); }
    show(s, true);
  }
  // Redraw the menu when sign-in state or the synced save changes.
  TD.onCloudChange = () => { $('muteBtn').style.opacity = TD.muted ? 0.4 : 1; if (G.phase === 'menu' && !overlay.querySelector('.help')) showMenu(); };

  function resume(idx) { menuHoliday = !!TD.MAPS[idx].holiday; if (TD.resumeRun(idx)) { hideOverlay(); TD.sfx('upgrade'); } else showMenu(); }

  // A realm with an unfinished game: carry on with it, or start again.
  function showSaved(idx) {
    const map = TD.MAPS[idx], run = TD.runs[map.id], s = el('div', 'sheet');
    s.appendChild(el('h2', '', map.name));
    s.appendChild(el('p', '', (run.bonus ? 'You won this realm and can carry on with bonus play: Day ' : 'You have a game in progress: Day ') + (run.night + 1) + ' on ' + (TD.DIFFS[run.diff] || TD.DIFFS.normal).name + ', with ' + run.lives + ' health and ' + Math.floor(run.gold) + ' gold.'));
    const links = el('div', 'links');
    [['Continue', 'btn primary', () => resume(idx)], ['Start over', 'btn', () => showPerks(idx)], ['Back', 'btn', showMenu]].forEach(([label, cls, go]) => { const b = el('button', cls, label); b.onclick = go; links.appendChild(b); });
    s.appendChild(links);
    show(s, true);
  }

  function showPerks(idx) {
    menuHoliday = !!TD.MAPS[idx].holiday;
    const map = TD.MAPS[idx], rnd = TD.rng((Date.now() & 0xffff) + idx);
    const pool = TD.PERKS.slice(), picks = [];
    while (picks.length < 3) picks.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    const s = el('div', 'sheet');
    s.appendChild(el('h2', '', map.name));
    s.appendChild(el('p', '', 'Choose your hero, then pick a boon to begin.'));
    const heroes = el('div', 'heroes');
    let chosen = TD.HEROES[TD.save.hero] ? TD.save.hero : 'knight';
    Object.keys(TD.HEROES).forEach(k => {
      const d = TD.HEROES[k], b = el('button', 'hero-card' + (k === chosen ? ' on' : ''));
      b.appendChild(icon(x => { x.translate(58, 68); x.scale(1.22, 1.22); TD.drawHero(x, 0, 0, 1, 0, false, 0, 0, map.theme, k); }, 120, 90));
      b.appendChild(el('b', '', d.name));
      b.appendChild(el('span', '', d.desc));
      b.appendChild(el('small', '', '<em>' + d.special.name + '</em> ' + d.special.desc));
      b.onclick = () => { chosen = TD.save.hero = k; TD.persist(); TD.sfx('click'); heroes.querySelectorAll('.hero-card').forEach(o => o.classList.toggle('on', o === b)); };
      heroes.appendChild(b);
    });
    s.appendChild(heroes);
    const row = el('div', 'perks');
    picks.forEach(p => {
      const b = el('button', 'perk', '<b>' + p.name + '</b><span>' + p.desc + '</span>');
      b.onclick = () => { hideOverlay(); TD.startMap(idx, p.id, chosen); TD.sfx('upgrade'); if (!TD.save.seenHelp) { TD.save.seenHelp = true; TD.persist(); showHelp(); } };
      row.appendChild(b);
    });
    s.appendChild(row);
    const links = el('div', 'links'); const back = el('button', 'btn', 'Back'); back.onclick = showMenu; links.appendChild(back); s.appendChild(links);
    show(s, true);
  }

  function showEnd() {
    const won = G.phase === 'won', s = el('div', 'sheet card-sheet');
    if (G.map.endless) { // an endless realm always falls in the end, so the ending celebrates the stand
      const boss = TD.ENEMIES[G.map.boss].name, rank = TD.rankOf(G.night), nextRank = TD.RANKS.find(r => r[0] > G.night);
      s.appendChild(el('div', 'eyebrow', (G.newBest ? 'New best!' : 'The legend of ' + G.map.name) + ' · ' + G.diff.name));
      s.appendChild(el('h2', 'win', rank[1]));
      s.appendChild(el('div', 'score', '<b>' + G.night + '</b><span>' + (G.night === 1 ? 'night' : 'nights') + ' held against the cold</span>'));
      const tale = G.raidsWon > 1 ? boss + ' was driven off ' + G.raidsWon + ' times before the keep finally fell. They will sing of this stand for many winters.'
        : G.raidsWon === 1 ? boss + ' was driven off once before the keep finally fell. The village will remember who held the gate.'
        : G.night >= 5 ? 'The keep fell before ' + boss + ' ever showed his face, but every villager got away safely because of you.'
        : 'A short stand, but the villagers got away safely. ' + boss + ' has not seen the last of you.';
      s.appendChild(el('p', 'tale', tale));
      s.appendChild(el('div', 'tally', '<span><b>' + G.raidsWon + '</b>' + (G.raidsWon === 1 ? 'raid' : 'raids') + ' repelled</span><span><b>' + G.kills + '</b>enemies defeated</span><span><b>' + Math.max(G.night, G.prevBest || 0) + '</b>best nights</span>'));
      if (nextRank) s.appendChild(el('p', 'hint', 'Hold for ' + nights(nextRank[0]) + ' to earn the title ' + nextRank[1] + '.'));
    } else if (G.bonus && !won) { // bonus play: the realm was already won, so this celebrates how far they got
      const extra = G.night - G.map.nights;
      s.appendChild(el('div', 'eyebrow', (G.newBest ? 'New best!' : 'Bonus play') + ' · ' + G.diff.name));
      s.appendChild(el('h2', 'win', G.map.name));
      s.appendChild(el('div', 'score', '<b>' + G.night + '</b><span>nights held</span>'));
      s.appendChild(el('p', 'tale', extra ? 'The realm was won after ' + nights(G.map.nights) + ', and you held on for ' + extra + ' more.' : 'The realm was won, but the first bonus night was too much for the keep. Your stars are safe.'));
      s.appendChild(el('div', 'tally', '<span><b>' + G.raidsWon + '</b>' + (G.raidsWon === 1 ? 'raid' : 'raids') + ' repelled</span><span><b>' + G.kills + '</b>enemies defeated</span><span><b>' + Math.max(G.night, G.prevBest || 0) + '</b>best nights</span>'));
    } else {
      s.appendChild(el('h2', won ? 'win' : 'lose', won ? G.map.cheer || 'The realm is safe' : 'The keep has fallen'));
      if (won) s.appendChild(el('div', 'bigstars', stars(G.stars)));
    }
    if (!G.map.endless && (won || !G.bonus)) s.appendChild(el('p', '', (won ? G.map.name + ' held for ' + G.map.nights + ' nights' : 'You held ' + G.map.name + ' for ' + G.night + ' of ' + G.map.nights + ' nights') + ' · ' + G.kills + ' enemies defeated'));
    if (won) s.appendChild(el('p', 'hint', 'Bonus play keeps your towers and never ends: how many nights can you hold? The keep is repaired first.' + (G.prevBest ? ' Your best is ' + nights(G.prevBest) + '.' : '')));
    const links = el('div', 'links');
    const next = TD.MAPS[G.mapIdx + 1];
    if (won) { const b = el('button', 'btn', 'Keep going: bonus play'); b.onclick = () => { hideOverlay(); TD.startBonus(); TD.sfx('upgrade'); }; links.appendChild(b); }
    if (won && next) { const b = el('button', 'btn primary', 'Next realm: ' + next.name); b.onclick = () => showPerks(G.mapIdx + 1); links.appendChild(b); }
    const r = el('button', 'btn' + (won && next ? '' : ' primary'), won ? 'Play again' : G.map.endless || G.bonus ? 'Defend again' : 'Try again'); r.onclick = () => showPerks(G.mapIdx); links.appendChild(r);
    const m = el('button', 'btn', 'Realm select'); m.onclick = showMenu; links.appendChild(m);
    s.appendChild(links);
    show(s, false);
  }
  TD.onEnd = () => setTimeout(showEnd, 900);
  TD.onMapStart = () => { for (const k in cache) delete cache[k]; $('auto').checked = !!G.auto; };

  function showHelp(fromMenu) {
    const s = el('div', 'sheet card-sheet help');
    s.appendChild(el('h2', '', 'How to play'));
    const left = el('div');
    left.innerHTML =
      '<h4>The loop</h4><ul><li><b>Day:</b> spend gold on towers and upgrades. Banners at each road show what is coming.</li>' +
      '<li><b>Night:</b> enemies march on your keep. Survive every night to win the realm, then keep going in bonus play to see how many nights you can hold.</li>' +
      '<li><b>Watch every side:</b> tonight\'s roads are marked in red by day. Most realms open one more road halfway through. Flyers ignore roads and follow the purple flight lines.</li>' +
      '<li><b>Dawn:</b> collect a bounty and farm income. Your game is saved.</li></ul>' +
      '<h4>Your hero</h4><ul><li>Choose from ' + Object.keys(TD.HEROES).length + ' heroes. Move with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or a click.</li>' +
      '<li>The hero fights anything nearby, reveals cloaked enemies and buffs towers inside the aura.</li>' +
      '<li><kbd>Q</kbd> uses their special move, such as Rally or Blizzard.</li></ul>' +
      '<h4>Towers</h4><ul><li><kbd>1</kbd>–<kbd>9</kbd> and <kbd>0</kbd> pick a building, click to place (<kbd>Shift</kbd>: several).</li>' +
      '<li>The Builder raises small turrets on nearby open ground.</li>' +
      '<li>The Blacksmith makes towers and your hero stronger while they are inside his circle.</li>' +
      '<li>The Sky Ship flies after enemies in its circle and can be placed over a road.</li>' +
      '<li>Click a tower to upgrade. Each has two paths — only one can reach tier 3.</li>' +
      '<li><kbd>Z</kbd>/<kbd>X</kbd> upgrade, <kbd>Tab</kbd> targeting, <kbd>Del</kbd> sell. Click the keep to upgrade it and your hero.</li>' +
      '<li><kbd>Space</kbd> start night · <kbd>F</kbd> speed · <kbd>P</kbd> pause</li></ul>';
    s.appendChild(left);
    const right = el('div');
    right.appendChild(el('h4', '', 'Know your enemy'));
    const foes = el('div', 'foes');
    ['goblin', 'scout', 'orc', 'wyvern', 'shaman', 'wraith', 'ogre', 'demon', 'king', 'golem', 'griffin', 'phantom', 'troll', 'robot', 'dragon', 'lich', 'queen', 'krampus'].forEach(t => {
      const def = TD.ENEMIES[t], f = el('div', 'foe');
      f.appendChild(icon(x => { x.translate(17, 17); const k = Math.min(1, 11 / def.r); x.scale(k, k); TD.drawEnemy(x, t, def.r, 0); }, 34));
      f.appendChild(el('div', '', '<b>' + def.name + '</b> <span>— ' + def.tip + '</span>'));
      foes.appendChild(f);
    });
    right.appendChild(foes);
    s.appendChild(right);
    const foot = el('div', 'foot'); const ok = el('button', 'btn primary', fromMenu ? 'Back' : 'Got it');
    ok.onclick = () => (fromMenu ? showMenu() : hideOverlay()); foot.appendChild(ok); s.appendChild(foot);
    show(s, !!fromMenu);
  }

  // ------------------------------------------------------------ main loop
  let last = performance.now(), acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - last) / 1000); last = now;
    const playing = G.phase === 'day' || G.phase === 'night';
    if (playing && !G.paused && !G.overlayPause) {
      acc += real * (G.speed || 1);
      let n = 0;
      while (acc >= 1 / 60 && n++ < 12) { TD.step(1 / 60); acc -= 1 / 60; }
      if (n >= 12) acc = 0;
    } else if (G.map && (G.phase === 'won' || G.phase === 'lost')) {
      // let effects settle behind the end screen
      for (const f of G.fx) f.t += real; G.fx = G.fx.filter(f => f.t < f.life);
    }
    TD.render();
    sync();
    requestAnimationFrame(frame);
  }

  resize();
  TD.initRender(canvas);
  buildCards();
  $('muteBtn').style.opacity = TD.muted ? 0.4 : 1;
  showMenu();
  requestAnimationFrame(frame);
})();
