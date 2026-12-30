// Nightwatch — simulation: state, hero, towers, enemies, projectiles, day/night loop.
(function () {
  const TD = window.TD, W = TD.W, H = TD.H;
  const G = (TD.G = { phase: 'menu' });
  const STEP = 4;
  TD.SKY_ALT = 34; // how high a Sky Ship's keel hangs above the ground
  TD.keys = {};

  // ------------------------------------------------------------ save data
  TD.save = { stars: {}, best: {}, mute: false, seenHelp: false, diff: 'normal' };
  try { Object.assign(TD.save, JSON.parse(localStorage.getItem('nightwatch') || '{}')); } catch (e) { /* ignore */ }
  TD.persist = function () { try { localStorage.setItem('nightwatch', JSON.stringify(TD.save)); } catch (e) { /* ignore */ } };
  TD.persistLocal = TD.persist; // cloud.js wraps TD.persist to upload as well
  TD.muted = !!TD.save.mute;

  // ------------------------------------------------------ games in progress
  // One unfinished game per realm, kept in this browser only. It always holds a daytime state: the
  // night's fighting is not saved, so continuing returns to the day before it.
  const RUNS = 'nightwatch-runs';
  TD.runs = {};
  try { TD.runs = JSON.parse(localStorage.getItem(RUNS) || '{}') || {}; } catch (e) { /* ignore */ }
  function storeRuns() { try { localStorage.setItem(RUNS, JSON.stringify(TD.runs)); } catch (e) { /* ignore */ } }
  TD.clearRuns = function () { TD.runs = {}; storeRuns(); };
  function clearRun() { delete TD.runs[G.map.id]; storeRuns(); }

  TD.saveRun = function () {
    if (G.phase !== 'day' || (!G.night && !G.towers.length && !G.castle.spent)) return;
    const spot = u => ({ x: u.x, y: u.y });
    TD.runs[G.map.id] = {
      at: Date.now(), diff: G.diffKey, perk: G.perk, night: G.night, gold: G.gold, lives: G.lives, maxLives: G.maxLives,
      kills: G.kills, raidsWon: G.raidsWon, prevBest: G.prevBest, bonus: G.bonus,
      castle: { tiers: G.castle.tiers, dealt: G.castle.dealt, kills: G.castle.kills, spent: G.castle.spent },
      hero: { kind: G.hero.kind, x: G.hero.x, y: G.hero.y, dealt: G.hero.dealt, kills: G.hero.kills },
      towers: G.towers.map(t => ({ type: t.type, x: t.x, y: t.y, tiers: t.tiers, mode: t.mode, dealt: t.dealt, kills: t.kills, spent: t.spent, turrets: t.turrets && t.turrets.map(spot) })),
    };
    storeRuns();
  };

  // Picks up the unfinished game in a realm. Returns false if there is none that can be read.
  TD.resumeRun = function (idx) {
    const r = TD.runs[TD.MAPS[idx].id];
    if (!r) return false;
    try {
      if (TD.DIFFS[r.diff]) TD.save.diff = r.diff; // waves and records follow the difficulty it was started on
      TD.startMap(idx, r.perk, r.hero.kind || 'knight'); // games saved before there was a choice had the Knight
      Object.assign(G, { night: r.night, gold: r.gold, lives: r.lives, maxLives: r.maxLives, kills: r.kills, raidsWon: r.raidsWon, prevBest: r.prevBest || 0, bonus: !!r.bonus });
      Object.assign(G.castle, r.castle, { tiers: r.castle.tiers.slice() });
      calcStats(G.castle);
      r.towers.forEach(o => {
        if (!TD.TOWERS[o.type]) return;
        const t = newTower(o.type, o.x, o.y, o.spent);
        Object.assign(t, { tiers: o.tiers.slice(), mode: o.mode, dealt: o.dealt, kills: o.kills });
        if (t.turrets) t.turrets = (o.turrets || []).map(u => newTurret(u.x, u.y));
        calcStats(t);
        G.towers.push(t);
      });
      Object.assign(G.hero, r.hero, { kind: G.hero.kind });
      G.hero.hp = heroMaxHp();
      G.next = TD.genWave(G.map, G.night + 1);
      setBanner('Day ' + (G.night + 1), 'Welcome back  ·  ' + TD.threatText(G.next));
      G.uiDirty = true;
      TD.persist();
      return true;
    } catch (e) { G.phase = 'menu'; clearRun(); return false; }
  };

  // ---------------------------------------------------------------- paths
  function buildPath(w) {
    const p = i => w[Math.max(0, Math.min(w.length - 1, i))];
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    const dense = [];
    for (let i = 0; i < w.length - 1; i++) {
      const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
      for (let k = 0; k < 24; k++) {
        const t = k / 24;
        dense.push({ x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t) });
      }
    }
    dense.push(w[w.length - 1]);
    const pts = [dense[0]];
    let acc = 0;
    for (let i = 1; i < dense.length; i++) {
      const a = dense[i - 1], b = dense[i];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      let t = 0;
      while (acc + (L - t) >= STEP) {
        t += STEP - acc; acc = 0;
        pts.push({ x: a.x + ((b.x - a.x) * t) / L, y: a.y + ((b.y - a.y) * t) / L });
      }
      acc += L - t;
    }
    return { pts, len: (pts.length - 1) * STEP };
  }

  function posAt(path, d) {
    const f = Math.max(0, Math.min(path.pts.length - 1.001, d / STEP));
    const i = Math.floor(f), t = f - i;
    const a = path.pts[i], b = path.pts[i + 1];
    const dx = (b.x - a.x) / STEP, dy = (b.y - a.y) / STEP;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx, dy };
  }
  TD.posAt = posAt;
  TD.sideOf = function (path) { const q = path.pts[0]; return q.x < 0 ? 'west' : q.x > W ? 'east' : q.y < 0 ? 'north' : 'south'; };
  // first point of a path that is comfortably on screen (for markers and previews)
  // "Tonight: from the west and north" for the day banner.
  TD.threatText = function (wave) {
    const sides = [...new Set(wave.roads.map(i => TD.sideOf(G.paths[i])))];
    const list = sides.length > 1 ? sides.slice(0, -1).join(', ') + ' and ' + sides[sides.length - 1] : sides[0];
    return 'Tonight: ' + (wave.roads.length > 1 ? wave.roads.length + ' roads, ' : '') + 'from the ' + list;
  };
  TD.entryOf = function (path) { for (let i = 0; i < path.pts.length; i += 3) { const q = path.pts[i]; if (q.x > 50 && q.x < W - 50 && q.y > 100 && q.y < H - 150) return q; } return path.pts[path.pts.length - 1]; };

  // ---------------------------------------------------------------- stats
  function calcStats(t) {
    const s = Object.assign({}, t.def.base);
    t.def.paths.forEach((p, i) => { for (let k = 0; k < t.tiers[i]; k++) p.ups[k].fn(s); });
    const perk = G.perk;
    if (perk === 'fletcher' && t.type === 'archer') s.dmg *= 1.25;
    if (perk === 'arcane' && t.type === 'wizard') { s.dmg *= 1.2; s.range *= 1.2; }
    if (perk === 'powder' && (t.type === 'cannon' || t.type === 'catapult')) s.splash *= 1.25;
    if (perk === 'harvest' && t.type === 'farm') s.income += 12;
    t.stats = s;
  }

  function heroMaxHp() { return G.hero.def.hp + G.castle.stats.heroHp + (G.perk === 'veteran' ? 60 : 0) + (G.hero.forge ? G.hero.forge.heroHp : 0); }
  function heroMul() { return G.castle.stats.heroDmg * (G.perk === 'veteran' ? 1.5 : 1); }
  function heroDmg() { return G.hero.def.dmg * heroMul() + (G.hero.forge ? G.hero.forge.heroAtk : 0); }
  TD.heroMaxHp = heroMaxHp;
  // Living Legend halves the Keep's rallyCd from 30 to 15, and every hero's special follows it.
  TD.heroCd = () => G.hero.def.special.cd * (G.castle.stats.rallyCd / TD.CASTLE.base.rallyCd);

  // What the blacksmiths give someone standing at (x, y): the best of each bonus, or null outside every circle.
  function forgeAt(x, y) {
    let f = null;
    for (const b of G.towers) {
      if (b.type !== 'smith' || b.frozenT > 0 || Math.hypot(b.x - x, b.y - y) > b.stats.range) continue;
      const s = b.stats;
      f = f || { atk: 0, speed: 1, heroHp: 0, heroAtk: 0, guard: 0, mend: false };
      for (const k of ['atk', 'speed', 'heroHp', 'heroAtk', 'guard']) f[k] = Math.max(f[k], s[k]);
      f.mend = f.mend || s.mend;
    }
    return f;
  }
  // Everything that strengthens a tower where it stands: the hero's aura and a blacksmith.
  function updBuffs(t) {
    const h = G.hero;
    t.buffed = !t.castle && h.down <= 0 && Math.hypot(t.x - h.x, t.y - h.y) < G.castle.stats.aura;
    t.forge = t.castle ? null : forgeAt(t.x, t.y);
  }
  // shots: how many shots share the blacksmith's bonus
  function power(t, dmg, shots) { return (dmg + (t.forge ? t.forge.atk / (shots || 1) : 0)) * (t.buffed ? 1 + G.castle.stats.auraBuff : 1); }
  function tempo(t) { return (t.buffed && G.hero.rallyT > 0 ? 1.5 : 1) * (t.forge ? t.forge.speed : 1); }

  // The hero walks in or out of a blacksmith's circle. Health keeps its proportion, so crossing the line
  // back and forth cannot heal and leaving cannot kill.
  function updHeroForge(h) {
    const was = h.forge, before = heroMaxHp();
    h.forge = forgeAt(h.x, h.y);
    const after = heroMaxHp();
    if (after !== before) h.hp *= after / before;
    if (h.forge && !was) { floater(h.x, h.y - 52, '+' + h.forge.heroHp + ' health' + (h.forge.heroAtk ? ', +' + h.forge.heroAtk + ' attack' : ''), '#ffb066'); TD.sfx('forge'); }
    else if (was && !h.forge) floater(h.x, h.y - 52, 'Blacksmith buff gone', '#d5cdb8', true);
  }

  // ------------------------------------------------------------ lifecycle
  TD.startMap = function (idx, perk, heroKind) {
    const map = TD.MAPS[idx];
    Object.assign(G, {
      mapIdx: idx, map, perk: perk || null,
      paths: map.paths.concat(map.air || []).map((w, i) => Object.assign(buildPath(w.map(p => ({ x: p[0], y: p[1] }))), { air: i >= map.paths.length, opens: i >= map.paths.length ? 1 : TD.roadOpens(map, i) })),
      phase: 'day', night: 0, gold: map.gold + (perk === 'treasury' ? 120 : 0),
      towers: [], enemies: [], projs: [], fx: [], floaters: [], zones: [], queue: [],
      time: 0, nightT: 0, dark: 0, selected: null, placing: null, paused: false,
      kills: 0, raidsWon: 0, bonus: false, shake: 0, banner: null, uiDirty: true, autoT: 0, stars: 0, incomeLast: 0,
    });
    G.speed = G.speed || 1;
    G.roads = G.paths.filter(p => !p.air);
    G.castle = { castle: true, type: 'castle', def: TD.CASTLE, x: map.castle.x, y: map.castle.y, tiers: [0, 0], cd: 0, dealt: 0, kills: 0, spent: 0, mode: 'first', angle: 0 };
    calcStats(G.castle);
    G.diff = TD.diff(); G.diffKey = TD.DIFFS[TD.save.diff] ? TD.save.diff : 'normal';
    G.holdAuto = true; // auto-start waits until the player has started one night themselves
    G.prevBest = (TD.save.best || {})[TD.bestKey(map)] || 0;
    G.maxLives = Math.round(map.lives * G.diff.lives) + (perk === 'walls' ? 8 : 0);
    G.lives = G.maxLives;
    const hx = Math.max(60, map.castle.x - 95), hy = map.castle.y + 10;
    const kind = [heroKind, TD.save.hero, 'knight'].find(k => Object.hasOwn(TD.HEROES, k || ''));
    G.hero = { hero: true, kind, def: TD.HEROES[kind], stormT: 0, rageT: 0, x: hx, y: hy, homeX: hx, homeY: hy, tx: null, ty: null, hp: 1, cd: 0, down: 0, face: 1, swing: 0, angle: 0, rallyT: 0, rallyCd: 0, hurtT: 0, dealt: 0, kills: 0, moving: false };
    G.hero.hp = heroMaxHp();
    G.next = TD.genWave(map, 1);
    setBanner('Day 1', 'Build your defences  ·  ' + TD.threatText(G.next));
    if (TD.onMapStart) TD.onMapStart();
  };

  function setBanner(text, sub, boss) { G.banner = { text, sub: sub || '', t: 3.2, boss: !!boss }; }
  TD.setBanner = setBanner;

  TD.startNight = function () {
    if (G.phase !== 'day') return;
    TD.saveRun();
    const wave = G.next;
    G.holdAuto = false;
    G.phase = 'night'; G.nightT = 0; G.queue = []; G.hpMul = wave.hpMul; G.placing = G.placing; G.uiDirty = true;
    wave.groups.forEach(g => { for (let i = 0; i < g.count; i++) G.queue.push({ t: g.delay + i * g.gap, type: g.type, path: g.path, hpMul: g.hpMul }); });
    G.queue.sort((a, b) => a.t - b.t);
    if (wave.raid) { setBanner(TD.ENEMIES[wave.boss].name + ' raids the keep', (wave.raid > 1 ? 'Raid ' + wave.raid + '  ·  stronger than before, with ' : 'Bringing ') + wave.escort + ' minions', true); TD.sfx('boss'); }
    else if (wave.boss && !TD.ENEMIES[wave.boss].mini) { setBanner(TD.ENEMIES[wave.boss].name, TD.ENEMIES[wave.boss].intro || 'Boss approaching!', true); TD.sfx('boss'); }
    else { const mini = TD.ENEMIES[wave.boss]; setBanner(mini ? mini.name + ' leads the raid' : 'Night ' + (G.night + 1), mini ? mini.hint : 'They are coming', !!mini); TD.sfx('horn'); }
  };

  function endNight() {
    G.night++;
    G.zones.length = 0;
    const h = G.hero;
    if (h.down > 0) { h.down = 0; h.x = h.homeX; h.y = h.homeY; }
    h.hp = heroMaxHp();
    if (G.night >= G.map.nights && !G.bonus) return win();
    recordBest();
    dawn();
    TD.sfx('dawn');
  }

  // Pays the night's income, prepares the next wave and saves the game.
  function dawn() {
    G.phase = 'day';
    let income = Math.round((G.map.income + 10 * G.night) * G.diff.income), interest = 0;
    G.towers.forEach(t => {
      if (!t.def.econ) return;
      let g = t.stats.income;
      if (t.stats.interest) { const i = Math.min(t.stats.cap, Math.floor(G.gold * t.stats.interest)); interest += i; g += i; }
      income += g;
      floater(t.x, t.y - 26, '+' + g, '#ffd95a');
    });
    G.gold += income; G.incomeLast = income;
    G.next = TD.genWave(G.map, G.night + 1);
    G.autoT = 2.5; G.uiDirty = true;
    if (G.next.fresh.length) { G.gold += 100; setBanner('A new road has opened', 'Enemies will also come from the ' + TD.sideOf(G.paths[G.next.fresh[0]]) + ' tonight  ·  +' + (income + 100) + ' gold with war chest', true); }
    else if (G.next.boss && TD.ENEMIES[G.next.boss].mini) setBanner(TD.ENEMIES[G.next.boss].name + ' comes tonight', TD.ENEMIES[G.next.boss].hint + '  ·  +' + income + ' gold', true);
    else setBanner('Dawn', 'Night ' + G.night + ' survived  ·  +' + income + ' gold  ·  ' + TD.threatText(G.next), false);
    TD.saveRun();
  }

  // High score in an endless realm or in bonus play: nights survived. Written every dawn, so leaving early still counts.
  // Only this browser is written here; cloud.js sends it when the game ends or the player leaves.
  function recordBest() {
    if (!G.map.endless && !G.bonus) return;
    const best = (TD.save.best = TD.save.best || {}), key = TD.bestKey(G.map);
    if (G.night > (best[key] || 0)) { best[key] = G.night; TD.persistLocal(); }
  }

  function win() {
    G.stars = G.lives >= G.maxLives ? 3 : G.lives >= G.maxLives / 2 ? 2 : 1;
    G.firstClear = !TD.save.stars[G.map.id];
    TD.save.stars[G.map.id] = Math.max(TD.save.stars[G.map.id] || 0, G.stars);
    // Set up and save the next day right away, so bonus play can start now or later from the menu.
    G.bonus = true; G.lives = G.maxLives; // the keep is repaired, so everyone starts bonus play on equal terms
    recordBest(); dawn();
    G.phase = 'won';
    TD.persist(); TD.sfx('win');
    if (TD.onEnd) TD.onEnd();
  }

  // Carry on past a realm's last night until the keep falls.
  TD.startBonus = function () {
    if (G.phase !== 'won') return;
    G.phase = 'day'; G.holdAuto = true; G.uiDirty = true;
    setBanner('Bonus play', 'Day ' + (G.night + 1) + '  ·  the nights never end now. How long can you hold?');
  };
  function lose() {
    G.phase = 'lost'; G.lives = 0; clearRun(); TD.sfx(G.map.endless || G.bonus ? 'finale' : 'lose');
    if (G.map.endless || G.bonus) { G.newBest = G.night > G.prevBest; recordBest(); TD.persist(); }
    if (TD.onEnd) TD.onEnd();
  }

  // ------------------------------------------------------------- building
  TD.costOf = function (type) {
    const def = TD.TOWERS[type];
    if (type === 'farm') return def.cost + 40 * G.towers.filter(t => t.type === 'farm').length;
    return def.cost;
  };

  // type is optional; only the Sky Ship, which hangs in the air, may go over a road.
  TD.canPlace = function (x, y, type) {
    if (x < 28 || x > W - 28 || y < 76 || y > H - 112) return false;
    if (Math.hypot(x - G.castle.x, y - G.castle.y) < 84) return false;
    for (const t of G.towers) if (Math.hypot(x - t.x, y - t.y) < 46) return false;
    if (type === 'sky') return y >= 110; // room for the balloon below the top bar
    for (const p of G.roads) for (let i = 0; i < p.pts.length; i += 2) {
      const q = p.pts[i];
      if (Math.abs(q.x - x) < 40 && Math.abs(q.y - y) < 40 && Math.hypot(q.x - x, q.y - y) < 39) return false;
    }
    return true;
  };

  function newTower(type, x, y, spent) {
    const t = { type, def: TD.TOWERS[type], x, y, tiers: [0, 0], cd: 0.2, mode: 'first', angle: -Math.PI / 2, dealt: 0, kills: 0, spent, recoil: 0, born: G.time };
    if (type === 'builder') t.turrets = [];
    if (type === 'sky') t.ships = [newShip(t)];
    return t;
  }
  const newTurret = (x, y) => ({ x, y, cd: 0.3, angle: -Math.PI / 2, born: G.time });

  const newShip = t => ({ x: t.x, y: t.y, vx: 0, vy: 0, cd: 0.3, face: 1, tgt: null });

  TD.place = function (type, x, y) {
    const cost = TD.costOf(type);
    if (G.gold < cost || !TD.canPlace(x, y, type)) { TD.sfx('deny'); return null; }
    G.gold -= cost;
    const t = newTower(type, x, y, cost);
    calcStats(t);
    // a tower placed on a support turret, or on the site of one being built, replaces it; its workshop builds another elsewhere
    for (const b of G.towers) if (b.turrets) {
      b.turrets = b.turrets.filter(u => Math.hypot(u.x - x, u.y - y) >= 38);
      if (b.site && Math.hypot(b.site.x - x, b.site.y - y) < 38) b.site = null;
    }
    G.towers.push(t);
    fx({ kind: 'ring', x, y, r: 40, life: 0.35, color: '#fff' });
    TD.sfx('build'); G.uiDirty = true;
    return t;
  };

  TD.upCost = function (t, pi) {
    const up = t.def.paths[pi].ups[t.tiers[pi]];
    if (!up) return Infinity;
    return Math.round(up.cost * (G.perk === 'tinker' ? 0.88 : 1));
  };
  // 'ok' | 'max' | 'locked' (other path already at tier 3)
  TD.upState = function (t, pi) {
    if (t.tiers[pi] >= 3) return 'max';
    if (!t.castle && t.tiers[pi] === 2 && t.tiers[1 - pi] === 3) return 'locked';
    return 'ok';
  };
  TD.upgrade = function (t, pi) {
    if (TD.upState(t, pi) !== 'ok') return false;
    const cost = TD.upCost(t, pi);
    if (G.gold < cost) { TD.sfx('deny'); return false; }
    G.gold -= cost; t.spent += cost;
    const hadWalls = t.stats.walls || 0;
    t.tiers[pi]++;
    calcStats(t);
    if (t.castle) {
      const add = (t.stats.walls || 0) - hadWalls;
      if (add > 0) { G.maxLives += add; G.lives = Math.min(G.maxLives, G.lives + add); }
      G.hero.hp = Math.min(heroMaxHp(), G.hero.hp + 60);
    }
    fx({ kind: 'ring', x: t.x, y: t.y, r: 55, life: 0.5, color: '#ffd95a' });
    for (let i = 0; i < 10; i++) spark(t.x, t.y - 10, '#ffd95a', 90);
    TD.sfx('upgrade'); G.uiDirty = true;
    return true;
  };
  TD.sellValue = t => Math.floor(t.spent * 0.7);
  TD.sell = function (t) {
    if (t.castle) return;
    G.gold += TD.sellValue(t);
    G.towers.splice(G.towers.indexOf(t), 1);
    if (G.selected === t) G.selected = null;
    floater(t.x, t.y - 20, '+' + TD.sellValue(t), '#ffd95a');
    TD.sfx('sell'); G.uiDirty = true;
  };

  TD.rally = function () {
    const h = G.hero;
    if (G.phase !== 'night' && G.phase !== 'day') return;
    if (h.down > 0 || h.rallyCd > 0) { TD.sfx('deny'); return; }
    const sp = h.def.special;
    h.rallyCd = TD.heroCd();
    if (h.kind === 'knight') {
      h.rallyT = sp.dur;
      fx({ kind: 'ring', x: h.x, y: h.y, r: G.castle.stats.aura, life: 0.6, color: '#ffd95a' });
      TD.sfx('rally');
    } else if (h.kind === 'ranger') {
      h.stormT = sp.dur; h.stormTick = 0;
      TD.sfx('rally');
    } else if (h.kind === 'frost') {
      splash(h.x, h.y, sp.r, heroDmg() * 1.5, { src: h, s: { type: 'magic', air: true, stun: sp.stun, slow: 0.5, slowT: sp.stun + 1.5 } });
      fx({ kind: 'boom', x: h.x, y: h.y, r: sp.r, life: 0.6, color: '#bfe6ff' });
      for (let i = 0; i < 30; i++) spark(h.x, h.y - 10, '#e8f6ff', 330);
      TD.sfx('blizzard');
    } else if (h.kind === 'viking') {
      h.rageT = sp.dur;
      fx({ kind: 'ring', x: h.x, y: h.y, r: 80, life: 0.5, color: '#ff5a3c' });
      TD.sfx('roar');
    } else if (h.kind === 'dragon') {
      // Three patches of burning ground in a line, aimed where they catch the most enemies (straight ahead if there are none).
      const patches = a => [55, 125, 195].map(d => ({ x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d }));
      const foes = heroTargets(h, 240).filter(e => !e.flying);
      let a = h.face > 0 ? 0 : Math.PI, most = 0;
      for (const e of foes) {
        const b = Math.atan2(e.y - h.y, e.x - h.x), spots = patches(b);
        const n = foes.filter(o => spots.some(q => Math.hypot(o.x - q.x, o.y - q.y) < 42 + o.r)).length;
        if (n > most) { most = n; a = b; }
      }
      h.face = Math.cos(a) >= 0 ? 1 : -1;
      patches(a).forEach(q => G.zones.push({ x: q.x, y: q.y, r: 42, t: sp.dur, dps: sp.dps * heroMul(), src: h }));
      fx({ kind: 'breath', x: h.x, y: h.y - 16, a, r: 230, life: 0.45 });
      TD.sfx('roar');
    }
  };

  // --------------------------------------------------------------- effects
  function fx(o) { o.t = 0; G.fx.push(o); }
  function spark(x, y, color, sp) {
    const a = Math.random() * Math.PI * 2, v = (sp || 70) * (0.4 + Math.random() * 0.6);
    G.fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, color, life: 0.35 + Math.random() * 0.25, t: 0 });
  }
  function floater(x, y, text, color, big) { G.floaters.push({ x, y, text, color, t: 0, life: 1, big }); }

  // --------------------------------------------------------------- enemies
  function spawn(type, pathIdx, d, off, hpMul) {
    const def = TD.ENEMIES[type];
    const hp = def.hp * (hpMul || G.hpMul || 1);
    const e = {
      type, def, path: pathIdx, d: d || 0, off: off != null ? off : (Math.random() * 2 - 1) * (def.boss ? 0 : 11),
      hp, maxHp: hp, speed: def.speed * (G.map.pace || 1) * (0.94 + Math.random() * 0.12), r: def.r, armor: def.armor || 0, ward: def.ward || 0,
      flying: !!def.flying, cloak: !!def.cloak, alive: true, slowT: 0, slowF: 0, burnT: 0, burnDps: 0, poisonT: 0, poisonDps: 0,
      stunT: 0, hasteT: 0, shroudT: 0, diveT: 0, abT: 2 + Math.random() * 2, hitT: 0, x: 0, y: 0, dx: 1, dy: 0, rem: 0, born: G.time, revealed: false,
    };
    placeEnemy(e);
    G.enemies.push(e);
    return e;
  }
  TD.spawn = spawn;

  function placeEnemy(e) {
    const path = G.paths[e.path];
    const p = posAt(path, e.d);
    e.x = p.x - p.dy * e.off; e.y = p.y + p.dx * e.off; e.dx = p.dx; e.dy = p.dy;
    e.rem = path.len - e.d;
  }

  function hurt(e, dmg, type, src, ap) {
    if (!e.alive) return 0;
    if (type === 'phys') dmg = Math.max(dmg * 0.15, dmg - e.armor * (1 - (ap || 0)));
    else if (type === 'magic') dmg *= 1 - e.ward;
    dmg = Math.min(dmg, e.hp);
    e.hp -= dmg;
    if (type !== 'true') e.hitT = 0.12; // no flash for burn and poison, which hurt every frame
    if (src) src.dealt += dmg;
    if (e.hp <= 0.001) kill(e, src);
    return dmg;
  }

  function kill(e, src) {
    e.alive = false;
    const gold = Math.max(1, Math.round(e.def.gold * (G.perk === 'bounty' ? 1.2 : 1)));
    G.gold += gold; G.kills++;
    if (G.next.raid && e.type === G.map.boss) G.raidsWon++;
    if (src) src.kills++;
    if (e.def.gold >= 10) { floater(e.x, e.y - e.r - 6, '+' + gold, '#ffd95a'); }
    const col = TD.enemyColor ? TD.enemyColor(e.type) : '#fff';
    for (let i = 0; i < (e.def.boss ? 40 : 6); i++) spark(e.x, e.y, col, e.def.boss ? 220 : 80);
    if (e.def.boss || e.def.mini) { G.shake = 0.5; fx({ kind: 'boom', x: e.x, y: e.y, r: 120, life: 0.6, color: '#fff' }); TD.sfx('boom'); TD.sfx('coin'); }
    if (e.def.split) {
      const [type, n] = e.def.split;
      for (let i = 0; i < n; i++) spawn(type, e.path, Math.max(0, e.d - Math.random() * (n > 5 ? 90 : 26)), (Math.random() * 2 - 1) * 14);
    }
  }

  // The tricks of the holiday bosses (see TD.ENEMIES). Neither works while the boss is stunned.
  function holidayBoss(e, dt) {
    const def = e.def;
    if (e.stunT > 0) return;
    if (def.hop) {
      e.leapT = (e.leapT == null ? 3 : e.leapT) - dt;
      if (e.leapT <= 0) { e.leapT = 3; e.hopT = 0.3; e.d += def.hop; fx({ kind: 'ring', x: e.x, y: e.y, r: 45, life: 0.4, color: '#ffc4dc' }); }
    }
    if (def.rewind && !e.rewound && e.hp < e.maxHp * def.rewind) {
      e.rewound = true;
      fx({ kind: 'ring', x: e.x, y: e.y, r: 90, life: 0.6, color: '#ffd95a' });
      e.d = Math.max(0, e.d - 220); e.hp = e.maxHp * 0.7; e.burnT = e.poisonT = 0;
      placeEnemy(e);
      fx({ kind: 'ring', x: e.x, y: e.y, r: 90, life: 0.6, color: '#ffd95a' });
      floater(e.x, e.y - e.r - 34, 'Time turns back!', '#ffd95a'); TD.sfx('zap');
    }
  }

  function updEnemy(e, dt) {
    let sp = e.speed;
    if (e.hitT > 0) e.hitT -= dt;
    if (e.hopT > 0) e.hopT -= dt;
    if (G.fury) sp *= G.fury; // a night that drags on: no slowing, and they speed up
    else if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowF; }
    if (e.hasteT > 0) { e.hasteT -= dt; sp *= 1.25; }
    if (e.diveT > 0) { e.diveT -= dt; sp *= 2.4; }
    if (e.shroudT > 0) e.shroudT -= dt;
    e.cloak = !!e.def.cloak || e.shroudT > 0;
    if (e.burnT > 0) { e.burnT -= dt; hurt(e, e.burnDps * dt, 'true', e.burnSrc); }
    if (e.poisonT > 0) { e.poisonT -= dt; hurt(e, e.poisonDps * dt, 'true', e.poisonSrc); }
    if (!e.alive) return;
    if (e.stunT > 0 && !G.fury) e.stunT -= dt; else e.d += sp * dt;
    const def = e.def;
    if (def.regen && e.hp < e.maxHp && !(e.burnT > 0 || e.poisonT > 0)) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * def.regen * dt);
      if (Math.random() < dt * 5) spark(e.x, e.y - e.r, '#7dffb0', 40);
    }
    if (def.heal || def.haste || def.teleport || def.brood || def.freeze || def.summon || def.shroud || def.dive) {
      e.abT -= dt;
      if (e.abT <= 0) {
        if (def.heal) {
          e.abT = 1.2;
          let any = false;
          for (const o of G.enemies) if (o.alive && !o.def.boss && !o.def.heal && o.hp < o.maxHp && G.time - (o.healAt || 0) > 1 && Math.hypot(o.x - e.x, o.y - e.y) < 95) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.05 + 3); o.healAt = G.time; any = true; }
          if (any) fx({ kind: 'ring', x: e.x, y: e.y, r: 95, life: 0.5, color: '#7dffb0' });
        } else if (def.haste) {
          e.abT = 0.5;
          for (const o of G.enemies) if (o !== e && o.alive && Math.hypot(o.x - e.x, o.y - e.y) < 130) o.hasteT = 0.7;
        } else if (def.summon) {
          e.abT = 5;
          fx({ kind: 'ring', x: e.x, y: e.y, r: 45, life: 0.5, color: '#f2c14e' });
          for (let i = 0; i < def.summon[1]; i++) spawn(def.summon[0], e.path, Math.max(0, e.d + 14 - i * 28), (i % 2 ? -1 : 1) * 12);
        } else if (def.shroud) {
          e.abT = 0.5;
          for (const o of G.enemies) if (o !== e && o.alive && Math.hypot(o.x - e.x, o.y - e.y) < 110) o.shroudT = 0.8;
        } else if (def.dive) {
          e.abT = 5; e.diveT = 1;
          fx({ kind: 'ring', x: e.x, y: e.y - 18, r: 45, life: 0.4, color: '#ffe28a' });
          TD.sfx('zap');
        } else if (def.teleport) {
          e.abT = 8;
          fx({ kind: 'ring', x: e.x, y: e.y, r: 50, life: 0.4, color: '#c58cff' });
          for (let i = 0; i < 2; i++) spawn('goblin', e.path, e.d - 10 * i);
          e.d += 90; placeEnemy(e);
          fx({ kind: 'ring', x: e.x, y: e.y, r: 50, life: 0.4, color: '#c58cff' });
          TD.sfx('zap');
        } else if (def.freeze) {
          e.abT = 6.5;
          fx({ kind: 'ring', x: e.x, y: e.y, r: 170, life: 0.6, color: '#bfe6ff' });
          for (const t of G.towers) if (!t.def.econ && !t.ships && Math.hypot(t.x - e.x, t.y - e.y) < 170) t.frozenT = 2.5;
          TD.sfx('zap');
        } else if (def.brood) {
          e.abT = 4;
          for (let i = 0; i < 2; i++) spawn('spiderling', e.path, e.d + 10 + i * 8);
        }
      }
    }
    if (def.hop || def.rewind) holidayBoss(e, dt);
    const path = G.paths[e.path];
    if (e.d >= path.len) {
      e.alive = false;
      if (TD.onLeak) TD.onLeak(e);
      G.lives -= def.leak; G.shake = Math.max(G.shake, 0.3);
      fx({ kind: 'boom', x: G.castle.x, y: G.castle.y, r: 70, life: 0.4, color: '#ff6b5a' });
      TD.sfx('leak');
      if (G.lives <= 0) lose();
      return;
    }
    placeEnemy(e);
    const h = G.hero;
    if (h.down <= 0) {
      const dh = Math.hypot(h.x - e.x, h.y - e.y);
      if (e.cloak) e.revealed = dh < G.castle.stats.aura || Math.hypot(G.castle.x - e.x, G.castle.y - e.y) < 170;
      if (def.melee && dh < e.r + 34) { h.hp -= def.melee * dt * (h.forge ? 1 - h.forge.guard : 1) * (h.rageT > 0 ? 0.5 : 1); h.hurtT = 3; }
    } else if (e.cloak) e.revealed = Math.hypot(G.castle.x - e.x, G.castle.y - e.y) < 170;
  }

  // ------------------------------------------------------------------ hero
  // Enemies the hero can reach from where they stand, nearest first.
  function heroTargets(h, range) {
    const near = [];
    for (const e of G.enemies) {
      if (!e.alive || (e.cloak && !e.revealed)) continue;
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < range + e.r) near.push([d, e]);
    }
    return near.sort((a, b) => a[0] - b[0]).map(n => n[1]);
  }

  function heroAttack(h, targets) {
    const d = h.def, dmg = heroDmg(), e = targets[0], n = d.hits[G.castle.stats.sweep > TD.CASTLE.base.sweep ? 1 : 0];
    if (d.attack === 'melee') {
      targets.slice(0, n).forEach(o => hurt(o, dmg, 'phys', h, 0.5));
      TD.sfx('slash');
    } else if (d.attack === 'arrow') {
      const s = { type: 'phys', ap: 0.5, air: true, detect: true };
      targets.slice(0, n).forEach(o => G.projs.push({ kind: 'arrow', x: h.x, y: h.y - 20, tgt: o, tx: o.x, ty: o.y, speed: 700, src: h, dmg, s, left: 1, rot: 0 }));
      TD.sfx('arrow');
    } else if (d.attack === 'frost') {
      const s = { type: 'magic', air: true, frost: true, splash: n, slow: d.slow, slowT: d.slowT };
      G.projs.push({ kind: 'bolt', x: h.x, y: h.y - 30, tgt: e, tx: e.x, ty: e.y, speed: 460, src: h, dmg, s });
      TD.sfx('bolt');
    } else if (d.attack === 'fire') { // a cone of flame toward the nearest enemy
      const s = { burn: d.burn * heroMul(), burnT: d.burnT };
      targets.filter(o => Math.cos(Math.atan2(o.y - h.y, o.x - h.x) - h.angle) > 0.8).slice(0, n).forEach(o => { hurt(o, dmg, 'magic', h); applyStatus(o, s, h); });
      fx({ kind: 'breath', x: h.x, y: h.y - 16, a: h.angle, r: d.range, life: 0.28 });
      TD.sfx('breath');
    }
  }

  function updHero(dt) {
    const h = G.hero, K = TD.keys;
    if (h.rallyT > 0) h.rallyT -= dt;
    if (h.rallyCd > 0) h.rallyCd -= dt;
    if (h.rageT > 0) h.rageT -= dt;
    if (h.swing > 0) h.swing -= dt;
    if (h.down > 0) {
      h.down -= dt;
      if (h.down <= 0) { h.x = h.homeX; h.y = h.homeY; h.hp = heroMaxHp(); h.tx = null; fx({ kind: 'ring', x: h.x, y: h.y, r: 50, life: 0.5, color: '#ffd95a' }); }
      return;
    }
    let mx = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0);
    let my = (K.s || K.arrowdown ? 1 : 0) - (K.w || K.arrowup ? 1 : 0);
    if (mx || my) { h.tx = null; const l = Math.hypot(mx, my); mx /= l; my /= l; }
    else if (h.tx != null) {
      const dx = h.tx - h.x, dy = h.ty - h.y, l = Math.hypot(dx, dy);
      if (l < 5) h.tx = null; else { mx = dx / l; my = dy / l; }
    }
    const sp = h.def.speed * (G.perk === 'warhorse' ? 1.35 : 1) * (h.rageT > 0 ? 1.35 : 1);
    h.moving = !!(mx || my);
    if (h.moving) {
      h.x = Math.max(22, Math.min(W - 22, h.x + mx * sp * dt));
      h.y = Math.max(64, Math.min(H - 100, h.y + my * sp * dt));
      if (mx) h.face = mx > 0 ? 1 : -1;
    }
    updHeroForge(h);
    h.hurtT -= dt;
    const max = heroMaxHp();
    if ((h.hurtT <= 0 || (h.forge && h.forge.mend)) && h.hp < max) h.hp = Math.min(max, h.hp + 12 * dt);
    h.cd -= dt * (h.rallyT > 0 ? 1.6 : h.rageT > 0 ? 2 : 1);
    if (h.cd <= 0) {
      const near = heroTargets(h, h.def.range);
      if (near.length) {
        h.cd = h.def.rate; h.swing = 0.18;
        h.angle = Math.atan2(near[0].y - h.y, near[0].x - h.x);
        if (near[0].x !== h.x) h.face = near[0].x > h.x ? 1 : -1;
        heroAttack(h, near);
      }
    }
    if (h.stormT > 0) { // Arrow Storm: a volley lands every half second
      h.stormT -= dt; h.stormTick -= dt;
      if (h.stormTick <= 0) {
        const r = h.def.special.r;
        h.stormTick += 0.5;
        heroTargets(h, r).forEach(e => { hurt(e, heroDmg(), 'phys', h, 0.5); fx({ kind: 'fall', x: e.x, y: e.y, life: 0.22 }); });
        for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; fx({ kind: 'fall', x: h.x + Math.cos(a) * q, y: h.y + Math.sin(a) * q, life: 0.18 + Math.random() * 0.3 }); }
        TD.sfx('arrow');
      }
    }
    if (h.hp <= 0) {
      h.hp = 0; h.down = 8; h.tx = null; h.stormT = 0; h.rageT = 0;
      for (let i = 0; i < 14; i++) spark(h.x, h.y, '#ffd95a', 120);
      setBanner('The ' + h.def.name + ' has fallen', 'Returning to the keep in 8 seconds');
    }
  }

  // ---------------------------------------------------------------- towers
  function visible(s, e) { return e.alive && (!e.flying || s.air) && (!e.cloak || s.detect || e.revealed); }

  function pickTargets(t, s, n) {
    const r2 = s.range * s.range, m2 = (s.minRange || 0) * (s.minRange || 0), list = [];
    for (const e of G.enemies) {
      if (!visible(s, e)) continue;
      const dx = e.x - t.x, dy = e.y - t.y, d2 = dx * dx + dy * dy, rr = s.range + e.r;
      if (d2 > rr * rr || d2 < m2) continue;
      e._k = t.mode === 'first' ? e.rem : t.mode === 'last' ? -e.rem : t.mode === 'strong' ? -e.hp * 10000 + e.rem : d2;
      list.push(e);
    }
    if (list.length > 1) list.sort((a, b) => a._k - b._k);
    return n < list.length ? list.slice(0, n) : list;
  }

  // Where a workshop puts its next turret: open ground inside its range, as close to a road as it can get.
  function turretSpot(t) {
    let best = null;
    for (let r = 50; r <= t.stats.range; r += 14) for (let a = 0; a < 6.28; a += 0.35) {
      const x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r * 0.85;
      if (x < 24 || x > W - 24 || y < 72 || y > H - 110 || Math.hypot(x - G.castle.x, y - G.castle.y) < 80) continue;
      if (G.towers.some(o => Math.hypot(o.x - x, o.y - y) < 40 || (o.turrets || []).some(u => Math.hypot(u.x - x, u.y - y) < 30) || (o.site && Math.hypot(o.site.x - x, o.site.y - y) < 30))) continue;
      let d = 1e9;
      for (const p of G.roads) for (let i = 0; i < p.pts.length; i += 2) d = Math.min(d, Math.hypot(p.pts[i].x - x, p.pts[i].y - y));
      if (d < 30) continue;
      if (!best || d < best.d) best = { x, y, d };
    }
    return best;
  }
  function updBuilder(t, dt) {
    const s = t.stats;
    if (t.frozenT > 0) { t.frozenT -= dt; return; }
    if (t.turrets.length > s.turrets) t.turrets.length = s.turrets;
    if (t.turrets.length < s.turrets) {
      if (!t.site) { const p = turretSpot(t); if (p) t.site = { x: p.x, y: p.y, t: 0 }; }
      if (t.site) {
        t.site.t += dt; t.recoil = 1;
        if (t.site.t >= s.buildT) {
          t.turrets.push(newTurret(t.site.x, t.site.y));
          fx({ kind: 'ring', x: t.site.x, y: t.site.y, r: 26, life: 0.35, color: '#ffd95a' }); TD.sfx('build');
          t.site = null; G.uiDirty = true;
        }
      }
    }
    updBuffs(t);
    const ts = t.tstats || (t.tstats = {});
    Object.assign(ts, { dmg: power(t, s.tDmg, s.turrets), range: s.tRange, rate: s.tRate, ap: s.tAp, splash: s.tSplash, type: s.tSplash ? 'explosive' : 'phys', air: true, pierce: 1 });
    for (const u of t.turrets) {
      u.cd -= dt * tempo(t);
      if (u.cd > 0) continue;
      u.mode = t.mode;
      const e = pickTargets(u, ts, 1)[0];
      if (!e) continue;
      u.cd = ts.rate; u.angle = Math.atan2(e.y - u.y, e.x - u.x); u.kick = 1;
      G.projs.push({ kind: ts.splash ? 'shell' : 'arrow', x: u.x, y: u.y - 12, tgt: e, tx: e.x, ty: e.y, speed: 600, src: t, dmg: ts.dmg, s: ts, left: 1, rot: 0 });
    }
  }

  // Earth Shaker: raise a fist when an enemy comes close, then smash the ground for everything in range.
  function quake(t, mul) {
    const s = t.stats;
    splash(t.x, t.y, s.range, power(t, s.dmg) * mul, { s, src: t });
    for (const e of G.enemies) {
      if (!e.alive || e.flying || Math.hypot(e.x - t.x, e.y - t.y) > s.range + e.r) continue;
      e.hopT = 0.3;
      if (s.push && mul === 1 && !G.fury && !e.def.boss && !e.def.steady) e.d = Math.max(0, e.d - s.push);
    }
    fx({ kind: 'quake', x: t.x, y: t.y + 6, r: s.range, life: mul === 1 ? 0.9 : 0.6, seed: Math.random() * 6.28, color: s.huge ? '#ffb347' : '#6b5138' });
    G.shake = Math.max(G.shake, (s.huge ? 0.26 : 0.16) * mul);
    TD.sfx('smash');
  }
  function updShaker(t, dt) {
    const s = t.stats;
    if (t.frozenT > 0) { t.frozenT -= dt; return; }
    updBuffs(t);
    if (t.afterT > 0) { t.afterT -= dt; if (t.afterT <= 0) quake(t, s.after || 0); }
    t.cd -= dt * tempo(t);
    if (t.wind > 0) { // fist in the air: it always comes down
      t.wind += dt;
      if (t.wind < s.windup) return;
      t.wind = 0; t.recoil = 2.2;
      quake(t, 1);
      for (let i = 0; i < 10; i++) spark(t.x + t.face * 16, t.y + 6, '#a98a62', 130);
      if (s.after) t.afterT = 0.45;
      return;
    }
    if (t.cd > 0) return;
    const e = pickTargets(t, s, 1)[0];
    if (!e) return;
    t.face = e.x >= t.x ? 1 : -1;
    t.angle = t.face > 0 ? 0 : Math.PI;
    t.wind = 0.001; t.cd = s.rate;
  }

  // Sky Ship: each ship sails after a target inside the circle, keeps above it and drops bombs. With
  // nobody to chase it drifts back to its mooring.
  function updSky(t, dt) {
    const s = t.stats, n = s.ships;
    while (t.ships.length < n) t.ships.push(newShip(t));
    updBuffs(t);
    t.ships.forEach((u, i) => {
      u.cd -= dt * tempo(t);
      const ok = e => e && visible(s, e) && Math.hypot(e.x - t.x, e.y - t.y) <= s.range + e.r;
      if (!ok(u.tgt)) {
        const list = pickTargets(t, s, Infinity);
        u.tgt = list.find(e => !t.ships.some(o => o !== u && o.tgt === e)) || list[0] || null;
      }
      const e = u.tgt, fall = 0.4, a = i * 2.1 + 0.5;
      let gx = t.x + (n > 1 ? Math.cos(a) * 34 : 0), gy = t.y + (n > 1 ? Math.sin(a) * 26 : 0), sp = 0;
      if (e) {
        // aim where the enemy will be when the bomb lands
        sp = e.stunT > 0 && !G.fury ? 0 : e.speed * (G.fury || (e.slowT > 0 ? 1 - e.slowF : 1));
        const p = posAt(G.paths[e.path], e.d + sp * fall); gx = Math.max(30, Math.min(W - 30, p.x)); gy = Math.max(100, Math.min(H - 60, p.y)); // stay on screen
      }
      const dx = gx - u.x, dy = gy - u.y, d = Math.hypot(dx, dy), v = Math.min(s.fly, d * 5), k = Math.min(1, dt * 7);
      u.vx += ((d ? dx / d : 0) * v - u.vx) * k; u.vy += ((d ? dy / d : 0) * v - u.vy) * k;
      u.x += u.vx * dt; u.y += u.vy * dt;
      if (Math.abs(u.vx) > 12) u.face = u.vx > 0 ? 1 : -1;
      if (!e || u.cd > 0 || d > 26 || Math.hypot(e.x - u.x, e.y - u.y) > 60) return;
      u.cd = s.rate;
      const dmg = power(t, s.dmg, s.bombs * n);
      for (let b = 0; b < s.bombs; b++) {
        const q = posAt(G.paths[e.path], Math.max(0, e.d + sp * fall + (b - (s.bombs - 1) / 2) * 38));
        G.projs.push({ kind: 'bomb', x: u.x, y: u.y, sx: u.x, sy: u.y, tx: q.x, ty: q.y, t: 0, life: fall + b * 0.08, src: t, dmg, s });
      }
      u.tgt = null; // look again after every drop, so targeting orders are followed
      TD.sfx('bomb');
    });
  }

  function updTower(t, dt) {
    const s = t.stats;
    if (t.recoil > 0) t.recoil -= dt * 5;
    if (t.type === 'builder') return updBuilder(t, dt);
    if (t.type === 'shaker') return updShaker(t, dt);
    if (t.ships) return updSky(t, dt);
    if (t.type === 'smith') { if (t.frozenT > 0) t.frozenT -= dt; return; }
    if (t.def.econ || !s.dmg) return;
    if (t.frozenT > 0) { t.frozenT -= dt; return; }
    updBuffs(t);
    t.cd -= dt * tempo(t);
    if (t.cd > 0) return;
    const n = s.proj === 'arrow' || s.proj === 'shuriken' ? s.shots || 1 : 1;
    const targets = pickTargets(t, s, n);
    if (!targets.length) return;
    t.cd = s.rate; t.recoil = 1;
    const e0 = targets[0];
    t.angle = Math.atan2(e0.y - t.y, e0.x - t.x);
    const dmg = power(t, s.dmg, n);
    const oy = t.castle ? -40 : -18;
    if (s.proj === 'arrow' || s.proj === 'shuriken') {
      for (let i = 0; i < n; i++) {
        if (i >= targets.length && s.proj === 'arrow') break;
        const e = targets[i % targets.length];
        G.projs.push({ kind: s.proj, x: t.x + (i - (n - 1) / 2) * 5, y: t.y + oy, tgt: e, tx: e.x, ty: e.y, speed: s.proj === 'arrow' ? 640 : 560, src: t, dmg, s, left: s.pierce || 1, rot: 0 });
      }
      TD.sfx(s.proj);
    } else if (s.proj === 'bolt') {
      G.projs.push({ kind: 'bolt', x: t.x, y: t.y - 30, tgt: e0, tx: e0.x, ty: e0.y, speed: 430, src: t, dmg, s });
      TD.sfx(s.chain ? 'zap' : 'bolt');
    } else if (s.proj === 'shell') {
      G.projs.push({ kind: 'shell', x: t.x + Math.cos(t.angle) * 20, y: t.y - 14 + Math.sin(t.angle) * 20, tgt: e0, tx: e0.x, ty: e0.y, speed: 540, src: t, dmg, s });
      TD.sfx('shell');
    } else if (s.proj === 'rock') {
      const life = 0.95;
      const lead = e0.stunT > 0 ? 0 : e0.speed * (e0.slowT > 0 ? 1 - e0.slowF : 1) * life;
      const p = posAt(G.paths[e0.path], e0.d + lead);
      for (let i = 0; i < s.rocks; i++) {
        const a = Math.random() * 6.28, rr = i === 0 ? 0 : 25 + Math.random() * 40;
        G.projs.push({ kind: 'rock', x: t.x, y: t.y - 20, sx: t.x, sy: t.y - 20, tx: p.x + Math.cos(a) * rr, ty: p.y + Math.sin(a) * rr, t: 0, life: life + i * 0.07, src: t, dmg, s });
      }
      TD.sfx('rock');
    }
  }

  function applyStatus(e, s, src) {
    if (!e.alive) return;
    const boss = e.def.boss, steady = e.def.steady;
    if (s.slow && !steady && (e.slowT <= 0 || s.slow >= e.slowF)) { e.slowF = boss ? s.slow * 0.5 : s.slow; e.slowT = s.slowT; }
    if (s.burn && s.burnT !== 0) { e.burnDps = Math.max(e.burnT > 0 ? e.burnDps : 0, s.burn); e.burnT = s.burnT || 3; e.burnSrc = src; }
    if (s.poison) { e.poisonDps = Math.max(e.poisonT > 0 ? e.poisonDps : 0, s.poison); e.poisonT = s.poisonT || 4; e.poisonSrc = src; }
    if (s.stun && !steady) e.stunT = Math.max(e.stunT, boss ? s.stun * 0.25 : s.stun);
  }

  function splash(x, y, r, dmg, p) {
    const s = p.s;
    for (const e of G.enemies) {
      if (!e.alive || (e.flying && !s.air)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > r + e.r) continue;
      hurt(e, dmg * (1 - 0.35 * Math.min(1, d / r)), s.type, p.src, 1);
      applyStatus(e, s, p.src);
    }
  }

  function impact(p, e) {
    const s = p.s;
    if (p.kind === 'arrow') {
      hurt(e, p.dmg, s.type, p.src, s.ap);
      spark(e.x, e.y, '#fff', 50);
    } else if (p.kind === 'shuriken') {
      let dmg = p.dmg;
      if (e.def.boss && s.bossMul) dmg *= s.bossMul;
      if (Math.random() < s.crit) { dmg *= s.critMul; floater(e.x, e.y - e.r - 4, 'CRIT', '#ff5a7a', true); }
      hurt(e, dmg, s.type, p.src, s.ap);
      applyStatus(e, s, p.src);
      if (e.alive && s.execute && !e.def.boss && e.hp / e.maxHp < s.execute) {
        fx({ kind: 'slash', x: e.x, y: e.y, life: 0.25, a: Math.random() * 3 });
        hurt(e, e.hp, 'true', p.src);
      }
    } else if (p.kind === 'bolt') {
      const x = e ? e.x : p.tx, y = e ? e.y : p.ty;
      splash(x, y, s.splash, p.dmg, p);
      fx({ kind: 'boom', x, y, r: s.splash, life: 0.3, color: s.fire ? '#ff9a3c' : s.frost ? '#9ad8ff' : '#c58cff' });
      if (s.meteor) { G.shake = Math.max(G.shake, 0.15); TD.sfx('boom'); }
      if (s.chain && e) {
        const hit = [e]; let from = e;
        for (let i = 0; i < s.chain; i++) {
          let best = null, bd = 125;
          for (const o of G.enemies) {
            if (!o.alive || hit.includes(o) || (o.cloak && !o.revealed && !s.detect)) continue;
            const d = Math.hypot(o.x - from.x, o.y - from.y);
            if (d < bd) { bd = d; best = o; }
          }
          if (!best) break;
          fx({ kind: 'line', x: from.x, y: from.y, x2: best.x, y2: best.y, life: 0.18, color: '#bfe6ff' });
          hurt(best, p.dmg * 0.7, 'magic', p.src);
          applyStatus(best, s, p.src);
          if (s.push && !G.fury && best.alive && !best.def.boss && !best.def.steady) best.d = Math.max(0, best.d - s.push);
          hit.push(best); from = best;
        }
        if (s.push && !G.fury && e.alive && !e.def.boss && !e.def.steady) e.d = Math.max(0, e.d - s.push);
      }
    } else if (p.kind === 'shell' || p.kind === 'rock' || p.kind === 'bomb') {
      const x = e ? e.x : p.tx, y = e ? e.y : p.ty;
      splash(x, y, s.splash, p.dmg, p);
      fx({ kind: 'boom', x, y, r: s.splash, life: 0.35, color: p.kind === 'shell' ? '#7fe3e0' : s.fire ? '#ff9a3c' : p.kind === 'bomb' ? '#ffd08a' : '#e8d9b0' });
      for (let i = 0; i < 6; i++) spark(x, y, p.kind === 'shell' ? '#aef' : '#b89', 110);
      if (s.zone) G.zones.push({ x, y, r: s.splash * 0.75, t: s.zone, dps: s.burn, src: p.src });
      if (s.splash > 80) G.shake = Math.max(G.shake, 0.18);
      TD.sfx('boom');
    }
  }

  function updProj(p, dt) {
    if (p.kind === 'rock' || p.kind === 'bomb') {
      p.t += dt;
      const k = Math.min(1, p.t / p.life);
      p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k; p.h = p.kind === 'bomb' ? TD.SKY_ALT * (1 - k * k) : Math.sin(k * Math.PI) * 90;
      if (k >= 1) { impact(p, null); p.dead = true; }
      return;
    }
    if (p.free) { // piercing arrow flying straight on
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      for (const e of G.enemies) {
        if (p.left <= 0) break;
        if (!e.alive || p.hit.includes(e) || !visible(p.s, e)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + 7) { p.hit.push(e); p.left--; impact(p, e); }
      }
      if (p.life <= 0 || p.left <= 0) p.dead = true;
      return;
    }
    if (p.tgt && p.tgt.alive) { p.tx = p.tgt.x; p.ty = p.tgt.y - (p.tgt.flying ? 16 : 0); }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), mv = p.speed * dt;
    p.rot += dt * 20;
    if (d <= mv + (p.tgt ? p.tgt.r * 0.5 : 0)) {
      const alive = p.tgt && p.tgt.alive;
      if (alive || p.kind === 'bolt' || p.kind === 'shell') impact(p, alive ? p.tgt : null);
      if (p.kind === 'arrow' && p.left > 1 && d > 0.01) {
        p.free = true; p.left--; p.hit = [p.tgt]; p.life = 0.3;
        p.vx = (dx / d) * p.speed; p.vy = (dy / d) * p.speed;
      } else p.dead = true;
      return;
    }
    p.ang = Math.atan2(dy, dx);
    p.x += (dx / d) * mv; p.y += (dy / d) * mv;
  }

  // ------------------------------------------------------------- main step
  TD.step = function (dt) {
    if (G.phase !== 'day' && G.phase !== 'night') return;
    G.time += dt;
    G.dark += ((G.phase === 'night' ? 1 : 0) - G.dark) * Math.min(1, dt * 1.6);
    if (G.shake > 0) G.shake -= dt;
    if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
    updHero(dt);
    if (G.phase === 'night') {
      G.nightT += dt;
      // Endless realms and bonus play: after FURY_AT seconds the horde stops being slowed, stunned or knocked back and speeds up, so no night lasts forever.
      if ((G.map.endless || G.bonus) && G.nightT > TD.ENDLESS.furyAt) { if (!G.fury) { setBanner('The horde is enraged', 'They shrug off slows and knock-back, and move faster', true); TD.sfx('boss'); } G.fury = 1 + (G.nightT - TD.ENDLESS.furyAt) / 45; } else G.fury = 0;
      while (G.queue.length && G.queue[0].t <= G.nightT) { const q = G.queue.shift(); spawn(q.type, q.path, 0, null, q.hpMul); }
    }
    for (let i = 0; i < G.enemies.length; i++) { const e = G.enemies[i]; if (e.alive) updEnemy(e, dt); if (G.phase === 'lost') return; }
    for (const t of G.towers) updTower(t, dt);
    updTower(G.castle, dt);
    for (const p of G.projs) updProj(p, dt);
    for (const z of G.zones) {
      z.t -= dt;
      if (z.t <= 0) continue;
      for (const e of G.enemies) if (e.alive && !e.flying && Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) hurt(e, z.dps * dt, 'true', z.src);
    }
    for (const f of G.fx) {
      f.t += dt;
      if (f.kind === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 260 * dt; }
    }
    for (const f of G.floaters) { f.t += dt; f.y -= 28 * dt; }
    if (G.enemies.some(e => !e.alive)) G.enemies = G.enemies.filter(e => e.alive);
    if (G.projs.some(p => p.dead)) G.projs = G.projs.filter(p => !p.dead);
    if (G.zones.some(z => z.t <= 0)) G.zones = G.zones.filter(z => z.t > 0);
    if (G.fx.length > 0 && G.fx.some(f => f.t >= f.life)) G.fx = G.fx.filter(f => f.t < f.life);
    if (G.floaters.length && G.floaters[0].t >= G.floaters[0].life) G.floaters = G.floaters.filter(f => f.t < f.life);
    if (G.fx.length > 500) G.fx.splice(0, G.fx.length - 500);
    if (G.phase === 'night' && !G.queue.length && !G.enemies.length) endNight();
    else if (G.phase === 'day' && G.auto && !G.holdAuto) { G.autoT -= dt; if (G.autoT <= 0) TD.startNight(); }
  };
})();
