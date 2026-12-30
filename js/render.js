// Nightwatch — canvas rendering. Everything is drawn with flat vector shapes.
(function () {
  const TD = window.TD, W = TD.W, H = TD.H, G = TD.G;
  const TAU = Math.PI * 2;
  let canvas, ctx, bg = null, bgKey = '', light, lctx;

  const THEMES = {
    meadow: { ground: '#8cc06a', blot: ['#7fb65f', '#9aca76', '#84ba63'], road: '#e9d9a6', edge: '#c9b47c', tree: ['#3f8f52', '#57a663'], trunk: '#6b4a2e', rock: '#b8b8a8', night: '14,22,58' },
    mountain: { ground: '#b7b0a0', blot: ['#aaa392', '#c4beb0', '#e9ecef'], road: '#8f8676', edge: '#6f6759', tree: ['#3c6b58', '#4f8068'], trunk: '#5a4632', rock: '#8a8478', night: '16,20,50' },
    dungeon: { ground: '#3d3c50', blot: ['#363547', '#45445a', '#333244'], road: '#6a6882', edge: '#2a2938', tree: ['#5a4a7a', '#6c5a90'], trunk: '#2a2938', rock: '#55546a', night: '6,6,22' },
    xmas: { ground: '#e6f0f7', blot: ['#d6e6f2', '#f4f9fc', '#dcebf5'], road: '#b9d3e6', edge: '#8fb0c9', tree: ['#2f7d4f', '#3f9460'], trunk: '#5c3d24', rock: '#c93a3a', night: '12,24,70' },
    newyear: { ground: '#3f4a78', blot: ['#46528a', '#39436e', '#4a5790'], road: '#dcc98c', edge: '#a38c4c', tree: ['#3f6f8f', '#5a8fb0'], trunk: '#2a2f4a', rock: '#ffd95a', night: '8,8,40', roof: '#c9a02e' },
    easter: { ground: '#a5d98a', blot: ['#98cf7c', '#b6e39c', '#cdeeb0'], road: '#fbe6ee', edge: '#dea6c2', tree: ['#ee93bb', '#ffc4dc'], trunk: '#7a5138', rock: '#b8b8a8', night: '40,24,70', roof: '#b77fd6' },
    halloween: { ground: '#5a5470', blot: ['#524c67', '#645d7c', '#4d5a55'], road: '#c58d55', edge: '#7d5432', tree: ['#2e2638', '#3b3148'], trunk: '#2e2638', rock: '#9a9dab', night: '16,6,34', roof: '#e07a24' },
    siege: { ground: '#cfa869', blot: ['#c49c5c', '#d8b478', '#b98f52'], road: '#f1e4c2', edge: '#a8854c', tree: ['#c0562f', '#dd8a2e'], trunk: '#5c3d24', rock: '#a59a88', night: '30,14,40' },
  };
  TD.THEMES = THEMES;

  const ECOL = { goblin: '#6fae3a', scout: '#e2a43f', orc: '#4b7a48', wyvern: '#8a63c9', shaman: '#3fa7b5', wraith: '#cfd8ee', ogre: '#a9743f', demon: '#c93a3a', king: '#5f9a34', golem: '#8b8f98', griffin: '#d9a441', phantom: '#5d4a9c', troll: '#4f8f88', spiderling: '#33303a', robot: '#8d99a6', dragon: '#d2552f', lich: '#7b4fc4', queen: '#2b2630', krampus: '#5a3b2e', fathertime: '#4a5aa8', bunny: '#f3e6ec', pumpkin: '#e8842a' };
  TD.enemyColor = t => ECOL[t] || '#fff';

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
    return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
  }
  function circle(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }
  function ell(c, x, y, rx, ry, fill) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = fill; c.fill(); }
  function poly(c, pts, fill) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); }
  function rr(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }
  function shadow(c, x, y, rx, ry) { ell(c, x, y, rx, ry || rx * 0.45, 'rgba(0,0,0,0.22)'); }

  // ------------------------------------------------------------ background
  function buildBg() {
    const map = G.map, th = THEMES[map.theme], rnd = TD.rng(map.id * 31337);
    bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    const c = bg.getContext('2d');
    c.fillStyle = th.ground; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      c.globalAlpha = 0.5;
      ell(c, rnd() * W, rnd() * H, 40 + rnd() * 110, 25 + rnd() * 60, th.blot[i % 3]);
    }
    c.globalAlpha = 1;
    if (map.theme === 'dungeon') { // flagstones
      c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 2;
      for (let y = 0; y < H; y += 48) for (let x = (y / 48) % 2 ? -32 : 0; x < W; x += 64) c.strokeRect(x, y, 64, 48);
    }
    const stroke = (w, col) => {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col;
      G.roads.forEach(p => { c.beginPath(); p.pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); });
    };
    stroke(64, 'rgba(0,0,0,0.10)'); stroke(56, th.edge); stroke(46, th.road);
    // road texture: pebbles
    G.roads.forEach(p => {
      for (let i = 6; i < p.pts.length; i += 7) {
        const q = p.pts[i];
        ell(c, q.x + (rnd() - 0.5) * 30, q.y + (rnd() - 0.5) * 30, 2 + rnd() * 3, 1.5 + rnd() * 2, 'rgba(0,0,0,0.08)');
      }
    });
    // decorations away from roads and the keep
    const free = (x, y, m) => {
      if (Math.hypot(x - map.castle.x, y - map.castle.y) < 110) return false;
      for (const p of G.roads) for (let i = 0; i < p.pts.length; i += 3) if (Math.hypot(p.pts[i].x - x, p.pts[i].y - y) < m) return false;
      return true;
    };
    const decor = [];
    for (let i = 0; i < 260 && decor.length < 46; i++) {
      const x = rnd() * W, y = 30 + rnd() * (H - 60), k = rnd();
      if (!free(x, y, 62)) continue;
      decor.push({ x, y, k, s: 0.8 + rnd() * 0.6 });
    }
    decor.sort((a, b) => a.y - b.y);
    G.decor = decor;
    G.decor.forEach(d => { if (d.k < 0.55) drawFlat(c, d, th, map.theme); });
  }

  // small ground details baked into the background (grass tufts, flowers, cracks)
  function drawFlat(c, d, th, theme) {
    if (theme === 'newyear') { const cols = ['#ffd95a', '#ff7a9c', '#7fd4ff', '#b6f27a']; for (let i = 0; i < 9; i++) { c.save(); c.translate(d.x + Math.cos(i * 2.4) * (6 + i * 2.6), d.y + Math.sin(i * 2.4) * (4 + i * 1.6)); c.rotate(i * 1.3); rr(c, -3, -1.3, 6, 2.6, 0.5, cols[i % 4]); c.restore(); } return; }
    if (theme === 'easter') { for (let i = 0; i < 5; i++) { const x = d.x + Math.cos(i * 2.4) * 13 * d.s, y = d.y + Math.sin(i * 2.4) * 8 * d.s; for (let j = 0; j < 5; j++) circle(c, x + Math.cos(j * 1.257) * 2.6, y + Math.sin(j * 1.257) * 2.6, 1.8, ['#fff', '#ffd1e3', '#fff1a8'][i % 3]); circle(c, x, y, 1.5, '#f2b632'); } return; }
    if (theme === 'halloween') { for (let i = 0; i < 6; i++) ell(c, d.x + Math.cos(i * 1.7) * 14, d.y + Math.sin(i * 1.7) * 8, 4.5, 2.5, ['#b5562f', '#dd8a2e', '#7d4a7a'][i % 3]); return; }
    if (theme === 'meadow') { for (let i = 0; i < 5; i++) circle(c, d.x + Math.cos(i * 2.4) * 12 * d.s, d.y + Math.sin(i * 2.4) * 8 * d.s, 2.6, i % 2 ? '#fff6c4' : '#ffb7c8'); }
    else if (theme === 'mountain' || theme === 'xmas') { ell(c, d.x, d.y, 26 * d.s, 12 * d.s, theme === 'xmas' ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.55)'); }
    else if (theme === 'dungeon') { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(d.x - 14, d.y); c.lineTo(d.x, d.y + 6); c.lineTo(d.x + 6, d.y - 8); c.lineTo(d.x + 18, d.y - 2); c.stroke(); }
    else { for (let i = 0; i < 4; i++) ell(c, d.x + Math.cos(i * 1.7) * 12, d.y + Math.sin(i * 1.7) * 7, 5, 3, i % 2 ? '#c0562f' : '#dd8a2e'); }
  }

  // Standing decorations of the holiday realms. k (0.55 to 1) picks which one stands here.
  const HOLIDAY_DECOR = {
    newyear(c, x, y, s, k) {
      if (k > 0.82) { // balloons
        const cols = ['#ff7a9c', '#ffd95a', '#7fd4ff'], sway = Math.sin(G.time * 1.3 + x) * 3;
        shadow(c, x, y + 2, 9);
        for (let i = 0; i < 3; i++) {
          const bx = x + (i - 1) * 12 * s + sway, by = y - (40 + (i % 2) * 11) * s;
          c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(bx, by + 9 * s); c.stroke();
          ell(c, bx, by, 8 * s, 10 * s, cols[(i + Math.floor(k * 100)) % 3]); ell(c, bx - 2.5 * s, by - 3.5 * s, 2 * s, 3 * s, 'rgba(255,255,255,0.6)');
        }
      } else if (k > 0.68) { // street lamp
        shadow(c, x, y + 3, 9);
        rr(c, x - 2, y - 44 * s, 4, 46 * s, 1, '#1f2440'); rr(c, x - 7, y - 1, 14, 5, 2, '#1f2440');
        c.globalAlpha = 0.25; circle(c, x, y - 50 * s, 15 * s, '#ffe9a8'); c.globalAlpha = 1;
        circle(c, x, y - 50 * s, 6.5 * s, '#ffe9a8'); rr(c, x - 6 * s, y - 59 * s, 12 * s, 3, 1, '#1f2440');
      } else { // town house with lit windows
        const w = 17 * s, h = (34 + (k * 1000) % 18) * s, col = ['#6a5a8f', '#4f6f9d', '#8a5a6e'][Math.floor(k * 100) % 3];
        shadow(c, x + 3, y + 3, w * 1.4);
        rr(c, x - w, y - h, w * 2, h + 3, 2, col); rr(c, x - w, y - h, w * 0.6, h + 3, 2, shade(col, -0.06));
        poly(c, [x - w - 3, y - h, x, y - h - 17 * s, x + w + 3, y - h], '#2a2f4a');
        for (let i = 0; i < 4; i++) rr(c, x - 9 * s + (i % 2) * 11 * s, y - h + (6 + (i >> 1) * 13) * s, 7 * s, 8 * s, 1, Math.sin(x * 3 + i * 5 + Math.floor(G.time / 4)) > -0.4 ? '#ffe28a' : '#39436e');
      }
    },
    easter(c, x, y, s, k) {
      if (k > 0.76) { // painted egg
        const col = ['#7fc4ef', '#ff9dbb', '#ffd968', '#b99aec'][Math.floor(k * 100) % 4], w = 11 * s, h = 15 * s;
        shadow(c, x + 1, y + 3, w * 1.1);
        c.save(); c.beginPath(); c.moveTo(x, y - h * 2); c.bezierCurveTo(x + w * 0.9, y - h * 2, x + w * 1.35, y + 3, x, y + 3); c.bezierCurveTo(x - w * 1.35, y + 3, x - w * 0.9, y - h * 2, x, y - h * 2); c.closePath();
        c.fillStyle = col; c.fill(); c.clip();
        c.strokeStyle = '#fff'; c.lineWidth = 3 * s; c.beginPath(); for (let i = -3; i <= 3; i++) c.lineTo(x + i * w * 0.4, y - h * 0.85 + (i % 2 ? -3 : 3) * s); c.stroke();
        for (let i = -1; i <= 1; i++) { circle(c, x + i * 7 * s, y - h * 1.4, 1.8 * s, '#fff'); circle(c, x + i * 7 * s, y - h * 0.3, 1.8 * s, '#fff'); }
        c.restore();
      } else { // cherry tree in blossom
        const th = THEMES.easter;
        shadow(c, x, y + 3, 18 * s); rr(c, x - 3 * s, y - 16 * s, 6 * s, 18 * s, 2, th.trunk);
        circle(c, x - 9 * s, y - 24 * s, 12 * s, th.tree[0]); circle(c, x + 9 * s, y - 25 * s, 12 * s, th.tree[0]); circle(c, x, y - 34 * s, 14 * s, th.tree[0]);
        circle(c, x - 5 * s, y - 36 * s, 8 * s, th.tree[1]); circle(c, x + 8 * s, y - 28 * s, 6 * s, th.tree[1]);
        for (let i = 0; i < 5; i++) circle(c, x + Math.cos(i * 2.4) * 13 * s, y - 28 * s + Math.sin(i * 2.4) * 10 * s, 1.7, '#fff');
      }
    },
    halloween(c, x, y, s, k) {
      if (k > 0.84) { // gravestone
        shadow(c, x, y + 3, 14 * s);
        c.beginPath(); c.moveTo(x - 10 * s, y + 3); c.lineTo(x - 10 * s, y - 16 * s); c.arc(x, y - 16 * s, 10 * s, Math.PI, 0); c.lineTo(x + 10 * s, y + 3); c.closePath(); c.fillStyle = '#9a9dab'; c.fill();
        rr(c, x - 1.5, y - 20 * s, 3, 13 * s, 1, '#696c7c'); rr(c, x - 5 * s, y - 16 * s, 10 * s, 3, 1, '#696c7c');
        ell(c, x, y + 4, 13 * s, 3, '#4d5a45');
      } else if (k > 0.68) { // jack-o'-lantern
        shadow(c, x + 1, y + 4, 15 * s);
        const g = 0.75 + Math.sin(G.time * 8 + x) * 0.2;
        c.globalAlpha = 0.22 * g; circle(c, x, y - 8 * s, 25 * s, '#ffb347'); c.globalAlpha = 1;
        drawPumpkin(c, x, y - 7 * s, 13 * s, g);
      } else { // bare tree
        shadow(c, x, y + 3, 14 * s); c.strokeStyle = THEMES.halloween.trunk; c.lineCap = 'round';
        const b = (w, ...p) => { c.lineWidth = w * s; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(x + p[i] * s, y + p[i + 1] * s); c.stroke(); };
        b(7, 0, 0, -1, -16, 2, -28); b(4, 0, -18, -11, -29, -13, -41); b(4, 2, -26, 11, -36, 11, -47); b(3, 2, -28, -2, -40, 1, -50); b(2.5, -11, -29, -20, -32); b(2.5, 11, -36, 20, -39);
      }
    },
  };
  // A carved pumpkin seen from the front.
  function drawPumpkin(c, x, y, r, glow) {
    const lit = 'rgba(255,226,110,' + glow + ')';
    ell(c, x - r * 0.5, y, r * 0.6, r * 0.8, '#cf6d1d'); ell(c, x + r * 0.5, y, r * 0.6, r * 0.8, '#cf6d1d'); ell(c, x, y, r * 0.55, r * 0.85, '#ee8f35');
    rr(c, x - r * 0.12, y - r * 1.15, r * 0.24, r * 0.4, 1, '#5d7a3a');
    poly(c, [x - r * 0.55, y - r * 0.1, x - r * 0.35, y - r * 0.42, x - r * 0.12, y - r * 0.1], lit); poly(c, [x + r * 0.55, y - r * 0.1, x + r * 0.35, y - r * 0.42, x + r * 0.12, y - r * 0.1], lit);
    poly(c, [x - r * 0.65, y + r * 0.12, x - r * 0.3, y + r * 0.24, x - r * 0.15, y + r * 0.14, x, y + r * 0.26, x + r * 0.15, y + r * 0.14, x + r * 0.3, y + r * 0.24, x + r * 0.65, y + r * 0.12, x + r * 0.35, y + r * 0.52, x, y + r * 0.42, x - r * 0.35, y + r * 0.52], lit);
  }

  // Party wear. (0, 0) is the crown of the head and k is the size: 1 fits a goblin.
  function holidayHat(c, theme, k) {
    c.save(); c.scale(k, k);
    if (theme === 'newyear') { poly(c, [-5.5, 1, 0, -14, 5.5, 1], '#ff5f8a'); poly(c, [-3.8, -4, -2.4, -7.8, 3.4, -5, 4.5, -1.6], '#ffd95a'); circle(c, 0, -14, 2.4, '#7fd4ff'); }
    else if (theme === 'easter') { [-1, 1].forEach(s => { c.save(); c.translate(s * 3.4, 0); c.rotate(s * 0.22); ell(c, 0, -7, 2.7, 8, '#fff'); ell(c, 0, -6.5, 1.3, 5.6, '#ff9dbb'); c.restore(); }); }
    else if (theme === 'halloween') { ell(c, 0, 0, 10, 2.8, '#241b30'); poly(c, [-5.5, 0, -1, -10, 5, -15, 3.5, -8, 5.5, 0], '#241b30'); poly(c, [-5.3, -0.5, -4.4, -3, 4.8, -3, 5.4, -0.5], '#e8842a'); }
    c.restore();
  }

  // Moving scenery over a holiday realm: fireworks, petals or bats.
  function drawFestivity(c, theme) {
    const T = G.time;
    if (theme === 'newyear') {
      const cols = ['#ffd95a', '#ff7a9c', '#7fd4ff', '#b6f27a', '#d9a3ff'];
      for (let i = 0; i < 4; i++) {
        const t = T / 3.4 + i * 0.27, n = Math.floor(t), k = t - n, h = v => { const q = Math.sin((n * 7 + i) * 12.9898 + v * 78.233) * 43758.5453; return q - Math.floor(q); };
        const x = 90 + h(1) * (W - 180), y = 80 + h(2) * 170, col = cols[Math.floor(h(3) * 5)];
        if (k < 0.3) { c.globalAlpha = 0.6; rr(c, x - 1.5, y + (1 - k / 0.3) * 160, 3, 14, 1, '#ffe9a8'); }
        else {
          const b = (k - 0.3) / 0.7, R = 74 * (1 - Math.pow(1 - b, 3));
          c.globalAlpha = 0.8 * (1 - b);
          for (let j = 0; j < 22; j++) { const a = j * 0.2856, q = j % 2 ? R : R * 0.6; circle(c, x + Math.cos(a) * q, y + Math.sin(a) * q + b * b * 24, 2.6 * (1 - b * 0.5), j % 2 ? col : '#fff'); }
        }
      }
      c.globalAlpha = 1;
    } else if (theme === 'easter') {
      for (let i = 0; i < 36; i++) {
        const x = (i * 97.3 + T * (16 + (i % 4) * 7) + Math.sin(T * 0.9 + i) * 22) % W, y = (i * 53.7 + T * (22 + (i % 5) * 7)) % H;
        c.save(); c.translate(x, y); c.rotate(T * 0.8 + i); ell(c, 0, 0, 4, 2.2, i % 3 ? 'rgba(255,190,215,0.85)' : 'rgba(255,255,255,0.85)'); c.restore();
      }
    } else if (theme === 'halloween') {
      for (let i = 0; i < 7; i++) {
        const dir = i % 2 ? 1 : -1, run = (i * 211 + T * (46 + i * 9)) % (W + 120) - 60, x = dir > 0 ? run : W - run, y = 95 + ((i * 83) % 420) + Math.sin(T * 1.6 + i * 2) * 26, f = Math.sin(T * 13 + i) * 5;
        c.globalAlpha = 0.75; poly(c, [x, y + 3, x - 6, y - 1, x - 15, y - 3 - f, x - 11, y + 4 - f * 0.4, x - 5, y + 5, x, y + 7, x + 5, y + 5, x + 11, y + 4 - f * 0.4, x + 15, y - 3 - f, x + 6, y - 1], '#1a1326'); circle(c, x, y + 1, 3.2, '#1a1326');
      }
      c.globalAlpha = 1;
    }
  }

  // standing decorations (trees, rocks, torches) drawn in the y-sorted pass
  function drawDecor(c, d) {
    const th = THEMES[G.map.theme], s = d.s;
    if (d.k < 0.55) return;
    for (const t of G.towers) if (Math.hypot(t.x - d.x, t.y - d.y) < 44) return;
    if (HOLIDAY_DECOR[G.map.theme]) { HOLIDAY_DECOR[G.map.theme](c, d.x, d.y, s, d.k); return; }
    if (d.k > 0.8 && G.map.theme === 'xmas') { // present
      const col = ['#c93a3a', '#3f9460', '#3b5fa8'][Math.floor(d.k * 100) % 3], w = 13 * s;
      shadow(c, d.x + 2, d.y + 3, w * 1.2);
      rr(c, d.x - w, d.y - w * 1.3, w * 2, w * 1.5, 2, col); rr(c, d.x - w - 1.5, d.y - w * 1.6, w * 2 + 3, w * 0.5, 2, shade(col, 0.1));
      rr(c, d.x - 2.5, d.y - w * 1.6, 5, w * 1.8, 0, '#f2c14e');
      circle(c, d.x - 4, d.y - w * 1.75, 4, '#f2c14e'); circle(c, d.x + 4, d.y - w * 1.75, 4, '#f2c14e');
      return;
    }
    if (d.k > 0.86) { // rock
      shadow(c, d.x, d.y + 4, 16 * s);
      poly(c, [d.x - 15 * s, d.y + 4, d.x - 9 * s, d.y - 10 * s, d.x + 4 * s, d.y - 14 * s, d.x + 15 * s, d.y - 3 * s, d.x + 12 * s, d.y + 5], th.rock);
      poly(c, [d.x - 9 * s, d.y - 10 * s, d.x + 4 * s, d.y - 14 * s, d.x + 2 * s, d.y - 3 * s, d.x - 6 * s, d.y - 2 * s], shade(th.rock, 0.1));
    } else if (G.map.theme === 'dungeon') { // torch
      rr(c, d.x - 3, d.y - 22, 6, 24, 2, '#2a2938');
      const fl = 1 + Math.sin(G.time * 9 + d.x) * 0.15;
      ell(c, d.x, d.y - 27, 6 * fl, 9 * fl, '#ff9a3c'); ell(c, d.x, d.y - 25, 3, 5, '#ffe28a');
    } else { // tree
      shadow(c, d.x, d.y + 3, 17 * s);
      rr(c, d.x - 3 * s, d.y - 14 * s, 6 * s, 16 * s, 2, th.trunk);
      const xmas = G.map.theme === 'xmas', pine = G.map.theme === 'mountain' || xmas;
      if (pine) {
        for (let i = 0; i < 3; i++) poly(c, [d.x - (17 - i * 4) * s, d.y - (10 + i * 11) * s, d.x, d.y - (32 + i * 11) * s, d.x + (17 - i * 4) * s, d.y - (10 + i * 11) * s], th.tree[i % 2]);
        if (xmas) {
          for (let i = 0; i < 3; i++) poly(c, [d.x - (7 - i * 2) * s, d.y - (24 + i * 11) * s, d.x, d.y - (32 + i * 11) * s, d.x + (7 - i * 2) * s, d.y - (24 + i * 11) * s], '#fff');
          const cols = ['#ff5a5a', '#ffd95a', '#59c2ff', '#ff9a3c'];
          for (let i = 0; i < 6; i++) { const on = Math.sin(G.time * 3 + i * 1.7 + d.x) > -0.3; c.globalAlpha = on ? 1 : 0.35; circle(c, d.x + (((i * 37) % 22) - 11) * s * (1 - i * 0.1), d.y - (12 + i * 5.5) * s, 2.4, cols[i % 4]); }
          c.globalAlpha = 1;
          poly(c, [d.x, d.y - 60 * s, d.x + 3, d.y - 54 * s, d.x - 4, d.y - 57 * s, d.x + 4, d.y - 57 * s, d.x - 3, d.y - 54 * s], '#ffd95a');
        }
      }
      else { circle(c, d.x, d.y - 28 * s, 17 * s, th.tree[0]); circle(c, d.x - 5 * s, d.y - 33 * s, 10 * s, th.tree[1]); }
    }
  }

  // ---------------------------------------------------------------- towers
  // Draws a tower centred on its footprint (x, y). Used on the map and for UI icons.
  // Support turrets and the building site of a Builder.
  function drawTurrets(c, t) {
    const siege = t.stats.tSplash > 0, fast = t.tiers[1] >= 2;
    for (const u of t.turrets) {
      if (u.kick > 0) u.kick -= 0.12;
      const pop = Math.min(1, (G.time - u.born) * 6);
      c.save(); c.translate(u.x, u.y); c.scale(pop * 1.25, pop * 1.25);
      shadow(c, 1, 4, 11, 5);
      poly(c, [-9, 4, 0, -8, 9, 4, 6, 4, 0, -4, -6, 4], '#5c3d24'); rr(c, -2, -10, 4, 12, 1, '#7a5330');
      c.translate(0, -11); c.rotate(u.angle);
      rr(c, -7 - Math.max(0, u.kick || 0) * 3, -3, 16, 6, 2, siege ? '#4c8f96' : fast ? '#6d7380' : '#8a6038');
      rr(c, 7 - Math.max(0, u.kick || 0) * 3, -1.5, 6, 3, 1, siege ? '#8fe3ea' : '#d7dbe2');
      if (!siege) { c.strokeStyle = '#3b2a18'; c.lineWidth = 1.5; c.beginPath(); c.arc(2, 0, 7, -1.1, 1.1); c.stroke(); }
      c.restore();
      if (t.frozenT > 0) { c.globalAlpha = 0.6; rr(c, u.x - 10, u.y - 22, 20, 28, 5, '#bfe6ff'); c.globalAlpha = 1; }
    }
    if (t.site) {
      const f = Math.min(1, t.site.t / t.stats.buildT), x = t.site.x, y = t.site.y;
      c.strokeStyle = 'rgba(92,61,36,0.9)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 9, y + 4); c.lineTo(x - 9, y - 14); c.lineTo(x + 9, y - 14); c.lineTo(x + 9, y + 4); c.moveTo(x - 9, y - 5); c.lineTo(x + 9, y - 5); c.stroke();
      rr(c, x - 12, y + 7, 24, 4, 2, 'rgba(0,0,0,0.45)'); rr(c, x - 12, y + 7, 24 * f, 4, 2, '#ffd95a');
    }
  }

  // The Earth Shaker, facing +x. wind 0..1 raises his fist; slam 0..1 has it planted in the ground.
  function drawShaker(c, A, B, time, wind, slam) {
    const skin = '#c98a5a', dark = '#a86d42', big = 1 + (A + B) * 0.03;
    const fist = A >= 3 ? '#ff9a3c' : A >= 1 ? '#8d8a84' : skin, fr = 6.5 + A * 0.9;
    ell(c, 0, 5, 23, 10, '#7d7466'); ell(c, 0, 3, 20, 8, '#978d7c');
    if (B >= 2) { c.strokeStyle = B >= 3 ? '#59c2ff' : '#4c443a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-17, 4); c.lineTo(-9, 2); c.lineTo(-5, 7); c.moveTo(6, 8); c.lineTo(10, 3); c.lineTo(18, 4); c.stroke(); }
    c.save(); c.scale(big, big);
    const breathe = Math.sin(time * 2.5) * 0.7 * (1 - slam), dy = slam * 11 - wind * 3 + breathe, lean = slam * 7 - wind * 3;
    const limb = (x1, y1, x2, y2, x3, y3, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.stroke(); };
    const sx = lean, sy = -30 + dy; // chest centre
    // back arm
    limb(sx - 11, sy - 3, sx - 18, sy + 6, sx - 16 - slam * 3, sy + 14 - slam * 6, 7, dark); circle(c, sx - 16 - slam * 3, sy + 15 - slam * 6, fr - 1, A ? shade(fist, -0.08) : dark);
    // legs and torn trousers
    limb(-4, -15 + dy, -10 - slam * 2, -8 + dy * 0.5, -9 - slam * 3, 2, 8, '#4a4f78'); limb(4, -15 + dy, 10 + slam * 2, -8 + dy * 0.5, 8, 3, 8, '#565c8a');
    // torso: huge shoulders, narrow waist
    poly(c, [sx - 15, sy - 8, sx + 15, sy - 8, sx + 13, sy + 3, 7, -13 + dy, -7, -13 + dy, sx - 13, sy + 3], skin);
    circle(c, sx - 12, sy - 4, 6.5, dark); circle(c, sx + 12, sy - 4, 6.5, skin);
    ell(c, sx - 4, sy - 1, 6, 4.5, shade(skin, 0.06)); ell(c, sx + 6, sy - 1, 6, 4.5, shade(skin, 0.06));
    rr(c, -8, -16 + dy, 16, 4, 2, B >= 1 ? '#3b8fc4' : '#6b4a2e'); circle(c, 1, -14 + dy, 2.6, '#f2c14e');
    // head: beard, brow, headband
    const hx = sx + 3, hy = sy - 14 + slam * 3;
    circle(c, hx, hy, 6.5, skin); ell(c, hx + 1.5, hy + 4, 5.5, 4, '#5c2f1a'); rr(c, hx - 6.5, hy - 5, 13, 3.5, 1.5, '#c93a3a');
    poly(c, [hx - 6, hy - 4, hx - 13, hy - 1 + Math.sin(time * 5) * 1.5, hx - 6, hy - 1], '#c93a3a');
    circle(c, hx + 3.5, hy, 1.1, '#1d2233');
    // smashing arm: hangs by his side, lifts overhead, then drives into the ground
    const mix = (rest, up, down) => rest + (up - rest) * wind + (down - rest) * slam;
    const ex = mix(sx + 19, sx + 17, sx + 17), ey = mix(sy + 6, sy - 15, sy + 6), fx = mix(sx + 17, sx + 9, 17), fy = mix(sy + 15, sy - 30, 3);
    limb(sx + 12, sy - 4, ex, ey, fx, fy, 8, skin);
    if (A >= 3) { c.globalAlpha = 0.35; circle(c, fx, fy, fr + 5, '#ff9a3c'); c.globalAlpha = 1; }
    circle(c, fx, fy, fr, fist); circle(c, fx - 1.5, fy - 1.5, fr * 0.45, shade(fist === skin ? skin : fist, 0.1));
    c.restore();
  }

  // The Blacksmith at his forge: a stone furnace behind, an anvil in front, and a hammer that keeps falling.
  function drawSmith(c, A, B, time) {
    const beat = (time * 1.1) % 1, lift = beat < 0.7 ? Math.sin((beat / 0.7) * Math.PI / 2) : 1 - (beat - 0.7) / 0.12, up = Math.max(0, lift);
    const glow = 0.75 + Math.sin(time * 7) * 0.15, hot = A >= 3 ? '#8fe3ff' : '#ff9a3c';
    // furnace and chimney
    ell(c, 0, 6, 25, 10, '#6d675f');
    rr(c, -21, -42 - A * 2, 10, 24 + A * 2, 2, '#6a6e78'); rr(c, -23, -45 - A * 2, 14, 5, 2, '#8b8f96');
    for (let i = 0; i < 3; i++) { const k = (time * 0.4 + i / 3) % 1; c.globalAlpha = 0.35 * (1 - k); circle(c, -16 + Math.sin(k * 5 + i) * 4, -48 - A * 2 - k * 22, 3 + k * 5, '#cfcfcf'); } c.globalAlpha = 1;
    rr(c, -24, -26, 26, 32, 5, '#7d828c'); rr(c, -24, -26, 26, 6, 3, '#9a9fa8');
    c.beginPath(); c.arc(-11, -8, 8, Math.PI, 0); c.lineTo(-3, 3); c.lineTo(-19, 3); c.closePath(); c.fillStyle = '#2b1a14'; c.fill();
    c.globalAlpha = glow; poly(c, [-18, 3, -16, -7, -12, -2, -10, -12, -7, -3, -5, -7, -4, 3], hot); c.globalAlpha = 1; poly(c, [-14, 3, -11, -5, -8, 3], '#ffe9a8');
    // the smith: bald, bearded, leather apron
    const skin = '#d19a6b';
    rr(c, 1, -6, 5, 10, 2, '#3f4358'); rr(c, 8, -6, 5, 10, 2, '#3f4358');
    rr(c, -1, -25, 16, 21, 5, B >= 1 ? '#9aa3b2' : '#b5493a'); rr(c, 2, -20, 11, 19, 3, B >= 3 ? '#c9a24a' : '#6b4325');
    circle(c, 7, -31, 6.5, skin); ell(c, 8, -27, 5.5, 4.5, '#8a3d1c'); circle(c, 10, -32, 1.1, '#1d2233');
    if (B >= 2) { c.beginPath(); c.arc(7, -32, 7, Math.PI, 0); c.fillStyle = B >= 3 ? '#f2c14e' : '#c3cad6'; c.fill(); }
    // anvil with glowing metal
    rr(c, 15, 1, 9, 6, 1, '#5c3d24'); poly(c, [11, -6, 28, -6, 24, -1, 22, 2, 17, 2, 15, -1], '#3d424d'); rr(c, 14, -8, 11, 2.5, 1, hot);
    // hammer arm
    c.save(); c.translate(12, -21); c.rotate(0.75 - up * 1.7);
    c.strokeStyle = skin; c.lineWidth = 4.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(9, 0); c.stroke();
    rr(c, 8, -1.2, 9, 2.6, 1, '#7a5330'); rr(c, 14, -4.5, 6, 9, 1.5, A >= 1 ? '#d7dbe2' : '#8b8f96'); c.restore();
    if (beat > 0.8 && beat < 0.95) for (let i = 0; i < 5; i++) { const a = -0.4 - i * 0.55, d = (beat - 0.8) * 90; circle(c, 19 + Math.cos(a) * d, -9 + Math.sin(a) * d, 1.3, '#ffe28a'); }
  }

  // A small hammer over anyone a blacksmith is helping.
  function forgeMark(c, x, y) {
    c.save(); c.translate(x, y); c.rotate(0.5);
    rr(c, -2.2, -4, 4.4, 14, 1.5, '#161a28'); rr(c, -7, -7, 14, 8, 2.5, '#161a28');
    rr(c, -1.2, -3, 2.4, 12, 1, '#c98f4e'); rr(c, -6, -6, 12, 6, 2, '#ffb066'); c.restore();
  }
  // Each blacksmith's circle is always visible, so you can see where his help ends.
  function drawForges(c) {
    for (const t of G.towers) if (t.type === 'smith') {
      const off = t.frozenT > 0;
      c.save(); c.beginPath(); c.arc(t.x, t.y, t.stats.range, 0, TAU);
      c.fillStyle = off ? 'rgba(191,230,255,0.05)' : 'rgba(255,150,60,0.08)'; c.fill();
      c.setLineDash([4, 8]); c.lineDashOffset = -G.time * 8; c.lineWidth = 2; c.strokeStyle = off ? 'rgba(191,230,255,0.5)' : 'rgba(255,176,102,0.65)'; c.stroke(); c.restore();
    }
  }

  // A Sky Ship with its keel at the origin, facing +x: striped balloon, wooden hull, spinning propeller.
  function drawSky(c, A, B, time) {
    const cloth = A >= 3 ? '#c93a3a' : B >= 3 ? '#3b5fa8' : '#e08a3c', light = '#f6e7c4';
    c.strokeStyle = '#5c3d24'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(-15, -11); c.lineTo(-18, -30); c.moveTo(-5, -11); c.lineTo(-6, -26); c.moveTo(6, -11); c.lineTo(7, -26); c.moveTo(16, -12); c.lineTo(19, -30); c.stroke();
    // balloon
    poly(c, [-24, -36, -36, -46, -33, -35, -36, -26], shade(cloth, -0.15));
    ell(c, 0, -36, 28, 15, cloth);
    c.save(); c.beginPath(); c.ellipse(0, -36, 28, 15, 0, 0, TAU); c.clip();
    ell(c, 0, -36, 17, 15, light); ell(c, 0, -36, 8, 15, cloth); ell(c, 0, -25, 30, 8, 'rgba(0,0,0,0.13)'); ell(c, -4, -45, 16, 3.5, 'rgba(255,255,255,0.3)');
    c.restore();
    // propeller
    c.save(); c.translate(-23, -7); rr(c, 0, -1.5, 6, 3, 1, '#5a5f6b'); c.scale(1, Math.cos(time * 22)); rr(c, -1.5, -9, 3, 18, 1.5, '#d7dbe2'); c.restore();
    // hull
    poly(c, [-19, -13, 26, -14, 17, -2, 11, 0, -11, 0, -17, -4], '#8a5a34'); poly(c, [-19, -13, 26, -14, 23, -10, -18.5, -9], '#b07a45');
    if (B >= 1) poly(c, [-16, -4, -28, 3, -12, 0], light); // steering sail
    for (let i = 0; i < 3; i++) circle(c, -8 + i * 8, -5.5, 2, '#ffe28a');
    rr(c, -5, -1, 10, 3, 1, A >= 2 ? '#ff8a3c' : '#3a3a48');
    // captain, with a lookout in later ships
    rr(c, 8, -20, 6, 8, 2, '#3b5fa8'); circle(c, 11, -22, 3.4, '#f1c9a5'); rr(c, 6.5, -26, 9, 3, 1, '#23232c');
    if (B >= 2) { rr(c, -10, -19, 6, 7, 2, '#4f9d4f'); circle(c, -7, -21, 3.2, '#f1c9a5'); rr(c, -5, -22, 8, 2, 1, '#f2c14e'); }
    if (A >= 1) { circle(c, -1, -14, 3, '#2a2938'); circle(c, 3.5, -14, 3, '#2a2938'); }
  }
  // Where the ship belongs, shown on the ground while it is away.
  function drawMooring(c, t) {
    const away = Math.min(1, Math.hypot(t.ships[0].x - t.x, t.ships[0].y - t.y) / 40);
    for (const u of t.ships) shadow(c, u.x, u.y + 6, u === t.ships[0] ? 24 : 17);
    if (away < 0.1) return;
    c.save(); c.globalAlpha = away * 0.8; c.translate(t.x, t.y); c.strokeStyle = '#f6e7c4'; c.lineWidth = 2.5; c.lineCap = 'round';
    c.setLineDash([5, 6]); c.beginPath(); c.ellipse(0, 4, 24, 12, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(0, -5, 2.5, 0, TAU); c.moveTo(0, -2); c.lineTo(0, 9); c.moveTo(-4, 1); c.lineTo(4, 1); c.moveTo(-6, 5); c.quadraticCurveTo(-4, 10, 0, 9); c.quadraticCurveTo(4, 10, 6, 5); c.stroke();
    c.restore();
  }
  function drawShips(c, t) {
    t.ships.forEach((u, i) => {
      const y = u.y - TD.SKY_ALT + Math.sin(G.time * 2.2 + i * 2 + t.x) * 3, k = i ? 0.72 : 1, pop = Math.min(1, (G.time - t.born) * 6);
      c.save(); c.translate(u.x, y); c.rotate(Math.max(-0.12, Math.min(0.12, u.vx * 0.0012))); c.scale(k * pop * u.face, k * pop); drawSky(c, t.tiers[0], t.tiers[1], G.time + i); c.restore();
      if (i) return;
      for (let j = 0; j < t.tiers[0]; j++) circle(c, u.x - 6 - j * 6, y + 8, 2.3, '#ff7a59');
      for (let j = 0; j < t.tiers[1]; j++) circle(c, u.x + 6 + j * 6, y + 8, 2.3, '#59c2ff');
      if (t.buffed) poly(c, [u.x - 5, y - 58, u.x, y - 66, u.x + 5, y - 58], G.hero.rallyT > 0 ? '#ffd95a' : 'rgba(255,255,255,0.8)');
      if (t.forge) forgeMark(c, u.x + (t.buffed ? 14 : 0), y - 62);
    });
  }

  TD.drawTower = function (c, type, x, y, ang, tiers, time, recoil, wind) {
    tiers = tiers || [0, 0]; ang = ang == null ? -0.6 : ang; recoil = Math.max(0, recoil || 0);
    const A = tiers[0], B = tiers[1], lvl = A + B;
    c.save(); c.translate(x, y);
    shadow(c, 3, 8, 25, 11);
    if (type === 'archer') {
      const roof = B >= A ? '#4f9d4f' : '#3f7fb5';
      ell(c, 0, 4, 20, 10, '#8b8f96'); rr(c, -17, -24, 34, 28, 4, '#b9bec6'); rr(c, -17, -24, 10, 28, 4, '#a4a9b2');
      for (let i = -1; i <= 1; i++) rr(c, i * 12 - 5, -31, 10, 9, 2, '#cfd4db');
      if (lvl >= 2) rr(c, -20, -6, 40, 5, 2, '#8b8f96');
      poly(c, [-20, -29, 0, -52 - lvl * 2, 20, -29], roof); poly(c, [-20, -29, 0, -52 - lvl * 2, -4, -29], shade(roof, -0.08));
      c.save(); c.translate(0, -18); c.rotate(ang); c.strokeStyle = '#5a3b1e'; c.lineWidth = A >= 3 ? 4 : 2.5;
      c.beginPath(); c.arc(4 - recoil * 3, 0, A >= 3 ? 13 : 9, -1.2, 1.2); c.stroke();
      c.strokeStyle = '#f4ead0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-6, 0); c.lineTo(14, 0); c.stroke(); c.restore();
    } else if (type === 'wizard') {
      const orb = A > B ? '#ff8a3c' : B > A ? '#7fd4ff' : '#c58cff';
      ell(c, 0, 4, 18, 9, '#5b4a86'); poly(c, [-15, 4, -11, -30, 11, -30, 15, 4], '#7a64b5'); poly(c, [-15, 4, -11, -30, -3, -30, -5, 4], '#6a56a2');
      rr(c, -14, -34, 28, 7, 3, '#9d88d6');
      if (lvl >= 2) { rr(c, -3, -20, 6, 10, 3, '#ffe28a'); }
      poly(c, [-13, -34, 0, -58, 13, -34], '#4b3d78');
      const bob = Math.sin((time || 0) * 3 + x) * 2.5;
      c.globalAlpha = 0.35; circle(c, 0, -66 + bob, 11 + lvl + recoil * 4, orb); c.globalAlpha = 1;
      circle(c, 0, -66 + bob, 6 + lvl * 0.7, orb); circle(c, -2, -68 + bob, 2, '#fff');
    } else if (type === 'ninja') {
      ell(c, 0, 5, 20, 9, '#2c2c36'); rr(c, -15, -18, 30, 24, 3, '#3a3a48'); rr(c, -15, -18, 30, 5, 2, '#b8323a');
      poly(c, [-24, -16, 0, -34, 24, -16, 16, -19, -16, -19], '#23232c');
      rr(c, -10, -34, 20, 12, 2, '#3a3a48'); poly(c, [-18, -32, 0, -48 - lvl, 18, -32], A > B ? '#b8323a' : '#23232c');
      if (B >= 2) circle(c, 0, -8, 4, '#7dd957');
      c.save(); c.translate(0, -8 - (B >= 2 ? 12 : 0)); c.rotate((time || 0) * 3 + recoil * 3); c.fillStyle = '#d9dde6';
      for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); poly(c, [0, -2.5, 9, 0, 0, 2.5], '#d9dde6'); } circle(c, 0, 0, 2, '#3a3a48'); c.restore();
    } else if (type === 'cannon') {
      ell(c, 0, 5, 21, 10, '#3f6d73'); rr(c, -17, -12, 34, 18, 5, '#5c9aa1'); rr(c, -17, -12, 34, 6, 4, '#74b5bc');
      poly(c, [-9, -12, -4, -22 - A * 2, 2, -12], '#9ff0ee'); poly(c, [3, -12, 8, -19 - A * 2, 12, -12], '#7fe3e0');
      c.save(); c.translate(0, -12); c.rotate(ang);
      const draw = oy => { rr(c, -6 - recoil * 5, oy - 5.5, 30 + A * 2, 11, 3, '#2f4d52'); rr(c, 18 - recoil * 5 + A * 2, oy - 6.5, 7, 13, 2, '#7fe3e0'); };
      if (B >= 3) { draw(-6); draw(6); } else draw(0);
      circle(c, 0, 0, 9, '#3f6d73'); circle(c, 0, 0, 4, '#9ff0ee'); c.restore();
    } else if (type === 'catapult') {
      rr(c, -20, -2, 40, 10, 3, '#7a5330'); rr(c, -20, -2, 40, 4, 2, '#946a40');
      circle(c, -13, 9, 6, '#4a3220'); circle(c, 13, 9, 6, '#4a3220'); circle(c, -13, 9, 2, '#946a40'); circle(c, 13, 9, 2, '#946a40');
      poly(c, [-12, -2, -4, -26, 4, -26, 12, -2, 7, -2, 0, -20, -7, -2], '#5c3d24');
      c.save(); c.translate(0, -24); const dir = Math.cos(ang) >= 0 ? 1 : -1; c.scale(dir, 1); c.rotate(-0.9 + recoil * 1.5);
      rr(c, -22, -2.5, 34, 5, 2, '#946a40'); circle(c, -22, 0, 7, '#5c3d24');
      circle(c, -22, -2, 5, A >= 1 ? '#ff8a3c' : '#9a9a92'); rr(c, 8, -5, 8, 10, 2, '#4a3220'); c.restore();
      if (B >= 1) rr(c, -4, -30, 8, 6, 2, '#b89055');
    } else if (type === 'builder') {
      // workshop hut with a crane; the crane arm bobs while it is building
      rr(c, -22, -20, 40, 28, 4, '#a8794a'); rr(c, -22, -20, 40, 6, 3, '#8a6038');
      poly(c, [-26, -18, -2, -38, 22, -18], B >= 2 ? '#4f6f9d' : '#6b4a8f'); poly(c, [-26, -18, -2, -38, -6, -18], B >= 2 ? '#456189' : '#5c3f7c');
      rr(c, -8, -8, 12, 16, 2, '#4a3220'); rr(c, 8, -10, 7, 7, 1, '#ffe9a8');
      c.save(); c.translate(17, -22); c.rotate(-0.5 + Math.sin((time || 0) * 6) * 0.12 * recoil);
      rr(c, -2, -22, 4, 24, 1, '#5a5f6b'); rr(c, -2, -24, 20, 4, 1, '#6d7380'); rr(c, 15, -22, 1.5, 10, 0, '#333'); rr(c, 12, -13, 7, 5, 1, '#c9a24a'); c.restore();
      if (A >= 1) { c.save(); c.translate(-14, -30); c.rotate((time || 0) * (recoil > 0 ? 3 : 0.6)); for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); rr(c, -1.5, -8, 3, 6, 1, '#d7dbe2'); } circle(c, 0, 0, 5, '#b9bec6'); circle(c, 0, 0, 2, '#5a5f6b'); c.restore(); }
    } else if (type === 'sky') {
      c.save(); c.translate(2, -2); c.scale(0.86, 0.86); drawSky(c, A, B, time || 0); c.restore();
    } else if (type === 'smith') {
      drawSmith(c, A, B, time || 0);
    } else if (type === 'shaker') {
      c.save(); if (Math.cos(ang) < 0) c.scale(-1, 1);
      drawShaker(c, A, B, time || 0, wind || 0, wind ? 0 : Math.min(1, recoil)); c.restore();
    } else if (type === 'farm') {
      shadow(c, 0, 8, 28, 12);
      rr(c, -26, -8, 52, 24, 5, '#b98f3e');
      for (let i = 0; i < 5; i++) rr(c, -23 + i * 10, -6, 5, 20, 2, i % 2 ? '#e7c75c' : '#f3da7a');
      rr(c, -12, -26, 24, 20, 2, B > 0 ? '#8a8fa0' : '#c2523c'); poly(c, [-15, -26, 0, -40, 15, -26], B > 0 ? '#5d6274' : '#8f3526'); rr(c, -4, -16, 8, 10, 1, '#5c3d24');
      if (A >= 2) { c.save(); c.translate(18, -30); rr(c, -2, 0, 4, 26, 1, '#e9e2cf'); c.rotate((time || 0) * 1.5); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); rr(c, -2, -16, 4, 15, 1, '#f6f1e2'); } c.restore(); }
      if (B >= 1) { circle(c, -17, -18, 5, '#ffd95a'); circle(c, -17, -18, 2.5, '#f2b632'); }
    }
    // tier pips
    for (let i = 0; i < A; i++) circle(c, -22, 14 - i * 6, 2.3, '#ff7a59');
    for (let i = 0; i < B; i++) circle(c, 22, 14 - i * 6, 2.3, '#59c2ff');
    c.restore();
  };

  function drawCastle(c) {
    const k = G.castle, x = k.x, y = k.y, A = k.tiers[0];
    ell(c, x + 4, y + 30, 66, 22, 'rgba(0,0,0,0.22)');
    const stone = G.map.theme === 'dungeon' ? '#8f8ba8' : '#d9d2c1', dark = shade(stone, -0.1), roof = THEMES[G.map.theme].roof || (G.map.theme === 'xmas' ? '#c93a3a' : '#3b5fa8');
    rr(c, x - 50, y - 26, 100, 56, 4, stone); rr(c, x - 50, y - 26, 30, 56, 4, dark);
    for (let i = 0; i < 6; i++) rr(c, x - 50 + i * 17.6, y - 35, 12, 11, 2, stone);
    rr(c, x - 12, y + 4, 24, 26, 10, '#5c3d24'); rr(c, x - 9, y + 8, 18, 22, 8, '#3d2817');
    [[-50, 0], [50, 0]].forEach(([ox]) => {
      rr(c, x + ox - 15, y - 52, 30, 84, 4, stone); rr(c, x + ox - 15, y - 52, 10, 84, 4, dark);
      poly(c, [x + ox - 19, y - 52, x + ox, y - 82, x + ox + 19, y - 52], roof);
      rr(c, x + ox - 3, y - 30, 6, 12, 3, '#3d2817');
    });
    rr(c, x - 20, y - 68, 40, 44, 3, stone); rr(c, x - 20, y - 68, 13, 44, 3, dark);
    poly(c, [x - 25, y - 68, x, y - 104, x + 25, y - 68], roof); poly(c, [x - 25, y - 68, x, y - 104, x - 6, y - 68], shade(roof, -0.08));
    rr(c, x - 1.5, y - 124, 3, 22, 1, '#5c3d24');
    const wv = Math.sin(G.time * 4) * 3;
    poly(c, [x + 1, y - 124, x + 22, y - 119 + wv, x + 1, y - 112], '#f2c14e');
    if (A >= 1) { circle(c, x - 50, y - 46, 3.5, '#f2c14e'); circle(c, x + 50, y - 46, 3.5, '#f2c14e'); }
    if (A >= 2) { c.strokeStyle = '#8a7d66'; c.lineWidth = 3; c.strokeRect(x - 50, y - 26, 100, 56); }
    if (A >= 3) { rr(c, x - 9, y - 50, 18, 6, 2, '#5c3d24'); }
    // health bar
    const w = 90, f = Math.max(0, G.lives / G.maxLives);
    rr(c, x - w / 2 - 2, y + 40, w + 4, 10, 5, 'rgba(0,0,0,0.55)');
    rr(c, x - w / 2, y + 42, w * f, 6, 3, f > 0.5 ? '#6ed36e' : f > 0.25 ? '#f2c14e' : '#ff6b5a');
  }

  // --------------------------------------------------------------- enemies
  // Draws an enemy facing +x at the origin. Used on the map and for UI icons.
  TD.drawEnemy = function (c, type, r, time) {
    const col = ECOL[type], dk = shade(col, -0.12), t = time || 0, walk = Math.sin(t * 12) * 2;
    if (HOLIDAY_BOSS[type]) { HOLIDAY_BOSS[type](c, r, t, walk, dk); return; }
    if (type === 'goblin' || type === 'scout') {
      poly(c, [-2, -r + 2, -r - 5, -r - 2, -4, -2], dk); poly(c, [-2, r - 2, -r - 5, r + 2, -4, 2], dk);
      circle(c, 0, 0, r, col); circle(c, r * 0.4, -r * 0.35, 1.8, '#1d2233'); circle(c, r * 0.4, r * 0.35, 1.8, '#1d2233');
      if (type === 'scout') { rr(c, -r - 8, -2 + walk * 0.4, 9, 4, 2, '#fff3'); poly(c, [-r, -r * 0.7, r * 0.2, 0, -r, r * 0.7], '#b5562f'); }
      else rr(c, r - 2, -1.5, 9, 3, 1, '#d9dde6');
    } else if (type === 'orc') {
      circle(c, 0, 0, r, col); circle(c, 0, 0, r - 4, shade(col, 0.07));
      c.strokeStyle = '#c7ccd4'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r + 1, -1.1, 1.1); c.stroke();
      circle(c, r * 0.45, -4, 2, '#1d2233'); circle(c, r * 0.45, 4, 2, '#1d2233'); rr(c, -r + 1, -3, 6, 6, 2, '#c7ccd4');
    } else if (type === 'wyvern' || type === 'dragon') {
      const fl = Math.sin(t * 9) * 0.35;
      [1, -1].forEach(s => { c.save(); c.scale(1, s); c.rotate(-fl); poly(c, [2, 3, -r * 0.4, r * 1.9, -r * 1.3, r * 1.2, -r * 0.7, 3], dk); c.restore(); });
      ell(c, 0, 0, r * 1.1, r * 0.55, col); circle(c, r * 0.95, 0, r * 0.45, col); poly(c, [-r, -2, -r * 1.9, 0, -r, 2], col);
      circle(c, r * 1.05, -r * 0.2, 1.6, '#ffe28a'); circle(c, r * 1.05, r * 0.2, 1.6, '#ffe28a');
      if (type === 'dragon') { poly(c, [r * 0.7, -6, r * 0.2, -12, r * 0.4, -4], '#f6e1b5'); poly(c, [r * 0.7, 6, r * 0.2, 12, r * 0.4, 4], '#f6e1b5'); for (let i = 0; i < 4; i++) poly(c, [-r * 0.7 + i * 10, -3, -r * 0.7 + i * 10 + 4, 0, -r * 0.7 + i * 10, 3], '#f6e1b5'); }
    } else if (type === 'shaman') {
      c.strokeStyle = 'rgba(125,255,176,0.5)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r + 4 + Math.sin(t * 4) * 1.5, 0, TAU); c.stroke();
      circle(c, 0, 0, r, col); circle(c, -2, 0, r * 0.55, '#e9f7f2'); rr(c, r - 3, -r - 2, 2.5, r * 2 + 2, 1, '#5c3d24'); circle(c, r - 2, -r - 3, 3.5, '#7dffb0');
      circle(c, r * 0.4, -3, 1.6, '#1d2233'); circle(c, r * 0.4, 3, 1.6, '#1d2233');
    } else if (type === 'wraith') {
      poly(c, [0, -r, -r * 2.2, -r * 0.5 + walk, -r * 1.4, 0, -r * 2.4, r * 0.6 - walk, 0, r], dk); circle(c, 0, 0, r, col);
      circle(c, r * 0.35, -3.5, 2.4, '#3a2a6a'); circle(c, r * 0.35, 3.5, 2.4, '#3a2a6a');
    } else if (type === 'ogre') {
      circle(c, -2, -r + 2 + walk * 0.5, 6, dk); circle(c, -2, r - 2 - walk * 0.5, 6, dk);
      circle(c, 0, 0, r, col); circle(c, 2, 0, r * 0.6, shade(col, 0.1)); circle(c, r * 0.55, -5, 2.2, '#1d2233'); circle(c, r * 0.55, 5, 2.2, '#1d2233');
      rr(c, r - 4, r - 6, 16, 6, 3, '#6b4a2e');
    } else if (type === 'demon') {
      circle(c, 0, 0, r, col); circle(c, 0, 0, r * 0.65, shade(col, 0.1));
      poly(c, [r * 0.2, -r * 0.8, r * 1.1, -r * 1.3, r * 0.75, -r * 0.4], '#2b1a1a'); poly(c, [r * 0.2, r * 0.8, r * 1.1, r * 1.3, r * 0.75, r * 0.4], '#2b1a1a');
      circle(c, r * 0.55, -5, 3, '#ffe28a'); circle(c, r * 0.55, 5, 3, '#ffe28a'); poly(c, [-r, -3, -r * 1.7, walk, -r, 3], dk);
    } else if (type === 'king') {
      poly(c, [0, -r * 0.9, -r * 1.7, -r * 0.9 + walk * 0.6, -r * 1.45, 0, -r * 1.7, r * 0.9 + walk * 0.6, 0, r * 0.9], '#a32f45');
      poly(c, [1, -r + 2, -r * 0.5, -r - 8, -r * 0.35, -r * 0.5], dk); poly(c, [1, r - 2, -r * 0.5, r + 8, -r * 0.35, r * 0.5], dk);
      circle(c, 0, 0, r, col);
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; poly(c, [Math.cos(a - 0.35) * r * 0.55 - 3, Math.sin(a - 0.35) * r * 0.55, Math.cos(a) * r * 0.92 - 3, Math.sin(a) * r * 0.92, Math.cos(a + 0.35) * r * 0.55 - 3, Math.sin(a + 0.35) * r * 0.55], '#f2c14e'); }
      circle(c, -3, 0, r * 0.58, '#f2c14e'); circle(c, -3, 0, r * 0.4, '#a32f45');
      circle(c, r * 0.72, -4.5, 2.4, '#1d2233'); circle(c, r * 0.72, 4.5, 2.4, '#1d2233');
      rr(c, r * 0.3, r * 0.85, 22, 4, 2, '#d9dde6'); rr(c, r * 0.3 + 5, r * 0.85 - 4, 3, 12, 1, '#8a5a2a');
    } else if (type === 'golem') {
      const lt = shade(col, 0.1), fist = walk * 1.2;
      poly(c, [r * 0.1 + fist, -r * 0.8, r * 0.9 + fist, -r * 1.2, r * 1.1 + fist, -r * 0.75, r * 0.6 + fist, -r * 0.5], dk);
      poly(c, [r * 0.1 - fist, r * 0.8, r * 0.9 - fist, r * 1.2, r * 1.1 - fist, r * 0.75, r * 0.6 - fist, r * 0.5], dk);
      poly(c, [r, -r * 0.3, r * 0.55, -r * 0.9, -r * 0.35, -r, -r, -r * 0.45, -r * 0.95, r * 0.5, -r * 0.3, r, r * 0.6, r * 0.85, r, r * 0.3], col);
      poly(c, [r * 0.5, -r * 0.2, r * 0.2, -r * 0.65, -r * 0.45, -r * 0.6, -r * 0.6, 0, -r * 0.1, r * 0.2], lt);
      c.strokeStyle = '#ffb347'; c.lineWidth = 2; const ga = c.globalAlpha; c.globalAlpha = ga * (0.75 + Math.sin(t * 4) * 0.25);
      c.beginPath(); c.moveTo(-r * 0.8, r * 0.1); c.lineTo(-r * 0.3, r * 0.3); c.lineTo(-r * 0.1, r * 0.75); c.moveTo(-r * 0.3, r * 0.3); c.lineTo(r * 0.3, r * 0.25); c.stroke();
      c.globalAlpha = ga; circle(c, r * 0.65, -5, 3, '#ffb347'); circle(c, r * 0.65, 5, 3, '#ffb347');
    } else if (type === 'griffin') {
      const fl = Math.sin(t * 8) * 0.3;
      [1, -1].forEach(s => { c.save(); c.scale(1, s); c.rotate(-fl);
        for (let i = 0; i < 4; i++) poly(c, [r * 0.45 - i * 6, 4, r * 0.25 - i * 11, r * (2 - i * 0.22), -r * 0.2 - i * 10, r * (1.8 - i * 0.22), -4 - i * 4, 4], i % 2 ? dk : col);
        c.restore(); });
      poly(c, [-r * 0.8, -2, -r * 1.7, walk, -r * 0.8, 2], dk); circle(c, -r * 1.7, walk, 4, '#7a4a24');
      ell(c, -r * 0.2, 0, r * 0.95, r * 0.5, '#a9743f'); circle(c, r * 0.7, 0, r * 0.46, '#fff4dc');
      poly(c, [r * 1.05, -5, r * 1.6, 0, r * 1.05, 5], '#ff9a3c'); circle(c, r * 0.85, -4.5, 2, '#1d2233'); circle(c, r * 0.85, 4.5, 2, '#1d2233');
    } else if (type === 'phantom') {
      c.strokeStyle = 'rgba(160,130,240,0.55)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r + 6 + Math.sin(t * 3) * 2, 0, TAU); c.stroke();
      poly(c, [2, -r, -r * 1.5, -r * 1.1 + walk, -r * 1.1, -r * 0.45, -r * 2.2, -r * 0.3 - walk, -r * 1.3, r * 0.1, -r * 2, r * 0.7 + walk, -r * 1.05, r * 0.6, -r * 1.4, r * 1.15 - walk, 2, r], dk);
      circle(c, 0, 0, r, col); ell(c, r * 0.3, 0, r * 0.52, r * 0.68, '#1a1430');
      circle(c, r * 0.45, -4.5, 3, '#e6c8ff'); circle(c, r * 0.45, 4.5, 3, '#e6c8ff');
    } else if (type === 'troll') {
      circle(c, 2 + walk, -r * 0.95, 8, dk); circle(c, 2 - walk, r * 0.95, 8, dk);
      circle(c, -2, 0, r, col); [[-0.55, -0.45, 4], [-0.7, 0.3, 5], [-0.2, 0.6, 3]].forEach(q => circle(c, q[0] * r, q[1] * r, q[2], shade(col, 0.1)));
      ell(c, r * 0.6, 0, r * 0.5, r * 0.58, shade(col, 0.07)); ell(c, r * 1.05, 0, 6, 4, dk);
      circle(c, r * 0.7, -6.5, 2.4, '#ffe28a'); circle(c, r * 0.7, 6.5, 2.4, '#ffe28a');
      poly(c, [r * 0.95, -9, r * 1.35, -8, r * 0.95, -5], '#f6e1b5'); poly(c, [r * 0.95, 9, r * 1.35, 8, r * 0.95, 5], '#f6e1b5');
      poly(c, [r * 0.2 - walk, r * 0.9, r * 1.4 - walk, r * 0.95, r * 1.5 - walk, r * 1.45, r * 0.2 - walk, r * 1.1], '#6b4a2e');
    } else if (type === 'spiderling' || type === 'queen') {
      c.strokeStyle = type === 'queen' ? '#4a3f55' : '#33303a'; c.lineWidth = type === 'queen' ? 4 : 1.6; c.lineCap = 'round';
      for (let i = 0; i < 4; i++) [1, -1].forEach(s => { const a = (-0.9 + i * 0.6) + Math.sin(t * 14 + i) * 0.15; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * 1.3, s * (r * 0.7 + Math.abs(Math.sin(a)) * r * 0.9)); c.lineTo(Math.cos(a) * r * 1.9, s * r * 1.6); c.stroke(); });
      ell(c, -r * 0.45, 0, r * 0.85, r * 0.7, col); circle(c, r * 0.4, 0, r * 0.5, type === 'queen' ? '#3a3342' : col);
      if (type === 'queen') { poly(c, [-r * 0.9, 0, -r * 0.45, -8, 0, 0, -r * 0.45, 8], '#c93a3a'); [-6, -2, 2, 6].forEach(o => circle(c, r * 0.7, o, 1.8, '#ff5a5a')); poly(c, [r * 0.1, -8, r * 0.55, -17, r * 0.7, -7], '#f2c14e'); poly(c, [r * 0.1, 8, r * 0.55, 17, r * 0.7, 7], '#f2c14e'); }
      else circle(c, r * 0.6, 0, 1.2, '#ff5a5a');
    } else if (type === 'robot') {
      rr(c, -r * 0.9, -r - 2 + walk, r * 0.9, 10, 3, dk); rr(c, -r * 0.9, r - 8 - walk, r * 0.9, 10, 3, dk);
      rr(c, -r * 0.8, -r * 0.75, r * 1.6, r * 1.5, 6, col); rr(c, -r * 0.8, -r * 0.75, r * 1.6, 9, 5, shade(col, 0.1));
      rr(c, r * 0.25, -r * 0.45, r * 0.4, r * 0.9, 3, '#2a3340'); circle(c, r * 0.45, -6, 3.5, '#ff5a5a'); circle(c, r * 0.45, 6, 3.5, '#ff5a5a');
      circle(c, -r * 0.3, 0, 6, '#f2c14e'); for (let i = 0; i < 4; i++) circle(c, -r * 0.6 + (i % 2) * r * 1.2, (i < 2 ? -1 : 1) * r * 0.55, 2, '#5e6873');
    } else if (type === 'krampus') {
      circle(c, -4, -r + 3 + walk, 7, dk); circle(c, -4, r - 3 - walk, 7, dk);
      circle(c, 0, 0, r, col); circle(c, 2, 0, r * 0.62, shade(col, 0.08));
      c.strokeStyle = '#e8e2d2'; c.lineWidth = 6; c.lineCap = 'round';
      [1, -1].forEach(s => { c.beginPath(); c.moveTo(r * 0.3, s * r * 0.7); c.quadraticCurveTo(-r * 0.5, s * r * 1.7, r * 0.9, s * r * 1.5); c.stroke(); });
      circle(c, r * 0.55, -6, 3.4, '#ffe28a'); circle(c, r * 0.55, 6, 3.4, '#ffe28a');
      rr(c, r * 0.75, -3, 13, 6, 3, '#c93a3a');
      c.strokeStyle = '#9aa3ad'; c.lineWidth = 3; c.beginPath(); c.arc(-r * 0.2, 0, r * 0.8, 1.9, 4.4); c.stroke();
    } else if (type === 'lich') {
      poly(c, [0, -r, -r * 1.8, -r * 0.7, -r * 1.3 + walk, 0, -r * 1.8, r * 0.7, 0, r], dk); circle(c, 0, 0, r, col);
      circle(c, r * 0.25, 0, r * 0.55, '#e8e2d2'); circle(c, r * 0.45, -4, 2.6, '#7dffb0'); circle(c, r * 0.45, 4, 2.6, '#7dffb0');
      rr(c, r * 0.5, -r - 12, 3, r * 2 + 16, 1, '#3a2a1a'); circle(c, r * 0.5 + 1.5, -r - 14, 5, '#7dffb0');
      poly(c, [-2, -8, 6, -14, 3, -6], '#f2c14e'); poly(c, [-2, 8, 6, 14, 3, 6], '#f2c14e');
    }
  };

  // Holiday bosses, drawn facing +x like every other enemy.
  const HOLIDAY_BOSS = {
    fathertime(c, r, t, walk, dk) {
      poly(c, [0, -r, -r * 1.5, -r * 0.6, -r * 1.2 + walk, 0, -r * 1.5, r * 0.6, 0, r], dk);
      circle(c, 0, 0, r, '#4a5aa8'); circle(c, -r * 0.1, 0, r * 0.72, '#f6efdc'); c.strokeStyle = '#f2c14e'; c.lineWidth = 3; c.beginPath(); c.arc(-r * 0.1, 0, r * 0.72, 0, TAU); c.stroke();
      for (let i = 0; i < 12; i++) circle(c, -r * 0.1 + Math.cos(i * 0.5236) * r * 0.58, Math.sin(i * 0.5236) * r * 0.58, i % 3 ? 1.1 : 2, '#4b3d28');
      c.strokeStyle = '#2b2118'; c.lineCap = 'round'; [[t * 2, 0.5, 2], [t * 0.35, 0.34, 3]].forEach(([a, l, w]) => { c.lineWidth = w; c.beginPath(); c.moveTo(-r * 0.1, 0); c.lineTo(-r * 0.1 + Math.cos(a) * r * l, Math.sin(a) * r * l); c.stroke(); });
      circle(c, r * 0.8, 0, r * 0.36, '#f1c9a5'); poly(c, [r * 0.85, -r * 0.34, r * 1.75, walk, r * 0.85, r * 0.34], '#f4f1ea'); circle(c, r * 0.86, -4, 1.7, '#1d2233'); circle(c, r * 0.86, 4, 1.7, '#1d2233');
      rr(c, r * 0.1, r + 2, r * 1.3, 3, 1, '#6b4a2e'); poly(c, [r * 1.35, r + 4, r * 1.5, r * 0.45, r * 1.05, r * 0.15, r * 1.25, r * 0.6], '#d9dde6');
    },
    bunny(c, r, t, walk) {
      const fur = '#f3e6ec', sh = '#dcc6d1';
      ell(c, -r * 0.55, -r * 0.8 + walk, r * 0.5, r * 0.26, sh); ell(c, -r * 0.55, r * 0.8 - walk, r * 0.5, r * 0.26, sh); circle(c, -r * 1.05, 0, r * 0.3, '#fff');
      ell(c, -r * 0.1, 0, r, r * 0.85, fur); circle(c, r * 0.6, 0, r * 0.56, fur);
      [1, -1].forEach(s => { c.save(); c.translate(r * 0.35, s * r * 0.3); c.rotate(s * (2.72 + Math.sin(t * 6) * 0.07)); ell(c, r * 0.62, 0, r * 0.75, r * 0.2, fur); ell(c, r * 0.62, 0, r * 0.55, r * 0.1, '#ff9dbb'); c.restore(); });
      circle(c, r * 0.78, -r * 0.24, 3.4, '#e0334c'); circle(c, r * 0.78, r * 0.24, 3.4, '#e0334c'); c.strokeStyle = '#7a4a5a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(r * 0.92, -r * 0.44); c.lineTo(r * 0.66, -r * 0.12); c.moveTo(r * 0.92, r * 0.44); c.lineTo(r * 0.66, r * 0.12); c.stroke();
      circle(c, r * 1.12, 0, 3, '#ff7a9c'); rr(c, r * 1.14, -4, 6, 3.6, 1, '#fff'); rr(c, r * 1.14, 0.4, 6, 3.6, 1, '#fff');
    },
    pumpkin(c, r, t, walk) {
      poly(c, [-r * 0.2, -r, -r * 1.6, -r * 0.7 + walk, -r * 1.2, 0, -r * 1.6, r * 0.7 - walk, -r * 0.2, r], '#3a2452');
      for (let i = 0; i < 5; i++) ell(c, 0, (i - 2) * r * 0.38, r * 0.95 - Math.abs(i - 2) * r * 0.14, r * 0.3, i % 2 ? '#cf6d1d' : '#ee8f35');
      const g = 'rgba(255,226,110,' + (0.8 + Math.sin(t * 9) * 0.2) + ')';
      [1, -1].forEach(s => poly(c, [r * 0.62, s * r * 0.16, r * 0.3, s * r * 0.3, r * 0.6, s * r * 0.58], g));
      poly(c, [r * 0.72, -r * 0.42, r * 0.92, -r * 0.2, r * 0.78, -r * 0.1, r * 0.95, 0, r * 0.78, r * 0.1, r * 0.92, r * 0.2, r * 0.72, r * 0.42, r * 0.7, 0], g);
      for (let i = -2; i <= 2; i++) poly(c, [-r * 0.15, i * 9 - 5, -r * 0.62, i * 9, -r * 0.15, i * 9 + 5], '#f2c14e'); rr(c, -r * 0.2, -22, 6, 44, 2, '#f2c14e'); circle(c, -r * 0.1, 0, 3, '#c93a3a');
    },
  };

  function drawEnemy(c, e) {
    const lift = e.flying ? 18 : 0, bob = e.flying ? Math.sin(G.time * 5 + e.born * 9) * 2 : e.hopT > 0 ? -Math.sin((e.hopT / 0.3) * Math.PI) * (e.def.boss ? 4 : 11) : 0;
    ell(c, e.x + 2, e.y + e.r * 0.7, e.r * (e.flying ? 0.7 : 1), e.r * 0.4, 'rgba(0,0,0,0.22)');
    c.save(); c.translate(e.x, e.y - lift + bob);
    if (e.cloak) c.globalAlpha = e.revealed ? 0.75 : 0.32;
    const lead = e.def.boss || e.def.mini;
    if (e.def.boss) { c.globalAlpha = 0.25; circle(c, 0, 0, e.r * 1.6 + Math.sin(G.time * 4) * 3, '#ff5a5a'); c.globalAlpha = 1; }
    c.save(); c.rotate(Math.atan2(e.dy, e.dx));
    TD.drawEnemy(c, e.type, e.r, G.time + e.born * 7);
    if (e.hitT > 0) { c.globalAlpha = 0.55; circle(c, 0, 0, e.r, '#fff'); }
    c.restore();
    if (G.map.theme === 'xmas' && e.type !== 'spiderling') { // santa hats for everyone
      const k = e.r / 10, hy = -e.r * 0.75;
      poly(c, [-6 * k, hy, 1 * k, hy - 12 * k, 6 * k, hy], '#d83a3a'); rr(c, -7 * k, hy - 2 * k, 14 * k, 4 * k, 2 * k, '#fff'); circle(c, 2 * k, hy - 12 * k, 2.6 * k, '#fff');
    }
    else if (HOLIDAY_DECOR[G.map.theme] && e.type !== 'spiderling' && !HOLIDAY_BOSS[e.type]) { c.save(); c.translate(0, -e.r * 0.75); holidayHat(c, G.map.theme, Math.min(1.9, e.r / 10)); c.restore(); }
    c.globalAlpha = 1;
    if (e.slowT > 0) { c.strokeStyle = '#9ad8ff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, e.r + 2, 0, TAU); c.stroke(); }
    if (e.burnT > 0) { const f = Math.sin(G.time * 18 + e.born) * 2; poly(c, [-4, -e.r, 0, -e.r - 10 - f, 4, -e.r], '#ff8a3c'); }
    if (e.poisonT > 0) circle(c, e.r * 0.7, -e.r * 0.8, 3, '#7dd957');
    if (e.stunT > 0) { for (let i = 0; i < 3; i++) circle(c, Math.cos(G.time * 8 + i * 2.1) * e.r, -e.r - 5 + Math.sin(G.time * 8 + i * 2.1) * 3, 2, '#ffe28a'); }
    if (e.hp < e.maxHp || lead) {
      const w = e.def.boss ? 70 : Math.max(18, e.r * 2.2), hh = e.def.boss ? 7 : lead ? 5 : 4, yy = -e.r - (lead ? 20 : 9);
      rr(c, -w / 2 - 1, yy - 1, w + 2, hh + 2, 3, 'rgba(0,0,0,0.6)');
      rr(c, -w / 2, yy, w * Math.max(0, e.hp / e.maxHp), hh, 2, e.def.boss ? '#f2c14e' : e.armor ? '#c7ccd4' : '#ff6b5a');
      if (lead) { c.font = (e.def.boss ? '700 13px' : '700 11px') + ' system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 3; c.strokeText(e.def.name, 0, yy - 6); c.fillText(e.def.name, 0, yy - 6); }
    }
    c.restore();
  }

  // ------------------------------------------------------------------ hero
  TD.drawHero = function (c, x, y, face, t, moving, swing, ang, theme, kind) {
    if (kind && kind !== 'knight') return drawMounted(c, x, y, face, t, moving, swing, ang, theme, kind);
    const festive = theme === 'xmas';
    c.save(); c.translate(x, y);
    shadow(c, 0, 12, 20, 8);
    const bob = moving ? Math.sin(t * 14) * 2 : Math.sin(t * 2.5) * 0.8;
    c.save(); c.scale(face, 1);
    const leg = moving ? Math.sin(t * 14) * 4 : 0;
    if (festive) { // Santa on a red-nosed reindeer
      const fur = '#9a6a3c', dark = '#6b4526', hb = bob * 0.3;
      rr(c, -12 + leg, 2, 4, 13, 2, dark); rr(c, 9 - leg, 2, 4, 13, 2, dark);
      rr(c, -13 + leg, 13, 6, 3, 1, '#2b2118'); rr(c, 8 - leg, 13, 6, 3, 1, '#2b2118');
      ell(c, 0, -2 + hb, 18, 9, fur); ell(c, 1, 2 + hb, 13, 5, '#c79a6a');
      circle(c, -18, -5 + hb, 4, '#f4f1ea'); // tail
      poly(c, [10, -7 + hb, 19, -17 + bob, 24, -14 + bob, 16, 1 + hb], fur); // neck
      ell(c, 24, -15 + bob, 8, 5.5, fur); poly(c, [17, -19 + bob, 15, -25 + bob, 21, -20 + bob], dark); // head, ear
      c.strokeStyle = '#e9dcc0'; c.lineWidth = 2; c.lineCap = 'round'; // antlers
      c.beginPath(); c.moveTo(20, -20 + bob); c.lineTo(19, -31 + bob); c.moveTo(19.5, -26 + bob); c.lineTo(14, -30 + bob); c.moveTo(19.3, -28 + bob); c.lineTo(24, -33 + bob);
      c.moveTo(24, -20 + bob); c.lineTo(27, -29 + bob); c.moveTo(26, -25 + bob); c.lineTo(31, -28 + bob); c.stroke();
      circle(c, 25, -16.5 + bob, 1.3, '#1b1410');
      circle(c, 32, -14 + bob, 5.5, 'rgba(255,70,60,' + (0.22 + Math.sin(t * 5) * 0.1) + ')'); circle(c, 32, -14 + bob, 3, '#ff3b30'); circle(c, 31, -15 + bob, 1, '#ffb3ad'); // glowing red nose
      c.strokeStyle = '#2f7d4f'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(13, -11 + hb); c.lineTo(17, 0 + hb); c.stroke(); circle(c, 15.5, -4 + hb, 2, '#f2c14e'); // collar and bell
      rr(c, -11, -9 + hb, 19, 8, 3, '#2f7d4f'); rr(c, -11, -3 + hb, 19, 2, 1, '#f2c14e'); // saddle blanket
      rr(c, -4, -12 + bob, 6, 12, 2, '#a82828'); rr(c, -5, -1 + bob, 8, 4, 1, '#1b1410'); // leg and boot
      rr(c, -7, -24 + bob, 14, 15, 4, '#c93a3a'); rr(c, -1.5, -24 + bob, 3, 15, 1, '#f4f1ea'); rr(c, -7, -15 + bob, 14, 3, 1, '#1b1410'); rr(c, -2, -15.5 + bob, 4, 4, 1, '#f2c14e'); // coat, trim, belt
      rr(c, -8, -11 + bob, 16, 3, 1.5, '#f4f1ea');
      circle(c, 0, -28 + bob, 6, '#f1c9a5'); ell(c, 1.5, -24 + bob, 6, 4.5, '#f4f1ea'); circle(c, 5.5, -28 + bob, 1.6, '#f2a79a'); // face, beard, nose
      poly(c, [-6.5, -31 + bob, 0, -42 + bob, 6.5, -31 + bob], '#c93a3a'); poly(c, [0, -42 + bob, -9, -37 + bob, -3, -35 + bob], '#c93a3a'); // hat
      rr(c, -7.5, -33 + bob, 15, 4, 2, '#f4f1ea'); circle(c, -9.5, -36.5 + bob, 2.8, '#f4f1ea');
      c.restore();
      if (swing > 0) { c.strokeStyle = 'rgba(255,255,255,' + Math.min(1, swing * 6) + ')'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(0, -8, 44, ang - 1, ang + 1); c.stroke(); }
      else { // candy cane
        c.save(); c.scale(face, 1); c.translate(11, -15 + bob); c.rotate(0.35); c.lineCap = 'round';
        const cane = () => { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -17); c.arc(4, -17, 4, Math.PI, 0); c.stroke(); };
        c.lineWidth = 3.4; c.strokeStyle = '#f4f1ea'; cane(); c.lineWidth = 3.4; c.strokeStyle = '#d6332e'; c.setLineDash([3, 4]); cane(); c.setLineDash([]);
        c.restore();
      }
      c.restore(); return;
    }
    rr(c, -12 + leg, 2, 5, 12, 2, '#6b4a2e'); rr(c, 8 - leg, 2, 5, 12, 2, '#6b4a2e');
    ell(c, 0, -2 + bob * 0.3, 18, 10, '#8a5a34'); rr(c, -12, -9 + bob * 0.3, 20, 9, 3, '#3b5fa8');
    poly(c, [12, -6 + bob * 0.3, 22, -16 + bob, 27, -12 + bob, 26, -5 + bob, 16, 0], '#8a5a34'); poly(c, [20, -15 + bob, 22, -21 + bob, 24, -15 + bob], '#6b4a2e');
    poly(c, [-17, -4, -25, 4 + leg * 0.4, -18, 0], '#3d2817');
    poly(c, [-6, -14 + bob, -18, -2 + bob - leg * 0.3, -3, -8 + bob], '#c93a3a');
    rr(c, -5, -22 + bob, 10, 14, 3, '#d9dde6'); circle(c, 0, -27 + bob, 6, '#f1c9a5');
    poly(c, [-6, -30 + bob, -6, -36 + bob, -3, -32 + bob, 0, -37 + bob, 3, -32 + bob, 6, -36 + bob, 6, -30 + bob], '#f2c14e');
    c.restore();
    if (swing > 0) { c.strokeStyle = 'rgba(255,255,255,' + Math.min(1, swing * 6) + ')'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(0, -8, 44, ang - 1, ang + 1); c.stroke(); }
    else { c.save(); c.scale(face, 1); c.translate(6, -18 + bob); c.rotate(-0.6); rr(c, -1.5, -20, 3, 20, 1, '#e9edf3'); rr(c, -4, -2, 8, 3, 1, '#f2c14e'); c.restore(); }
    if (HOLIDAY_DECOR[theme]) { c.translate(0, -33 + bob); holidayHat(c, theme, 1); }
    c.restore();
  };

  // The other heroes, each on their own mount. (0, 0) is the ground under the saddle; everything faces right.
  function drawMounted(c, x, y, face, t, moving, swing, ang, theme, kind) {
    const festive = theme === 'xmas' || !!HOLIDAY_DECOR[theme]; // a holiday hat replaces their own
    c.save(); c.translate(x, y); shadow(c, 0, 12, kind === 'viking' ? 24 : 20, 8);
    const bob = moving ? Math.sin(t * 14) * 2 : Math.sin(t * 2.5) * 0.8, leg = moving ? Math.sin(t * 14) * 4 : 0, hb = bob * 0.3;
    const legs = (x1, x2, w, col) => { rr(c, x1 + leg, 2, w, 13, 2, col); rr(c, x2 - leg, 2, w, 13, 2, col); };
    c.save(); c.scale(face, 1);
    if (kind === 'dragon') c.translate(0, -7 + Math.sin(t * 5) * 2); // hovers
    let top = -27 + bob; // centre of the rider's head
    if (kind === 'ranger') { // hooded archer on a stag
      const fur = '#a8743f', dark = '#7a5230';
      legs(-12, 9, 4, dark); ell(c, 0, -2 + hb, 18, 9, fur); ell(c, 1, 2 + hb, 13, 4.5, '#d3a873'); circle(c, -18, -5 + hb, 3.5, '#f4f1ea');
      poly(c, [10, -7 + hb, 19, -17 + bob, 24, -14 + bob, 16, 1 + hb], fur); ell(c, 24, -15 + bob, 7.5, 5, fur); circle(c, 26, -16.5 + bob, 1.2, '#1b1410'); circle(c, 31, -14 + bob, 1.6, '#3a2618');
      c.strokeStyle = '#efe3c8'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath();
      c.moveTo(21, -19 + bob); c.lineTo(19, -32 + bob); c.moveTo(20, -26 + bob); c.lineTo(14, -30 + bob); c.moveTo(24, -19 + bob); c.lineTo(28, -30 + bob); c.moveTo(26, -25 + bob); c.lineTo(32, -28 + bob); c.stroke();
      rr(c, -10, -9 + hb, 17, 7, 3, '#5b4327');
      poly(c, [-5, -22 + bob, -17, -3 + bob - leg * 0.3, -2, -8 + bob], '#2c6b3f'); // cloak
      c.save(); c.translate(-7, -16 + bob); c.rotate(-0.4); rr(c, -3, -8, 5, 14, 2, '#6b4a2e'); [-2, 0, 2].forEach(o => rr(c, o - 0.5, -13, 1.5, 6, 0, '#e9edf3')); c.restore(); // quiver
      rr(c, -5, -22 + bob, 10, 14, 3, '#3f8f52'); rr(c, -5, -13 + bob, 10, 2.5, 1, '#5b4327');
      circle(c, 0, top, 6.5, '#2c6b3f'); poly(c, [-6, top - 2, -9, top - 9, 3, top - 6], '#2c6b3f'); ell(c, 2, top + 1, 4, 4.5, '#f1c9a5'); circle(c, 4, top, 0.9, '#1b1410');
    } else if (kind === 'frost') { // ice wizard on a snow wolf
      const fur = '#dbe7f2', dark = '#a9bfd3';
      poly(c, [-14, -6 + hb, -29, -13 + leg * 0.5, -24, -1, -14, 2], dark); legs(-12, 8, 5, dark);
      ell(c, -1, -2 + hb, 18, 9.5, fur); circle(c, 12, -6 + hb, 8, '#f4f9fd');
      poly(c, [15, -17 + bob, 16, -26 + bob, 21, -18 + bob], dark); poly(c, [20, -17 + bob, 23, -25 + bob, 26, -16 + bob], fur);
      circle(c, 20, -12 + bob, 7.5, fur); poly(c, [22, -15 + bob, 33, -9 + bob, 23, -5 + bob], '#f4f9fd'); circle(c, 32, -9.5 + bob, 1.8, '#26334a'); circle(c, 23, -13 + bob, 1.4, '#2f8fe0');
      rr(c, -11, -10 + hb, 17, 6, 3, '#35508f');
      poly(c, [-5, -22 + bob, 5, -22 + bob, 9, -4 + bob, -10, -4 + bob], '#4a78c9'); rr(c, -10, -6 + bob, 19, 3, 1, '#cfeaff');
      circle(c, 0, top, 6, '#f1c9a5'); circle(c, 3, top - 0.5, 0.9, '#1b1410'); poly(c, [-3, top + 2, 6, top + 1, 4, top + 13], '#f4f9fd'); // beard
      if (!festive) { poly(c, [-8, top - 4, 8, top - 4, -4, top - 22], '#35508f'); rr(c, -9, top - 5, 18, 3, 1.5, '#cfeaff'); }
    } else if (kind === 'viking') { // horned helmet, big beard, riding a bear
      const fur = '#6e4a2f', dark = '#523520';
      legs(-15, 9, 7, dark); circle(c, -20, -6 + hb, 4, dark); ell(c, -1, -4 + hb, 21, 12, fur);
      circle(c, 16, -20 + bob, 3.6, dark); circle(c, 26, -19 + bob, 3.6, dark); circle(c, 21, -12 + bob, 9.5, fur); ell(c, 28, -9 + bob, 5.5, 4.2, '#b08a62'); circle(c, 32, -11 + bob, 2, '#1b1410'); circle(c, 23, -14 + bob, 1.3, '#1b1410');
      rr(c, -12, -14 + hb, 19, 7, 3, '#a13d2d'); top -= 3;
      rr(c, -8, -26 + bob, 16, 16, 4, '#8a5a34'); poly(c, [-9, -26 + bob, 9, -26 + bob, 6, -20 + bob, -6, -20 + bob], '#cfc3ae'); rr(c, -8, -14 + bob, 16, 3, 1, '#2b2118'); // fur collar, belt
      circle(c, 0, top, 6.5, '#f1c9a5'); circle(c, 3, top - 1, 1, '#1b1410'); poly(c, [-6, top + 1, 7, top + 1, 5, top + 10, 1, top + 14, -4, top + 9], '#d9772b');
      if (!festive) {
        poly(c, [-6, top - 7, -13, top - 9, -14, top - 18, -9, top - 12, -4, top - 10], '#efe6d0'); poly(c, [6, top - 7, 13, top - 9, 14, top - 18, 9, top - 12, 4, top - 10], '#efe6d0');
        c.beginPath(); c.arc(0, top - 2, 7.5, Math.PI, 0); c.fillStyle = '#9aa3ad'; c.fill(); rr(c, -8, top - 4, 16, 3, 1, '#6d7680');
      }
    } else { // dragon rider
      const flap = Math.sin(t * (moving ? 12 : 6)) * 9, red = '#c9402e', dark = '#8e2a20';
      poly(c, [-4, -8, -30, -26 - flap, -24, -10 - flap * 0.4, -14, -2], dark); // far wing
      c.strokeStyle = red; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-14, -1); c.quadraticCurveTo(-27, 4, -31, -5); c.stroke(); poly(c, [-35, -4, -31, -14, -26, -5], '#f2a03c');
      rr(c, -8 + leg * 0.4, 4, 5, 8, 2, dark); rr(c, 6 - leg * 0.4, 4, 5, 8, 2, dark);
      ell(c, 0, -1, 18, 9.5, red); ell(c, 2, 3, 13, 5, '#f0c070');
      poly(c, [9, -8, 19, -21 + bob, 26, -17 + bob, 16, 3], red); ell(c, 27, -19 + bob, 9, 6, red); ell(c, 33, -17 + bob, 5, 4, dark);
      poly(c, [21, -23 + bob, 13, -32 + bob, 26, -25 + bob], '#f0e2c0'); circle(c, 28, -21 + bob, 1.8, '#ffe28a'); circle(c, 28.4, -21 + bob, 0.9, '#1b1410'); circle(c, 36, -18.5 + bob, 0.9, '#1b1410');
      rr(c, -8, -11, 14, 6, 3, '#3d2817');
      rr(c, -5, -23 + bob, 10, 14, 3, '#5a4a7a'); rr(c, -5, -14 + bob, 10, 2.5, 1, '#f2c14e'); top = -28 + bob;
      circle(c, 0, top, 6, '#f1c9a5'); circle(c, 3, top, 0.9, '#1b1410');
      if (!festive) { c.beginPath(); c.arc(0, top - 1, 7, Math.PI, 0); c.fillStyle = '#3a3150'; c.fill(); poly(c, [-7, top - 2, -13, top - 10, -2, top - 7], '#f2a03c'); }
      poly(c, [2, -7, -9, -34 - flap, -26, -22 - flap, -20, -12 - flap * 0.4, -10, -3], '#e0573f'); // near wing
      c.strokeStyle = dark; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -7); c.lineTo(-9, -33 - flap); c.moveTo(-2, -6); c.lineTo(-20, -12 - flap * 0.4); c.stroke();
    }
    if (HOLIDAY_DECOR[theme]) { c.save(); c.translate(0, top - 6); holidayHat(c, theme, 1); c.restore(); }
    else if (festive) { poly(c, [-6.5, top - 3, 0, top - 15, 6.5, top - 3], '#c93a3a'); rr(c, -7.5, top - 5, 15, 4, 2, '#f4f1ea'); circle(c, 0, top - 15, 2.8, '#f4f1ea'); }
    // weapon in hand
    if (kind === 'ranger') {
      const pull = swing > 0 ? 0 : 5; c.save(); c.translate(9, -16 + bob); c.lineCap = 'round';
      c.strokeStyle = '#7a4e28'; c.lineWidth = 2.6; c.beginPath(); c.arc(-4, 0, 11, -1.2, 1.2); c.stroke();
      c.strokeStyle = '#f4f1ea'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -10); c.lineTo(-pull, 0); c.lineTo(0, 10); c.stroke(); if (pull) rr(c, -pull, -0.7, 16, 1.6, 0, '#e9edf3'); c.restore();
    } else if (kind === 'frost') {
      c.save(); c.translate(10, -14 + bob); c.rotate(0.15); rr(c, -1.5, -20, 3, 30, 1, '#6b4a2e'); c.globalAlpha = swing > 0 ? 0.7 : 0.35; circle(c, 0, -23, 9, '#9ad8ff'); c.globalAlpha = 1; poly(c, [0, -31, 5, -23, 0, -16, -5, -23], '#cfeaff'); c.restore();
    } else if (kind === 'viking' && swing <= 0) {
      c.save(); c.translate(11, -16 + bob); c.rotate(0.25); rr(c, -1.5, -24, 3.5, 32, 1, '#6b4a2e'); poly(c, [1, -25, 13, -30, 15, -19, 12, -9, 1, -15], '#c7ced6'); poly(c, [-1, -25, -8, -27, -8, -14, -1, -15], '#aeb7c1'); c.restore();
    }
    c.restore();
    if (kind === 'viking' && swing > 0) { c.strokeStyle = 'rgba(255,' + (swing > 0.09 ? 235 : 200) + ',190,' + Math.min(1, swing * 6) + ')'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.arc(0, -8, 50, ang - 1.4, ang + 1.4); c.stroke(); }
    c.restore();
  }

  function drawHero(c) {
    const h = G.hero;
    if (h.down > 0) {
      c.globalAlpha = 0.5; c.font = '700 14px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff';
      c.fillText('Hero returns in ' + Math.ceil(h.down), h.homeX, h.homeY - 4); c.globalAlpha = 1; return;
    }
    TD.drawHero(c, h.x, h.y, h.face, G.time, h.moving, h.swing, h.angle, G.map.theme, h.kind);
    if (h.forge) forgeMark(c, h.x, h.y - 62);
    const max = TD.heroMaxHp();
    if (h.hp < max) { rr(c, h.x - 19, h.y - 50, 38, 6, 3, 'rgba(0,0,0,0.6)'); rr(c, h.x - 18, h.y - 49, 36 * Math.max(0, h.hp / max), 4, 2, '#6ed36e'); }
  }

  function drawAura(c) {
    const h = G.hero; if (h.down > 0) return;
    if (h.rageT > 0) { c.globalAlpha = 0.28 + Math.sin(G.time * 16) * 0.1; circle(c, h.x, h.y - 6, 40, '#ff4a2c'); c.globalAlpha = 1; }
    if (h.stormT > 0) { const r = h.def.special.r; c.strokeStyle = 'rgba(159,226,122,0.8)'; c.lineWidth = 3; c.fillStyle = 'rgba(159,226,122,0.10)'; c.beginPath(); c.arc(h.x, h.y, r, 0, TAU); c.fill(); c.stroke(); }
    const r = G.castle.stats.aura, rally = h.rallyT > 0;
    c.save(); c.translate(h.x, h.y + 6); c.scale(1, 0.92);
    c.fillStyle = rally ? 'rgba(255,217,90,0.14)' : 'rgba(255,255,255,0.05)'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.setLineDash([10, 9]); c.lineDashOffset = -G.time * (rally ? 60 : 14); c.lineWidth = rally ? 3 : 2;
    c.strokeStyle = rally ? 'rgba(255,217,90,0.9)' : 'rgba(255,255,255,0.35)'; c.stroke(); c.restore();
    if (h.tx != null) { c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.beginPath(); c.ellipse(h.tx, h.ty + 8, 9, 4, 0, 0, TAU); c.stroke(); }
  }

  // ----------------------------------------------------------- projectiles
  function drawProj(c, p) {
    if (p.kind === 'rock') {
      ell(c, p.x, p.y + 8, 7, 3, 'rgba(0,0,0,0.25)');
      circle(c, p.x, p.y - p.h, 7, p.s.fire ? '#ff8a3c' : '#8f8d86'); if (p.s.fire) circle(c, p.x, p.y - p.h, 4, '#ffe28a');
      return;
    }
    if (p.kind === 'bomb') {
      ell(c, p.x, p.y + 4, 5, 2.5, 'rgba(0,0,0,0.25)');
      circle(c, p.x, p.y - p.h, p.s.splash > 50 ? 6.5 : 5, '#2a2938'); circle(c, p.x - 1.5, p.y - p.h - 2, 1.6, '#8b8f96'); circle(c, p.x, p.y - p.h - 7, 2.2, p.s.fire ? '#ff8a3c' : '#ffd95a');
      return;
    }
    c.save(); c.translate(p.x, p.y);
    if (p.kind === 'arrow') {
      c.rotate(p.free ? Math.atan2(p.vy, p.vx) : p.ang || 0);
      const big = p.s.big; rr(c, big ? -16 : -10, big ? -2 : -1, big ? 24 : 16, big ? 4 : 2, 1, '#6b4a2e'); poly(c, [big ? 8 : 6, big ? -5 : -3, big ? 18 : 11, 0, big ? 8 : 6, big ? 5 : 3], '#e9edf3');
    } else if (p.kind === 'shuriken') {
      c.rotate(p.rot); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); poly(c, [0, -2, 8, 0, 0, 2], p.s.poison ? '#9fe27a' : '#e9edf3'); }
    } else if (p.kind === 'bolt') {
      const col = p.s.fire ? '#ff8a3c' : p.s.frost ? '#9ad8ff' : '#c58cff', r = p.s.meteor ? 11 : 6;
      c.globalAlpha = 0.35; circle(c, 0, 0, r * 1.9, col); c.globalAlpha = 1; circle(c, 0, 0, r, col); circle(c, 0, 0, r * 0.45, '#fff');
    } else if (p.kind === 'shell') {
      c.rotate(p.ang || 0); poly(c, [-7, -4, 8, 0, -7, 4], '#9ff0ee'); poly(c, [-7, -2, 2, 0, -7, 2], '#fff');
    }
    c.restore();
  }

  function drawFx(c, f) {
    const k = f.t / f.life;
    if (f.kind === 'spark') { c.globalAlpha = 1 - k; rr(c, f.x - 2, f.y - 2, 4, 4, 1, f.color); c.globalAlpha = 1; }
    else if (f.kind === 'ring') { c.globalAlpha = 1 - k; c.strokeStyle = f.color; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, f.r * (0.3 + 0.7 * k), 0, TAU); c.stroke(); c.globalAlpha = 1; }
    else if (f.kind === 'boom') { c.globalAlpha = (1 - k) * 0.6; circle(c, f.x, f.y, f.r * (0.4 + 0.6 * k), f.color); c.globalAlpha = (1 - k); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, f.r * (0.4 + 0.6 * k), 0, TAU); c.stroke(); c.globalAlpha = 1; }
    else if (f.kind === 'line') {
      c.globalAlpha = 1 - k; c.strokeStyle = f.color; c.lineWidth = 3; c.beginPath(); c.moveTo(f.x, f.y);
      const n = 4; for (let i = 1; i < n; i++) c.lineTo(f.x + ((f.x2 - f.x) * i) / n + Math.sin(i * 7 + f.x) * 8, f.y + ((f.y2 - f.y) * i) / n + Math.cos(i * 5 + f.y) * 8);
      c.lineTo(f.x2, f.y2); c.stroke(); c.globalAlpha = 1;
    } else if (f.kind === 'fall') { // an arrow dropping out of the sky
      const y = f.y - (1 - k) * 130; rr(c, f.x - 1, y - 20, 2, 18, 1, '#6b4a2e'); poly(c, [f.x - 4, y - 4, f.x + 4, y - 4, f.x, y + 4], '#e9edf3');
    } else if (f.kind === 'breath') { // a cone of flame
      c.save(); c.translate(f.x, f.y); c.rotate(f.a);
      for (let i = 0; i < 12; i++) {
        const q = ((i / 12 + k) % 1), w = q * f.r * 0.42;
        c.globalAlpha = (1 - k) * (1 - q * 0.6); circle(c, 14 + q * (f.r - 14), Math.sin(i * 2.4) * w, 4 + q * 11, ['#ffe28a', '#ff9a3c', '#e8502c'][i % 3]);
      }
      c.restore(); c.globalAlpha = 1;
    } else if (f.kind === 'slash') { c.globalAlpha = 1 - k; c.strokeStyle = '#ff5a7a'; c.lineWidth = 4; c.beginPath(); c.moveTo(f.x - Math.cos(f.a) * 22, f.y - Math.sin(f.a) * 22); c.lineTo(f.x + Math.cos(f.a) * 22, f.y + Math.sin(f.a) * 22); c.stroke(); c.globalAlpha = 1; }
  }

  // Smashed ground: jagged cracks and a rolling ring of dust, drawn under everyone's feet.
  function drawQuake(c, f) {
    const k = f.t / f.life, out = 1 - Math.pow(1 - Math.min(1, k * 2.2), 2);
    c.save(); c.translate(f.x, f.y); c.lineCap = 'round'; c.lineJoin = 'round';
    c.globalAlpha = (1 - k) * 0.28; circle(c, 0, 0, f.r * out, '#7a5b3a');
    for (let i = 0; i < 9; i++) {
      const a = f.seed + (i * TAU) / 9 + Math.sin(i * 5) * 0.2, L = f.r * out * (0.72 + 0.26 * Math.sin(i * 3.7));
      c.beginPath(); c.moveTo(0, 0);
      for (let j = 1; j <= 5; j++) { const q = a + (j % 2 ? 0.13 : -0.13) * (1 + Math.sin(i + j) * 0.4), d = (L * j) / 5; c.lineTo(Math.cos(q) * d, Math.sin(q) * d); }
      c.globalAlpha = (1 - k) * 0.85; c.strokeStyle = '#2e2218'; c.lineWidth = 5 * (1 - k * 0.5); c.stroke();
      if (f.color !== '#6b5138') { c.strokeStyle = f.color; c.lineWidth = 2; c.stroke(); }
    }
    c.globalAlpha = 1 - Math.min(1, k * 1.5); c.strokeStyle = '#e8d3a8'; c.lineWidth = 9 * (1 - k) + 1; c.beginPath(); c.arc(0, 0, f.r * out, 0, TAU); c.stroke();
    for (let i = 0; i < 16; i++) { const a = f.seed * 2 + i * 0.393; circle(c, Math.cos(a) * f.r * out, Math.sin(a) * f.r * out - 5 * Math.sin(Math.min(1, k * 1.5) * Math.PI), 5 + (i % 3) * 2, '#d8bf92'); }
    c.restore(); c.globalAlpha = 1;
  }

  // --------------------------------------------------------- wave preview
  function drawPreview(c) {
    const wave = G.next; if (!wave) return;
    const boxes = [];
    G.paths.forEach((p, pi) => {
      const a = TD.entryOf(p);
      if (!p.air && !wave.roads.includes(pi)) { // road not open yet
        c.font = '600 12px system-ui,sans-serif'; c.textAlign = 'center';
        const txt = 'Opens night ' + p.opens, tw = c.measureText(txt).width + 18;
        rr(c, a.x - tw / 2, a.y - 12, tw, 24, 8, 'rgba(22,26,40,0.7)'); c.fillStyle = '#c9c4b0'; c.fillText(txt, a.x, a.y + 4);
        return;
      }
      if (!p.air && wave.roads.includes(pi)) { // road under attack tonight: marching dashes toward the keep
        c.setLineDash([10, 16]); c.lineDashOffset = -G.time * 40; c.lineWidth = 4; c.lineCap = 'round';
        c.strokeStyle = 'rgba(255,107,90,' + (0.55 + Math.sin(G.time * 4) * 0.2) + ')';
        c.beginPath(); for (let i = 0; i < p.pts.length; i += 4) c.lineTo(p.pts[i].x, p.pts[i].y); c.stroke(); c.setLineDash([]);
      }
      const counts = {};
      wave.groups.forEach(g => { if (g.path === pi) counts[g.type] = (counts[g.type] || 0) + g.count; });
      const types = Object.keys(counts); if (!types.length) return;
      if (p.air) { // flight line
        const e = p.pts[p.pts.length - 1];
        c.setLineDash([6, 10]); c.lineDashOffset = -G.time * 30; c.lineWidth = 3; c.strokeStyle = 'rgba(170,130,230,0.75)';
        c.beginPath(); for (let i = 0; i < p.pts.length; i += 4) c.lineTo(p.pts[i].x, p.pts[i].y); c.lineTo(e.x, e.y); c.stroke(); c.setLineDash([]);
      }
      const fresh = wave.fresh.includes(pi), w = 22 + types.length * 62;
      let x = Math.max(14, Math.min(W - w - 14, a.x - w / 2)), y = Math.max(70, Math.min(H - 160, a.y - 62));
      for (const o of boxes) if (x < o.x + o.w + 6 && x + w + 6 > o.x && Math.abs(y - o.y) < 48) y = o.y + 50;
      boxes.push({ x, y, w });
      c.strokeStyle = 'rgba(22,26,40,0.88)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + w / 2, y + 21); c.lineTo(a.x, a.y); c.stroke();
      circle(c, a.x, a.y, 6, p.air ? '#aa82e6' : '#ff6b5a');
      rr(c, x, y, w, 42, 10, 'rgba(22,26,40,0.9)');
      if (fresh || p.air) { c.strokeStyle = p.air ? 'rgba(170,130,230,0.9)' : 'rgba(255,107,90,' + (0.6 + Math.sin(G.time * 6) * 0.4) + ')'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x, y, w, 42, 10); c.stroke(); }
      types.forEach((t, i) => {
        const def = TD.ENEMIES[t], cx = x + 26 + i * 62, sc = Math.min(1, 11 / def.r);
        c.save(); c.translate(cx, y + 21); c.scale(sc, sc); TD.drawEnemy(c, t, def.r, 0); c.restore();
        c.font = '700 14px system-ui,sans-serif'; c.textAlign = 'left'; c.fillStyle = def.boss || def.mini ? '#ff8a7a' : '#f6efdc';
        c.fillText('×' + counts[t], cx + 17, y + 26);
      });
    });
  }

  // pulsing arrows where enemies are still due to enter tonight
  function drawEntries(c) {
    const seen = {};
    for (const q of G.queue) {
      if (seen[q.path]) continue; seen[q.path] = 1;
      const p = G.paths[q.path], a = TD.entryOf(p), i = p.pts.indexOf(a), b = p.pts[Math.min(p.pts.length - 1, i + 3)];
      const ang = Math.atan2(b.y - a.y, b.x - a.x), k = 0.6 + Math.sin(G.time * 7) * 0.4;
      c.save(); c.translate(a.x, a.y - (p.air ? 16 : 0)); c.rotate(ang); c.globalAlpha = k;
      for (let j = 0; j < 2; j++) poly(c, [-14 + j * 13, -11, -1 + j * 13, 0, -14 + j * 13, 11, -9 + j * 13, 0], p.air ? '#c9a8ff' : '#ff6b5a');
      c.restore(); c.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- frame
  TD.initRender = function (cv) {
    canvas = cv; ctx = cv.getContext('2d');
    light = document.createElement('canvas'); light.width = W / 4; light.height = H / 4; lctx = light.getContext('2d');
  };

  TD.render = function () {
    const c = ctx, sc = canvas.width / W;
    c.setTransform(sc, 0, 0, sc, 0, 0);
    if (!G.map) { c.fillStyle = '#1d2233'; c.fillRect(0, 0, W, H); return; }
    const key = G.map.id + ':' + G.paths.length;
    if (bgKey !== key || G.bgDirty) { buildBg(); bgKey = key; G.bgDirty = false; }
    if (G.shake > 0) c.translate((Math.random() - 0.5) * 10 * G.shake, (Math.random() - 0.5) * 10 * G.shake);
    c.drawImage(bg, 0, 0);

    for (const z of G.zones) { c.globalAlpha = Math.min(0.5, z.t * 0.4); ell(c, z.x, z.y, z.r, z.r * 0.8, '#ff8a3c'); c.globalAlpha = Math.min(0.6, z.t * 0.5); for (let i = 0; i < 5; i++) { const a = i * 1.3 + G.time * 2; poly(c, [z.x + Math.cos(a) * z.r * 0.5 - 5, z.y + Math.sin(a) * z.r * 0.4, z.x + Math.cos(a) * z.r * 0.5, z.y + Math.sin(a) * z.r * 0.4 - 16 - Math.sin(G.time * 10 + i) * 4, z.x + Math.cos(a) * z.r * 0.5 + 5, z.y + Math.sin(a) * z.r * 0.4], '#ffe28a'); } c.globalAlpha = 1; }

    for (const f of G.fx) if (f.kind === 'quake') drawQuake(c, f);
    drawForges(c);
    drawAura(c);

    // range rings (selection / placement)
    const sel = G.selected;
    if (sel && sel.stats.range) ring(c, sel.x, sel.y, sel.stats.range, sel.stats.minRange, true);
    let ghost = null;
    if (G.placing && TD.mouse && TD.mouse.inside) {
      const ok = TD.canPlace(TD.mouse.x, TD.mouse.y, G.placing) && G.gold >= TD.costOf(G.placing);
      ghost = { x: TD.mouse.x, y: TD.mouse.y, ok };
      const b = TD.TOWERS[G.placing].base;
      if (b.range) ring(c, ghost.x, ghost.y, b.range, b.minRange, ok);
      else { c.globalAlpha = 0.3; circle(c, ghost.x, ghost.y, 30, ok ? '#fff' : '#ff6b5a'); c.globalAlpha = 1; }
    }

    // y-sorted world
    const list = [];
    for (const d of G.decor) if (d.k >= 0.55) list.push({ y: d.y, d });
    for (const t of G.towers) list.push({ y: t.y, t });
    for (const e of G.enemies) if (!e.flying) list.push({ y: e.y, e });
    list.push({ y: G.castle.y + 20, k: 1 });
    list.push({ y: G.hero.y + 8, h: 1 });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) {
      if (o.d) drawDecor(c, o.d);
      else if (o.t) {
        const t = o.t, pop = Math.min(1, (G.time - t.born) * 6);
        if (t === sel) { c.strokeStyle = '#ffd95a'; c.lineWidth = 3; c.beginPath(); c.ellipse(t.x, t.y + 6, 30, 14, 0, 0, TAU); c.stroke(); }
        if (t.ships) { drawMooring(c, t); continue; } // the ships themselves are drawn above everyone
        if (pop < 1) { c.save(); c.translate(t.x, t.y); c.scale(1, pop); c.translate(-t.x, -t.y); }
        TD.drawTower(c, t.type, t.x, t.y, t.angle, t.tiers, G.time, t.recoil, t.wind > 0 ? Math.min(1, (t.wind / t.stats.windup) * 1.6) : 0);
        if (t.turrets) drawTurrets(c, t);
        if (pop < 1) c.restore();
        if (t.frozenT > 0) { c.globalAlpha = 0.6; rr(c, t.x - 24, t.y - 58, 48, 70, 10, '#bfe6ff'); c.globalAlpha = 0.9; poly(c, [t.x - 14, t.y - 50, t.x - 8, t.y - 30, t.x - 18, t.y - 34], '#fff'); c.globalAlpha = 1; }
        if (t.buffed) { poly(c, [t.x - 5, t.y - 62, t.x, t.y - 70, t.x + 5, t.y - 62], G.hero.rallyT > 0 ? '#ffd95a' : 'rgba(255,255,255,0.8)'); }
        if (t.forge) forgeMark(c, t.x + (t.buffed ? 14 : 0), t.y - 66);
      } else if (o.e) drawEnemy(c, o.e);
      else if (o.k) { if (sel === G.castle) { c.strokeStyle = '#ffd95a'; c.lineWidth = 3; c.beginPath(); c.ellipse(G.castle.x, G.castle.y + 28, 74, 26, 0, 0, TAU); c.stroke(); } drawCastle(c); }
      else if (o.h) drawHero(c);
    }
    for (const e of G.enemies) if (e.flying) drawEnemy(c, e);
    for (const t of G.towers) if (t.ships) drawShips(c, t);
    for (const p of G.projs) drawProj(c, p);
    for (const f of G.fx) drawFx(c, f);

    if (ghost) { c.globalAlpha = ghost.ok ? 0.8 : 0.4; TD.drawTower(c, G.placing, ghost.x, ghost.y, -0.6, [0, 0], G.time, 0); c.globalAlpha = 1; }

    // night: dark overlay with pools of light
    if (G.dark > 0.02) {
      const L = lctx, th = THEMES[G.map.theme];
      L.globalCompositeOperation = 'source-over'; L.clearRect(0, 0, light.width, light.height);
      L.fillStyle = 'rgba(' + th.night + ',' + (0.42 * G.dark).toFixed(3) + ')'; L.fillRect(0, 0, light.width, light.height);
      L.globalCompositeOperation = 'destination-out';
      const hole = (x, y, r) => { const g = L.createRadialGradient(x / 4, y / 4, 0, x / 4, y / 4, r / 4); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); L.fillStyle = g; L.beginPath(); L.arc(x / 4, y / 4, r / 4, 0, TAU); L.fill(); };
      for (const t of G.towers) if (t.ships) t.ships.forEach(u => hole(u.x, u.y - 30, 105)); else hole(t.x, t.y - 10, t.def.econ ? 70 : 105);
      hole(G.castle.x, G.castle.y - 10, 210);
      if (G.hero.down <= 0) hole(G.hero.x, G.hero.y, 150);
      for (const f of G.fx) if (f.kind === 'boom') hole(f.x, f.y, f.r * 2);
      c.imageSmoothingEnabled = true; c.drawImage(light, 0, 0, W, H);
    }

    drawFestivity(c, G.map.theme);
    if (G.map.theme === 'xmas') { // snowfall
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 90; i++) {
        const x = (i * 97.3 + G.time * (12 + (i % 4) * 6) + Math.sin(G.time * 0.8 + i) * 18) % W, y = (i * 53.7 + G.time * (38 + (i % 5) * 14)) % H;
        c.beginPath(); c.arc(x, y, 1.4 + (i % 3) * 0.7, 0, TAU); c.fill();
      }
    }
    for (const f of G.floaters) {
      c.globalAlpha = Math.min(1, (1 - f.t / f.life) * 2); c.font = '800 ' + (f.big ? 13 : 15) + 'px system-ui,sans-serif'; c.textAlign = 'center';
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.strokeText(f.text, f.x, f.y); c.fillStyle = f.color; c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;

    if (G.phase === 'day') drawPreview(c); else if (G.phase === 'night') drawEntries(c);

    if (G.banner) {
      const b = G.banner, a = Math.min(1, b.t * 2, (3.2 - b.t) * 4);
      c.globalAlpha = Math.max(0, a); c.textAlign = 'center';
      rr(c, W / 2 - 300, 96, 600, 84, 14, b.boss ? 'rgba(90,16,22,0.85)' : 'rgba(22,26,40,0.8)');
      c.font = '800 34px Georgia,serif'; c.fillStyle = b.boss ? '#ffb4a8' : '#f6efdc'; c.fillText(b.text, W / 2, 138);
      c.font = '500 16px system-ui,sans-serif'; c.fillStyle = '#d5cdb8'; c.fillText(b.sub, W / 2, 164);
      c.globalAlpha = 1;
    }
  };

  function ring(c, x, y, r, min, ok) {
    c.fillStyle = ok ? 'rgba(255,255,255,0.10)' : 'rgba(255,90,90,0.14)'; c.beginPath(); c.arc(x, y, r, 0, TAU); if (min) c.arc(x, y, min, 0, TAU, true); c.fill();
    c.strokeStyle = ok ? 'rgba(255,255,255,0.7)' : 'rgba(255,90,90,0.8)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  }
})();
