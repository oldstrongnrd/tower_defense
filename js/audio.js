// Nightwatch — tiny WebAudio synth for sound effects (no asset files).
(function () {
  const TD = window.TD;
  let ac = null, master = null;
  const last = {};
  TD.muted = false;

  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.35;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone(freq, dur, type, vol, slide, delay) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, cutoff) {
    const a = ctx(); if (!a) return;
    const n = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 900;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  const SFX = {
    arrow: () => tone(880, 0.06, 'triangle', 0.08, 0.5),
    shuriken: () => tone(1500, 0.04, 'square', 0.04, 0.6),
    bolt: () => tone(520, 0.14, 'sawtooth', 0.06, 1.8),
    zap: () => { tone(1200, 0.08, 'square', 0.05, 0.3); noise(0.06, 0.08, 4000); },
    shell: () => { tone(160, 0.14, 'square', 0.1, 0.4); noise(0.1, 0.15, 1200); },
    rock: () => tone(220, 0.25, 'triangle', 0.1, 0.5),
    bomb: () => tone(900, 0.32, 'sine', 0.06, 0.35),
    boom: () => { noise(0.35, 0.4, 600); tone(90, 0.3, 'sine', 0.25, 0.4); },
    smash: () => { noise(0.5, 0.45, 260); tone(70, 0.45, 'sine', 0.4, 0.45); tone(140, 0.08, 'square', 0.12, 0.4); },
    blizzard: () => { noise(0.7, 0.3, 5000); tone(1400, 0.5, 'sine', 0.08, 0.3); },
    roar: () => { tone(130, 0.6, 'sawtooth', 0.18, 0.5); noise(0.5, 0.25, 700); },
    breath: () => noise(0.22, 0.14, 1100),
    slash: () => noise(0.08, 0.14, 3000),
    coin: () => { tone(1320, 0.07, 'square', 0.05); tone(1760, 0.12, 'square', 0.05, 1, 0.06); },
    forge: () => { tone(1250, 0.18, 'triangle', 0.1, 0.96); tone(1870, 0.12, 'sine', 0.06, 0.96); },
    build: () => { tone(300, 0.08, 'square', 0.09); tone(450, 0.12, 'square', 0.09, 1, 0.07); },
    upgrade: () => { tone(520, 0.08, 'triangle', 0.12); tone(780, 0.08, 'triangle', 0.12, 1, 0.08); tone(1040, 0.16, 'triangle', 0.12, 1, 0.16); },
    sell: () => tone(500, 0.15, 'triangle', 0.1, 0.5),
    deny: () => tone(140, 0.12, 'square', 0.08),
    click: () => tone(700, 0.03, 'square', 0.05),
    leak: () => { tone(200, 0.3, 'sawtooth', 0.15, 0.4); },
    horn: () => { tone(196, 0.7, 'sawtooth', 0.12); tone(147, 0.9, 'sawtooth', 0.1, 1, 0.1); },
    dawn: () => { tone(523, 0.2, 'triangle', 0.1); tone(659, 0.2, 'triangle', 0.1, 1, 0.15); tone(784, 0.4, 'triangle', 0.1, 1, 0.3); },
    boss: () => { tone(80, 1.2, 'sawtooth', 0.2, 0.7); noise(0.8, 0.2, 300); },
    rally: () => { tone(392, 0.15, 'square', 0.1); tone(523, 0.15, 'square', 0.1, 1, 0.12); tone(659, 0.3, 'square', 0.1, 1, 0.24); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, 1, i * 0.16)),
    finale: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, 1, i * 0.18)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sawtooth', 0.1, 1, i * 0.2)),
  };

  TD.sfx = function (name) {
    if (TD.muted || TD.silent) return;
    const now = performance.now();
    if (last[name] && now - last[name] < 45) return; // rate limit
    last[name] = now;
    try { SFX[name] && SFX[name](); } catch (e) { /* audio is optional */ }
  };
})();
