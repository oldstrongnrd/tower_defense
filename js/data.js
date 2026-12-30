// Nightwatch — game data: towers, enemies, maps, perks, wave generator.
(function () {
  const TD = (window.TD = {});
  TD.W = 1280;
  TD.H = 720;

  TD.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // ---------------------------------------------------------------- towers
  // base stats: dmg, range, rate (seconds between shots), type (phys|magic|explosive)
  // Each tower has two upgrade paths of three tiers. Only one path may reach tier 3.
  TD.TOWERS = {
    archer: {
      name: 'Archer Tower', cost: 70, key: '1',
      desc: 'Cheap, fast arrows. Hits flyers. Weak against armour.',
      base: { dmg: 8, range: 150, rate: 0.45, type: 'phys', air: true, proj: 'arrow', pierce: 1, shots: 1, ap: 0 },
      paths: [
        { name: 'Marksman', ups: [
          { name: 'Longbow', cost: 60, desc: '+35 range, +4 damage', fn: s => { s.range += 35; s.dmg += 4; } },
          { name: 'Bodkin Arrows', cost: 150, desc: 'Arrows pierce 3 enemies and punch through armour', fn: s => { s.pierce = 3; s.ap = 0.7; s.dmg += 4; } },
          { name: 'Ballista', cost: 460, desc: 'Huge bolts: 70 damage, pierce 6, ignore armour', fn: s => { s.dmg = 70; s.pierce = 6; s.ap = 1; s.rate *= 1.5; s.range += 30; s.big = true; } },
        ] },
        { name: 'Ranger', ups: [
          { name: 'Quick Draw', cost: 35, desc: 'Shoots 35% faster', fn: s => { s.rate *= 0.65; } },
          { name: 'Eagle Eye', cost: 110, desc: 'Sees cloaked enemies, +25 range', fn: s => { s.detect = true; s.range += 25; } },
          { name: 'Arrow Storm', cost: 420, desc: 'Fires at 3 targets at once, even faster', fn: s => { s.shots = 3; s.rate *= 0.75; s.dmg += 3; } },
        ] },
      ],
    },
    wizard: {
      name: 'Elemental Wizard', cost: 110, key: '2',
      desc: 'Magic ignores armour and splashes. Hits flyers.',
      base: { dmg: 14, range: 130, rate: 0.8, type: 'magic', air: true, proj: 'bolt', splash: 30 },
      paths: [
        { name: 'Pyromancer', ups: [
          { name: 'Fireball', cost: 110, desc: 'Bigger blast, +8 damage', fn: s => { s.splash = 55; s.dmg += 8; s.fire = true; } },
          { name: 'Scorch', cost: 190, desc: 'Sets enemies on fire for 3s', fn: s => { s.burn = 9; s.burnT = 3; } },
          { name: 'Meteor', cost: 540, desc: 'Massive blast: 75 damage, heavy burn', fn: s => { s.dmg = 75; s.splash = 90; s.burn = 22; s.rate *= 1.15; s.meteor = true; } },
        ] },
        { name: 'Stormcaller', ups: [
          { name: 'Quick Cast', cost: 45, desc: 'Casts 30% faster, and hits chill enemies, slowing them 35%', fn: s => { s.rate *= 0.7; s.slow = 0.35; s.slowT = 1.6; s.frost = true; } },
          { name: 'Chain Lightning', cost: 210, desc: 'Each bolt arcs to 3 more enemies', fn: s => { s.chain = 3; s.dmg += 4; } },
          { name: 'Tempest', cost: 520, desc: 'Arcs to 7 enemies and gusts them backwards', fn: s => { s.chain = 7; s.push = 26; s.dmg += 10; s.rate *= 0.85; } },
        ] },
      ],
    },
    ninja: {
      name: 'Shadow Ninja', cost: 120, key: '3',
      desc: 'Rapid shuriken with critical hits. Always sees cloaked enemies.',
      base: { dmg: 16, range: 115, rate: 0.5, type: 'phys', air: true, proj: 'shuriken', detect: true, crit: 0.15, critMul: 3, shots: 1, ap: 0.2 },
      paths: [
        { name: 'Assassin', ups: [
          { name: 'Honed Blades', cost: 100, desc: '+9 damage, better against armour', fn: s => { s.dmg += 9; s.ap = 0.5; } },
          { name: 'Deadly Precision', cost: 210, desc: '30% crit chance for 4x damage', fn: s => { s.crit = 0.3; s.critMul = 4; } },
          { name: 'Shadow Strike', cost: 560, desc: 'Executes enemies below 18% health; double damage to bosses', fn: s => { s.execute = 0.18; s.bossMul = 2; s.dmg += 10; } },
        ] },
        { name: 'Trickster', ups: [
          { name: 'Twin Shuriken', cost: 130, desc: 'Throws two shuriken at once', fn: s => { s.shots = 2; } },
          { name: 'Venom', cost: 180, desc: 'Poisons and slows targets', fn: s => { s.poison = 12; s.poisonT = 4; s.slow = 0.2; s.slowT = 1; } },
          { name: 'Shadow Clones', cost: 520, desc: 'Four shuriken, longer range', fn: s => { s.shots = 4; s.range += 30; s.poison = 20; } },
        ] },
      ],
    },
    cannon: {
      name: 'Crystal Cannon', cost: 160, key: '4',
      desc: 'Explosive shards shatter armour and hit groups. Cannot hit flyers.',
      base: { dmg: 45, range: 140, rate: 1.8, type: 'explosive', air: false, proj: 'shell', splash: 50 },
      paths: [
        { name: 'Shatter', ups: [
          { name: 'Heavy Shards', cost: 140, desc: '+22 damage, wider blast', fn: s => { s.dmg += 22; s.splash = 68; } },
          { name: 'Concussion', cost: 260, desc: 'Blasts stun enemies briefly', fn: s => { s.stun = 0.6; s.dmg += 15; } },
          { name: 'Crystal Nova', cost: 720, desc: '225 damage in a huge radius', fn: s => { s.dmg = 225; s.splash = 100; s.stun = 0.9; s.nova = true; } },
        ] },
        { name: 'Battery', ups: [
          { name: 'Rapid Loader', cost: 130, desc: 'Fires 25% faster', fn: s => { s.rate *= 0.75; } },
          { name: 'Flak Shards', cost: 200, desc: 'Can now hit flying enemies, +20 range', fn: s => { s.air = true; s.range += 20; } },
          { name: 'Twin Barrels', cost: 620, desc: 'Fires twice as fast, +15 damage', fn: s => { s.rate *= 0.5; s.dmg += 15; s.twin = true; } },
        ] },
      ],
    },
    catapult: {
      name: 'Catapult', cost: 220, key: '5',
      desc: 'Lobs boulders across the map. Slow, ground only, cannot hit close targets.',
      base: { dmg: 55, range: 270, minRange: 80, rate: 3, type: 'explosive', air: false, proj: 'rock', splash: 62, rocks: 1 },
      paths: [
        { name: 'Firebrand', ups: [
          { name: 'Flaming Shot', cost: 160, desc: 'Boulders set enemies ablaze', fn: s => { s.burn = 12; s.burnT = 3; s.fire = true; } },
          { name: 'Wildfire', cost: 320, desc: 'Leaves a burning patch on the road', fn: s => { s.zone = 4; s.burn = 16; } },
          { name: 'Inferno', cost: 820, desc: '220 damage and a vast firestorm', fn: s => { s.dmg = 220; s.splash = 95; s.zone = 6; s.burn = 30; } },
        ] },
        { name: 'Siege', ups: [
          { name: 'Counterweight', cost: 120, desc: '+70 range, +15 damage', fn: s => { s.range += 70; s.dmg += 15; } },
          { name: 'Cluster Shot', cost: 300, desc: 'Hurls 3 boulders at once', fn: s => { s.rocks = 3; } },
          { name: 'Bombardment', cost: 760, desc: '5 boulders, reloads much faster', fn: s => { s.rocks = 5; s.rate *= 0.6; } },
        ] },
      ],
    },
    farm: {
      name: 'Farm', cost: 100, key: '6', econ: true,
      desc: 'Pays gold every dawn. Each farm costs more than the last.',
      base: { income: 25, interest: 0, cap: 0, range: 0 },
      paths: [
        { name: 'Harvest', ups: [
          { name: 'Plough', cost: 80, desc: '+15 gold each dawn', fn: s => { s.income += 15; } },
          { name: 'Windmill', cost: 170, desc: '+30 gold each dawn', fn: s => { s.income += 30; s.mill = true; } },
          { name: 'Market', cost: 380, desc: '+60 gold each dawn', fn: s => { s.income += 60; s.market = true; } },
        ] },
        { name: 'Treasury', ups: [
          { name: 'Strongbox', cost: 110, desc: 'Earn 5% interest on your gold at dawn (max 30)', fn: s => { s.interest = 0.05; s.cap = 30; } },
          { name: 'Counting House', cost: 240, desc: 'Interest 8%, max 80', fn: s => { s.interest = 0.08; s.cap = 80; } },
          { name: 'Royal Bank', cost: 480, desc: 'Interest 10%, max 200', fn: s => { s.interest = 0.1; s.cap = 200; } },
        ] },
      ],
    },
    // The workshop does not shoot. It builds small turrets on open ground inside its range (shown as
    // its range ring); the t* stats are the turrets'. Turrets are rebuilt if a tower is placed on them.
    builder: {
      name: 'Builder', cost: 150, key: '7',
      desc: 'Builds support turrets on open ground around it. Turrets hit flyers.',
      base: { dmg: 0, range: 105, turrets: 2, buildT: 8, tDmg: 6, tRange: 115, tRate: 0.55, tAp: 0, tSplash: 0, air: true },
      paths: [
        { name: 'Foreman', ups: [
          { name: 'Extra Hands', cost: 110, desc: 'Builds a 3rd turret', fn: s => { s.turrets = 3; } },
          { name: 'Bigger Site', cost: 230, desc: '4 turrets, +35 build range', fn: s => { s.turrets = 4; s.range += 35; } },
          { name: 'Grand Works', cost: 560, desc: '6 turrets, built twice as fast', fn: s => { s.turrets = 6; s.buildT *= 0.5; } },
        ] },
        { name: 'Engineer', ups: [
          { name: 'Sharp Bolts', cost: 100, desc: 'Turrets: +5 damage, +20 range', fn: s => { s.tDmg += 5; s.tRange += 20; } },
          { name: 'Repeaters', cost: 210, desc: 'Turrets fire 40% faster and pierce armour', fn: s => { s.tRate *= 0.6; s.tAp = 0.6; } },
          { name: 'Siege Turrets', cost: 580, desc: 'Turrets fire explosive bolts that hit groups', fn: s => { s.tSplash = 42; s.tDmg += 14; } },
        ] },
      ],
    },
    // A strongman, not a shooter: he winds up, punches the ground, and everything standing inside his
    // range is hit at once. windup is seconds from raising his fist to landing it (part of rate).
    shaker: {
      name: 'Earth Shaker', cost: 180, key: '8', noAim: true,
      desc: 'So strong that his fist shakes the earth, hurting every ground enemy around him, even cloaked ones. Short reach. Cannot hit flyers.',
      base: { dmg: 34, range: 95, rate: 2.2, windup: 0.4, type: 'explosive', air: false },
      paths: [
        { name: 'Titan', ups: [
          { name: 'Stone Fists', cost: 140, desc: '+22 damage', fn: s => { s.dmg += 22; } },
          { name: 'Aftershock', cost: 280, desc: 'A second tremor follows each smash for 60% damage', fn: s => { s.after = 0.6; } },
          { name: 'World Breaker', cost: 740, desc: '200 damage, and the shock throws enemies backwards', fn: s => { s.dmg = 200; s.push = 18; s.huge = true; } },
        ] },
        { name: 'Tremor', ups: [
          { name: 'Wide Stance', cost: 120, desc: '+25 range', fn: s => { s.range += 25; } },
          { name: 'Cracked Earth', cost: 220, desc: 'Broken ground slows enemies 35% for 1.8s', fn: s => { s.slow = 0.35; s.slowT = 1.8; } },
          { name: 'Earthquake', cost: 640, desc: 'Stuns everything he hits, +20 range, smashes 30% faster', fn: s => { s.stun = 0.7; s.range += 20; s.rate *= 0.7; s.dmg += 14; s.huge = true; } },
        ] },
      ],
    },
    // Does not fight. Towers and the hero are stronger while they stand inside his range, and only then.
    // atk: flat damage per attack (towers that fire several shots at once share it between the shots);
    // speed: attack rate multiplier; hero*: what the hero gets. Several smiths do not add up: the best counts.
    smith: {
      name: 'Blacksmith', cost: 240, key: '9', noAim: true,
      desc: 'Does not fight. Towers inside his circle get +10 attack and your hero gets +10 health. Step outside and it wears off. Two blacksmiths do not add up.',
      base: { dmg: 0, range: 110, atk: 10, speed: 1, heroHp: 10, heroAtk: 0, guard: 0, mend: false },
      paths: [
        { name: 'Weaponsmith', ups: [
          { name: 'Sharp Steel', cost: 180, desc: 'Towers get +13 attack', fn: s => { s.atk = 13; } },
          { name: 'Big Bellows', cost: 380, desc: 'Towers get +16 attack, and the circle is wider (+30)', fn: s => { s.atk = 16; s.range += 30; } },
          { name: 'Master Forge', cost: 900, desc: 'Towers get +20 attack and fire 10% faster', fn: s => { s.atk = 20; s.speed = 1.1; } },
        ] },
        { name: 'Armourer', ups: [
          { name: 'Chainmail', cost: 80, desc: 'Hero gets +50 health', fn: s => { s.heroHp = 50; } },
          { name: "Hero's Blade", cost: 190, desc: 'Hero also gets +10 attack', fn: s => { s.heroAtk = 10; } },
          { name: 'Dragon Plate', cost: 480, desc: 'Hero gets +120 health and +25 attack, takes 40% less damage and heals even while fighting', fn: s => { s.heroHp = 120; s.heroAtk = 25; s.guard = 0.4; s.mend = true; } },
        ] },
      ],
    },
    // An airship. It has no footprint on the ground, so it may be moored anywhere, even over a road. range is
    // how far from its mooring it may fly; fly is its speed in pixels per second. It drops bombs straight down.
    sky: {
      name: 'Sky Ship', cost: 200, key: '0',
      desc: 'A flying tower! Sails out over enemies in its circle and drops bombs on them. Hits flyers. Can be placed over a road, and Krampus cannot freeze it.',
      base: { dmg: 28, range: 165, rate: 1.2, type: 'explosive', air: true, splash: 44, fly: 120, bombs: 1, ships: 1 },
      paths: [
        { name: 'Bombardier', ups: [
          { name: 'Big Bombs', cost: 130, desc: '+14 damage, wider blast', fn: s => { s.dmg += 14; s.splash = 58; } },
          { name: 'Fire Bombs', cost: 260, desc: 'Bombs set enemies ablaze and leave burning ground', fn: s => { s.burn = 10; s.burnT = 3; s.zone = 3; s.fire = true; } },
          { name: 'Carpet Bomber', cost: 720, desc: 'Drops 3 bombs along the road at once, 60 damage each', fn: s => { s.bombs = 3; s.dmg = 60; } },
        ] },
        { name: 'Captain', ups: [
          { name: 'Swift Sails', cost: 110, desc: 'Flies 50% faster and 45 further', fn: s => { s.fly *= 1.5; s.range += 45; } },
          { name: "Crow's Nest", cost: 190, desc: 'Sees cloaked enemies, bombs 25% faster', fn: s => { s.detect = true; s.rate *= 0.75; } },
          { name: 'Sky Fleet', cost: 640, desc: 'Two more ships join, each hunting its own target. +10 damage', fn: s => { s.ships = 3; s.dmg += 10; } },
        ] },
      ],
    },
  };
  TD.BUILD_ORDER = ['archer', 'wizard', 'ninja', 'cannon', 'catapult', 'farm', 'builder', 'shaker', 'smith', 'sky'];

  // The castle is upgraded like a tower (both paths can be maxed).
  TD.CASTLE = {
    name: 'The Keep', castle: true,
    desc: 'Your castle. If it falls, the realm is lost.',
    base: { dmg: 0, range: 0, rate: 0.55, type: 'phys', air: true, proj: 'arrow', pierce: 1, shots: 1, ap: 0.3, detect: true,
      heroDmg: 1, heroHp: 0, aura: 150, auraBuff: 0.15, rallyCd: 30, sweep: 2 },
    paths: [
      { name: 'Garrison', ups: [
        { name: 'Watch Archers', cost: 150, desc: 'The keep shoots arrows at anything nearby', fn: s => { s.dmg = 11; s.range = 190; } },
        { name: 'Reinforced Walls', cost: 260, desc: '+8 castle health, repaired now', fn: s => { s.walls = 8; } },
        { name: 'Royal Ballistae', cost: 620, desc: 'Heavy piercing bolts with long reach', fn: s => { s.dmg = 48; s.range = 250; s.pierce = 4; s.ap = 1; s.big = true; s.shots = 2; } },
      ] },
      { name: 'Champion', ups: [
        { name: "Squire's Training", cost: 120, desc: 'Hero deals +60% damage and gains 60 health', fn: s => { s.heroDmg += 0.6; s.heroHp += 60; } },
        { name: 'Banner of Valor', cost: 230, desc: 'Hero aura is wider and buffs towers by 25%', fn: s => { s.aura = 190; s.auraBuff = 0.25; } },
        { name: 'Living Legend', cost: 560, desc: 'Hero damage doubled, attacks hit more enemies, special move recharges twice as fast', fn: s => { s.heroDmg += 1.4; s.sweep = 5; s.rallyCd = 15; s.heroHp += 80; } },
      ] },
    ],
  };

  // Heroes. The player picks one before each realm. Every hero has the same aura, reveals cloaked enemies and
  // gains from the Champion upgrades and the Blacksmith; what differs is how they fight and their special (Q).
  // attack: melee | arrow | frost | fire. hits: enemies struck per attack, before and after Living Legend
  // (for frost, the blast radius). special.cd: seconds to recharge, halved by Living Legend.
  TD.HEROES = {
    knight: { name: 'Knight', attack: 'melee', hp: 160, dmg: 12, range: 64, rate: 0.5, speed: 195, hits: [2, 5],
      desc: 'A brave all-rounder who makes your towers better.',
      special: { name: 'Rally', cd: 30, dur: 6, desc: 'Towers near him fire 50% faster for 6 seconds.' } },
    ranger: { name: 'Ranger', attack: 'arrow', hp: 100, dmg: 14, range: 175, rate: 0.55, speed: 210, hits: [1, 3],
      desc: 'Shoots from far away, but is easily hurt.',
      special: { name: 'Arrow Storm', cd: 26, dur: 3, r: 200, desc: 'Arrows rain on every enemy around her for 3 seconds.' } },
    frost: { name: 'Frost Mage', attack: 'frost', hp: 110, dmg: 13, range: 145, rate: 0.9, speed: 190, hits: [38, 62], slow: 0.35, slowT: 1.6,
      desc: 'Ice blasts hit groups and slow them down.',
      special: { name: 'Blizzard', cd: 30, r: 190, stun: 2.5, desc: 'Freezes every enemy around him for 2.5 seconds.' } },
    viking: { name: 'Viking', attack: 'melee', hp: 260, dmg: 18, range: 72, rate: 0.85, speed: 165, hits: [3, 6],
      desc: 'Very tough, with a huge axe. A bit slow.',
      special: { name: 'Berserk', cd: 28, dur: 6, desc: 'Attacks twice as fast, runs faster and takes half damage for 6 seconds.' } },
    dragon: { name: 'Dragon Rider', attack: 'fire', hp: 130, dmg: 8, range: 105, rate: 0.6, speed: 230, hits: [3, 6], burn: 4, burnT: 2,
      desc: 'The fastest hero. Breathes fire that keeps burning.',
      special: { name: 'Dragonfire', cd: 26, dur: 5, dps: 16, desc: 'Sets the ground under nearby enemies ablaze for 5 seconds.' } },
  };

  // --------------------------------------------------------------- enemies
  TD.ENEMIES = {
    goblin: { name: 'Goblin', hp: 28, speed: 52, gold: 5, cost: 1, leak: 1, r: 9, gap: 0.7, tip: 'Basic raider.' },
    scout: { name: 'Scout', hp: 20, speed: 105, gold: 5, cost: 1.2, leak: 1, r: 8, gap: 0.45, tip: 'Very fast. Slows and rapid fire stop them.' },
    orc: { name: 'Armoured Orc', hp: 110, speed: 36, gold: 14, cost: 3.2, leak: 2, r: 12, gap: 1.2, armor: 6, melee: 4, tip: 'Armour shrugs off arrows. Use magic or explosives.' },
    wyvern: { name: 'Wyvern', hp: 40, speed: 42, gold: 12, cost: 3.2, leak: 1, r: 11, gap: 0.9, flying: true, tip: 'Flies along the purple line. Archers, wizards and ninjas can hit it; cannons and catapults cannot.' },
    shaman: { name: 'Shaman', hp: 70, speed: 44, gold: 16, cost: 3.5, leak: 2, r: 10, gap: 1.8, ward: 0.6, heal: true, tip: 'Heals other enemies nearby and resists magic.' },
    wraith: { name: 'Wraith', hp: 60, speed: 60, gold: 14, cost: 3, leak: 2, r: 10, gap: 1.0, cloak: true, tip: 'Cloaked. Only ninjas, Eagle Eye archers, the keep and your hero can reveal it.' },
    ogre: { name: 'Ogre', hp: 380, speed: 28, gold: 30, cost: 8, leak: 4, r: 17, gap: 2.4, melee: 8, split: ['goblin', 3], tip: 'Huge. Goblins tumble out when it falls.' },
    demon: { name: 'Demon Lord', hp: 750, speed: 26, gold: 120, cost: 30, leak: 6, r: 20, gap: 4, melee: 12, haste: true, mini: true, tip: 'Mini-boss. Speeds up enemies around it.', hint: 'He speeds up every enemy around him' },
    // Mini-bosses. Each has one trick and one answer to it; hint is the banner line that warns the player.
    king: { name: 'Goblin King', hp: 480, speed: 27, gold: 110, cost: 30, leak: 6, r: 17, gap: 4, melee: 8, summon: ['goblin', 2], mini: true, tip: 'Mini-boss. Keeps calling goblins to his side. Splash damage clears them.', hint: 'He keeps calling more goblins. Bring splash damage' },
    golem: { name: 'Stone Golem', hp: 620, speed: 21, gold: 130, cost: 30, leak: 6, r: 22, gap: 4, armor: 8, melee: 14, steady: true, mini: true, tip: 'Mini-boss. Rock-hard armour, and cannot be slowed, stunned or pushed. Use magic or explosives.', hint: 'Nothing slows or stuns it. Bring magic or explosives' },
    griffin: { name: 'Storm Griffin', hp: 270, speed: 25, gold: 130, cost: 30, leak: 5, r: 19, gap: 4, flying: true, dive: true, mini: true, tip: 'Mini-boss. Flies, and swoops forward in sudden bursts. Needs towers that hit flyers.', hint: 'It flies and swoops. Bring towers that hit flyers' },
    phantom: { name: 'Phantom', hp: 480, speed: 32, gold: 130, cost: 30, leak: 6, r: 17, gap: 4, cloak: true, shroud: true, mini: true, tip: 'Mini-boss. Cloaked, and hides every enemy near it. Send your hero, ninjas or Eagle Eye archers.', hint: 'It hides enemies near it. Send your hero to reveal them' },
    troll: { name: 'Cave Troll', hp: 680, speed: 25, gold: 130, cost: 30, leak: 6, r: 21, gap: 4, melee: 14, regen: 0.02, mini: true, tip: 'Mini-boss. Heals itself all the time, unless it is burning or poisoned.', hint: 'It heals itself. Fire and poison stop that' },
    spiderling: { name: 'Spiderling', hp: 14, speed: 95, gold: 1, cost: 0.4, leak: 1, r: 6, gap: 0.25, tip: 'Tiny, fast, numerous.' },
    robot: { name: 'Giant Robot', hp: 950, speed: 20, gold: 300, cost: 60, leak: 99, r: 28, armor: 5, melee: 16, boss: true, tip: 'Boss. Heavily armoured.' },
    dragon: { name: 'Mountain Dragon', hp: 800, speed: 27, gold: 350, cost: 60, leak: 99, r: 30, flying: true, boss: true, tip: 'Boss. Flies over everything.' },
    lich: { name: 'Dungeon Lich', hp: 800, speed: 24, gold: 400, cost: 60, leak: 99, r: 24, ward: 0.4, teleport: true, boss: true, tip: 'Boss. Blinks forward and raises minions.' },
    krampus: { name: 'Krampus', hp: 1150, speed: 22, gold: 500, cost: 60, leak: 99, r: 28, melee: 16, freeze: true, boss: true, tip: 'Boss. Freezes nearby towers solid.' },
    // Holiday bosses. rewind: once, below this share of health, he turns back time: he returns down the road and heals.
    // hop: distance leapt along the road.
    fathertime: { name: 'Father Time', hp: 850, speed: 22, gold: 350, cost: 60, leak: 99, r: 27, melee: 10, haste: true, rewind: 0.4, boss: true, intro: 'He hurries his army along, and can turn back time once', tip: 'Boss. Speeds up his army and turns back time once.' },
    bunny: { name: 'Big Bad Bunny', hp: 850, speed: 17, gold: 350, cost: 60, leak: 99, r: 28, melee: 12, hop: 55, summon: ['scout', 1], boss: true, intro: 'It leaps down the road and lays eggs that hatch into Scouts', tip: 'Boss. Leaps forward and lays eggs that hatch into Scouts.' },
    pumpkin: { name: 'Pumpkin King', hp: 950, speed: 21, gold: 400, cost: 60, leak: 99, r: 29, melee: 14, summon: ['wraith', 1], boss: true, intro: 'He calls cloaked ghosts out of the ground', tip: 'Boss. Calls cloaked Wraiths out of the ground.' },
    queen: { name: 'Spider Queen', hp: 1700, speed: 22, gold: 500, cost: 60, leak: 99, r: 30, brood: true, melee: 16, split: ['spiderling', 26], boss: true, tip: 'Final boss. Bursts into a swarm.' },
  };

  // ------------------------------------------------------------------ maps
  // paths: ground roads, in the order they open (see TD.roadOpens). A realm starts with all but its
  // last road, which opens halfway through. An endless realm starts with one road and opens another
  // every 5 nights; it has no final night, and the best night reached is kept as a high score.
  // air: flight lines that flying enemies take instead of the roads.
  TD.MAPS = [
    {
      // Gentle introduction: a single road, no flyers, and a lone Demon Lord to finish.
      id: 6, name: "Shepherd's Lane", desc: 'One road and a handful of goblins. Learn the ropes here.', theme: 'meadow',
      nights: 6, gold: 300, income: 70, pace: 0.9, lives: 20, budget: 6, hp: 1, boss: 'demon', minis: [],
      unlock: [['goblin', 1], ['scout', 3], ['orc', 4]],
      castle: { x: 1040, y: 400 },
      paths: [
        [[-40, 200], [220, 200], [340, 330], [240, 470], [420, 580], [640, 520], [700, 340], [860, 260], [960, 330], [975, 395]],
      ],
      air: [],
    },
    {
      id: 1, name: 'Greenfield', desc: 'Quiet farmland, until a second road opens behind you.', theme: 'meadow',
      nights: 10, gold: 300, income: 70, pace: 0.9, lives: 20, budget: 8, hp: 1.2, boss: 'robot', minis: [5, 8], miniPool: ['king', 'demon'],
      unlock: [['goblin', 1], ['scout', 3], ['orc', 4], ['wyvern', 7], ['ogre', 9]],
      castle: { x: 800, y: 380 },
      paths: [
        [[-40, 190], [230, 185], [350, 300], [250, 440], [400, 570], [620, 540], [700, 430], [735, 388]],
        [[1320, 150], [1100, 165], [1000, 300], [1095, 470], [950, 550], [850, 445]],
      ],
      air: [[[-60, 660], [330, 620], [600, 380], [740, 372]]],
    },
    {
      id: 2, name: 'Mountain Pass', desc: 'Two mountain trails, then a third over the summit.', theme: 'mountain',
      nights: 12, gold: 360, income: 85, pace: 0.85, lives: 20, budget: 5.2, hp: 1.4, boss: 'dragon', minis: [5, 8, 10], miniPool: ['golem', 'griffin', 'demon'],
      unlock: [['goblin', 1], ['scout', 2], ['orc', 3], ['wyvern', 4], ['shaman', 6], ['ogre', 7], ['wraith', 8]],
      castle: { x: 640, y: 400 },
      paths: [
        [[-40, 150], [240, 160], [380, 280], [320, 430], [470, 510], [570, 415]],
        [[1320, 560], [1060, 560], [940, 430], [1000, 280], [850, 200], [730, 290], [700, 365]],
        [[640, -40], [650, 60], [520, 110], [450, 200], [560, 250], [545, 320], [578, 372]],
      ],
      air: [[[1340, 60], [1100, 330], [880, 520], [700, 420]], [[-60, 680], [200, 560], [420, 300], [590, 392]]],
    },
    {
      id: 3, name: 'Dark Dungeon', desc: 'The keep sits at the heart of the maze. Four ways in.', theme: 'dungeon',
      nights: 12, gold: 480, income: 110, pace: 0.85, lives: 20, budget: 7, hp: 1.3, boss: 'lich', minis: [4, 8, 10], miniPool: ['demon', 'phantom', 'troll'],
      unlock: [['goblin', 1], ['orc', 2], ['scout', 4], ['wraith', 5], ['wyvern', 6], ['shaman', 7], ['ogre', 8]],
      castle: { x: 640, y: 350 },
      paths: [
        [[-40, 130], [240, 130], [260, 400], [430, 570], [640, 560], [640, 410]],
        [[1320, 580], [1040, 580], [1020, 300], [850, 140], [640, 150], [640, 290]],
        [[330, -40], [340, 90], [480, 110], [430, 230], [520, 250], [575, 345]],
        [[960, 760], [950, 640], [800, 620], [880, 500], [760, 470], [705, 362]],
      ],
      air: [[[-60, 640], [200, 300], [420, 200], [590, 340]], [[1340, 80], [1100, 420], [860, 500], [690, 360]]],
    },
    {
      id: 4, name: 'Castle Siege', desc: 'Four roads from the first night, then a fifth. One last stand.', theme: 'siege',
      nights: 15, gold: 560, income: 140, pace: 0.75, lives: 20, budget: 5.4, hp: 1.4, boss: 'queen', minis: [4, 6, 9, 11, 13], miniPool: ['king', 'golem', 'griffin', 'troll', 'phantom'],
      unlock: [['goblin', 1], ['scout', 1], ['orc', 2], ['wyvern', 3], ['wraith', 4], ['shaman', 5], ['ogre', 6], ['spiderling', 8]],
      castle: { x: 640, y: 370 },
      paths: [
        [[-40, 360], [200, 350], [330, 260], [460, 330], [575, 372]],
        [[1320, 380], [1080, 390], [950, 480], [820, 400], [705, 378]],
        [[650, -40], [660, 100], [790, 150], [860, 250], [760, 290], [710, 330]],
        [[700, 760], [690, 650], [560, 620], [460, 545], [540, 455], [605, 428]],
        [[100, -40], [120, 120], [300, 150], [430, 190], [570, 335]],
      ],
      air: [[[1340, 40], [1050, 200], [900, 450], [700, 390]], [[-60, 700], [220, 540], [380, 280], [590, 360]], [[1340, 700], [1000, 620], [760, 520], [680, 410]]],
    },
    {
      id: 5, name: 'Winterfest', desc: 'Endless. A new road every 5 nights. How long can you hold?', theme: 'xmas', bonus: true, holiday: true, endless: true,
      nights: Infinity, gold: 320, income: 80, pace: 0.85, lives: 20, budget: 6, hp: 1.35, boss: 'krampus', minis: [], miniPool: ['king', 'golem', 'demon', 'griffin', 'troll', 'phantom'],
      unlock: [['goblin', 1], ['scout', 2], ['orc', 3], ['wyvern', 6], ['wraith', 8], ['shaman', 10], ['ogre', 12], ['spiderling', 14]],
      castle: { x: 1050, y: 360 },
      paths: [
        [[-40, 130], [290, 135], [420, 260], [300, 420], [470, 560], [750, 545], [840, 390], [965, 365]],
        [[1320, 115], [1060, 110], [830, 140], [700, 270], [840, 390], [965, 365]],
        [[1150, 760], [1140, 650], [980, 640], [900, 560], [1010, 500], [1045, 428]],
        [[860, -40], [870, 70], [1010, 90], [1130, 150], [1200, 260], [1105, 335]],
        [[200, 760], [210, 640], [300, 420], [470, 560], [750, 545], [840, 390], [965, 365]],
      ],
      air: [[[-60, 660], [400, 640], [760, 480], [990, 385]]],
    },
    // Holiday realms (holiday: true) have their own section of the menu and are open from the start.
    // cheer: headline when the realm is won.
    {
      // The road circles the keep like the hand of a clock.
      id: 7, name: 'Midnight Square', desc: "New Year's Eve. The road circles the keep like a clock hand, and Father Time is coming.", theme: 'newyear', bonus: true, holiday: true, cheer: 'Happy New Year!',
      nights: 10, gold: 320, income: 75, pace: 0.9, lives: 20, budget: 7.5, hp: 1.3, boss: 'fathertime', minis: [6], miniPool: ['king'],
      unlock: [['goblin', 1], ['scout', 2], ['orc', 4], ['wyvern', 6], ['shaman', 7], ['ogre', 8]],
      castle: { x: 640, y: 350 },
      paths: [
        [[-40, 350], [170, 350], [300, 310], [410, 195], [640, 140], [870, 195], [975, 350], [870, 505], [640, 560], [640, 425]],
        [[1320, 560], [1130, 550], [1050, 440], [975, 350], [870, 505], [640, 560], [640, 425]],
      ],
      air: [[[1340, 90], [1080, 200], [820, 300], [700, 340]]],
    },
    {
      // Three roads that draw a painted egg: over the top, zigzag through the middle, round the bottom.
      id: 8, name: 'Egg Hollow', desc: 'Easter. Three roads draw a painted egg, and a very big bunny hops down one of them.', theme: 'easter', bonus: true, holiday: true, cheer: 'The eggs are safe!',
      nights: 10, gold: 360, income: 85, pace: 0.85, lives: 20, budget: 6.5, hp: 1.3, boss: 'bunny', minis: [5, 8], miniPool: ['troll', 'griffin'],
      unlock: [['goblin', 1], ['scout', 2], ['orc', 3], ['wyvern', 5], ['ogre', 7], ['wraith', 8]],
      castle: { x: 1020, y: 355 },
      paths: [
        [[-40, 350], [130, 350], [250, 420], [370, 290], [490, 420], [610, 290], [720, 400], [810, 355], [940, 360]],
        [[170, -40], [175, 80], [250, 175], [430, 135], [620, 150], [760, 225], [810, 355], [940, 360]],
        [[170, 760], [175, 640], [270, 560], [450, 575], [630, 560], [760, 480], [810, 355], [940, 360]],
      ],
      air: [[[1340, 660], [1060, 600], [860, 480], [960, 370]]],
    },
    {
      id: 9, name: 'Spooky Hollow', desc: 'Halloween. Ghosts drift through the graveyard. Bring ninjas for the Pumpkin King.', theme: 'halloween', bonus: true, holiday: true, cheer: 'Trick or treat!',
      nights: 10, gold: 360, income: 80, pace: 0.85, lives: 20, budget: 8.5, hp: 1.9, boss: 'pumpkin', minis: [4, 8], miniPool: ['demon', 'phantom'],
      unlock: [['goblin', 1], ['scout', 2], ['wraith', 3], ['orc', 4], ['spiderling', 5], ['wyvern', 6], ['shaman', 7], ['ogre', 9]],
      castle: { x: 260, y: 370 },
      paths: [
        [[1320, 180], [1130, 170], [1040, 300], [1130, 440], [980, 560], [820, 480], [860, 300], [720, 200], [560, 260], [580, 400], [450, 450], [340, 385]],
        [[720, 760], [715, 650], [580, 580], [420, 590], [300, 540], [262, 445]],
        [[640, -40], [620, 80], [480, 120], [400, 220], [385, 320], [340, 385]],
      ],
      air: [[[1340, 620], [1000, 420], [600, 330], [320, 360]]],
    },
  ];

  // ----------------------------------------------------------------- perks
  TD.PERKS = [
    { id: 'treasury', name: 'Royal Treasury', desc: 'Start with +120 gold.' },
    { id: 'walls', name: 'Stout Walls', desc: 'The keep has +8 health.' },
    { id: 'warhorse', name: 'War Horse', desc: 'Your hero rides 35% faster.' },
    { id: 'veteran', name: 'Veteran Blade', desc: 'Hero deals +50% damage and has +60 health.' },
    { id: 'fletcher', name: 'Fletchers Guild', desc: 'Archer towers deal +25% damage.' },
    { id: 'arcane', name: 'Arcane Study', desc: 'Wizards have +20% range and damage.' },
    { id: 'bounty', name: 'Bounty Hunters', desc: 'Enemies drop 20% more gold.' },
    { id: 'tinker', name: 'Master Builders', desc: 'All upgrades cost 12% less.' },
    { id: 'harvest', name: 'Fertile Land', desc: 'Every farm pays +12 gold.' },
    { id: 'powder', name: 'Black Powder', desc: 'Cannons and catapults have +25% blast radius.' },
  ];

  // ----------------------------------------------------------------- waves
  // Returns { groups:[{type,count,gap,delay,path}], hpMul, boss }
  // Difficulty settings. hp: enemy health; count: wave size; income: gold each dawn; lives: keep health.
  // key offsets the high-score slot so each difficulty keeps its own record (Normal uses the realm id).
  TD.DIFFS = {
    easy: { name: 'Easy', desc: 'Weaker enemies, more gold, a sturdier keep.', hp: 0.75, count: 0.9, income: 1.2, lives: 1.5, key: 100 },
    normal: { name: 'Normal', desc: 'The intended challenge.', hp: 1, count: 1, income: 1, lives: 1, key: 0 },
    hard: { name: 'Hard', desc: 'Tougher enemies in bigger waves.', hp: 1.25, count: 1.12, income: 1, lives: 1, key: 200 },
    extreme: { name: 'EXTREME', desc: 'Much tougher enemies, bigger waves, less gold, half the keep.', hp: 1.45, count: 1.2, income: 0.95, lives: 0.5, key: 300 },
  };
  TD.diff = () => TD.DIFFS[TD.save && TD.save.diff] || TD.DIFFS.normal;
  TD.bestKey = map => map.id + TD.diff().key;
  // Endless tuning. hardFrom/hardRate: enemies gain hardRate x health per night after hardFrom.
  // raidHp: boss health multiplier on the first raid; raidGrow: growth per later raid.
  // hpA/hpB and bA/bB: per-night growth of enemy health and of wave size.
  // furyAt: seconds into a night after which enemies can no longer be slowed or pushed back.
  TD.ENDLESS = { furyAt: 150, hardFrom: 35, hardRate: 1.12, raidHp: 2.3, raidGrow: 1.5, hpA: 0.07, hpB: 0.002, bA: 0.45, bB: 0.035 };
  // Bonus play: once a realm is won, the player may hold on for as long as they can. Per night past the
  // realm's last one, enemy health multiplies by hpRate and the crowd grows by the share crowd.
  // The realm's boss raids every 10 bonus nights, with mini-bosses in between (see TD.miniFor).
  TD.BONUS = { hpRate: 1.14, crowd: 0.03 };
  // Titles earned by nights survived in an endless realm.
  TD.RANKS = [[0, 'Snow Scout'], [10, 'Hearth Guard'], [20, 'Winter Warden'], [30, 'Frostbreaker'], [50, "Krampus's Bane"], [75, 'Legend of Winterfest']];
  TD.rankOf = n => TD.RANKS.filter(r => r[0] <= n).pop();
  // First night road i is used.
  TD.roadOpens = function (map, i) {
    const P = map.paths.length;
    if (map.endless) return 1 + i * 5;
    return P > 1 && i === P - 1 ? Math.floor(map.nights / 2) + 1 : 1;
  };
  // Roads attacked on night n: every road that has opened.
  TD.activeRoads = function (map, n) { return map.paths.map((_, i) => i).filter(i => TD.roadOpens(map, i) <= n); };

  // Which mini-boss leads night n, or null. minis: the nights they come (neverEnding: every night
  // ending in 5 or 8, with n counted from the start of bonus play); miniPool: who comes, in order, starting over at the end. Without a pool, all take turns.
  TD.miniFor = function (map, n, neverEnding) {
    const i = neverEnding ? (n % 10 === 5 ? Math.floor(n / 10) * 2 : n % 10 === 8 ? Math.floor(n / 10) * 2 + 1 : -1) : (map.minis || []).indexOf(n);
    if (i < 0) return null;
    const pool = map.miniPool || Object.keys(TD.ENEMIES).filter(t => TD.ENEMIES[t].mini && (!TD.ENEMIES[t].flying || (map.air || []).length));
    return pool[i % pool.length];
  };

  TD.genWave = function (map, n) {
    const rnd = TD.rng(map.id * 977 + n * 131);
    const P = map.paths.length;
    const groups = [];
    // Endless realms: the crowd stops growing fast after night 20, and from night 35 enemies
    // toughen every night, so holding on takes more and more planning.
    const E = TD.ENDLESS, late = Math.max(0, n - E.hardFrom), nb = Math.min(n, 20), D = TD.diff();
    const past = map.endless ? 0 : Math.max(0, n - map.nights), m = n - past - 1; // past: nights of bonus play
    const hpMul = D.hp * (map.endless ? map.hp * (1 + E.hpA * m + E.hpB * m * m) * Math.pow(E.hardRate, late) : map.hp * (1 + 0.1 * m + 0.004 * m * m) * Math.pow(TD.BONUS.hpRate, past));
    let budget = D.count * (map.endless ? map.budget * (1 + E.bA * (nb - 1) + E.bB * (nb - 1) * (nb - 1)) * (1 + 0.03 * Math.max(0, n - 20)) : map.budget * (1 + 0.55 * m + 0.06 * m * m) * (1 + TD.BONUS.crowd * past));
    const open = TD.activeRoads(map, n);
    const fresh = n > 1 ? open.filter(i => TD.roadOpens(map, i) === n) : []; // roads opening tonight
    if (fresh.length) budget *= 0.85;
    const airN = (map.air || []).length;
    const lane = () => open[Math.floor(rnd() * open.length)];
    const laneFor = type => (TD.ENEMIES[type].flying && airN ? P + Math.floor(rnd() * airN) : lane());
    let boss = null;
    const run = map.endless ? n : past; // nights into the never-ending part
    if (run ? run % 10 === 0 : n === map.nights) boss = map.boss;
    else boss = TD.miniFor(map, run || n, !!run);
    let raid = 0;
    if (boss) {
      const bg = { type: boss, count: 1, gap: 1, delay: 7, path: TD.ENEMIES[boss].mini ? laneFor(boss) : TD.ENEMIES[boss].flying && airN ? P : 0 };
      groups.push(bg);
      budget *= TD.ENEMIES[boss].mini ? 0.65 : 0.7;
      if (run && run % 10 === 0) {
        // A raid: the boss returns a little stronger each time, with a bigger escort on his road.
        raid = run / 10;
        if (map.endless) bg.hpMul = D.hp * map.hp * TD.ENDLESS.raidHp * Math.pow(TD.ENDLESS.raidGrow, raid - 1);
        bg.delay = 12;
        const road = TD.ENEMIES[boss].flying ? lane() : bg.path; // the escort walks, even when the boss flies
        const esc = (type, count, delay) => { if (count > 0) groups.push({ type, count, gap: TD.ENEMIES[type].gap, delay, path: road, escort: true }); };
        esc('goblin', Math.round((6 + 6 * raid) * D.count), 1); esc('orc', Math.round((2 + 3 * raid) * D.count), 9); esc('shaman', raid - 1, 11); esc('ogre', 2 * (raid - 1), 14);
      }
    }
    const avail = map.unlock.filter(u => u[1] <= n);
    const intro = avail.filter(u => u[1] === n).map(u => u[0]);
    const pool = avail.map(u => u[0]).filter(t => !intro.includes(t));
    const k = Math.min(avail.length, 2 + (n > 3 ? 1 : 0) + (n > 7 ? 1 : 0));
    const picks = intro.slice(0, k);
    while (picks.length < k && pool.length) {
      // favour recently unlocked enemies
      const i = Math.min(pool.length - 1, Math.floor(Math.pow(rnd(), 0.7) * pool.length));
      picks.push(pool.splice(i, 1)[0]);
    }
    const shares = picks.map(() => 0.5 + rnd());
    const total = shares.reduce((a, b) => a + b, 0);
    let delay = 0;
    picks.forEach((type, i) => {
      const def = TD.ENEMIES[type];
      let count = Math.max(1, Math.round((budget * shares[i]) / total / def.cost));
      const split = Math.min(open.length, count >= 12 ? 3 : count >= 5 ? 2 : 1);
      for (let s = 0; s < split; s++) {
        const c = s === 0 ? Math.ceil(count / split) : Math.floor(count / split);
        const path = laneFor(type);
        if (c > 0) groups.push({ type, count: c, gap: def.gap * (n > 8 ? 0.8 : 1), delay: delay + s * 1.5, path });
      }
      delay += 3 + rnd() * 3;
    });
    // every road chosen for tonight sees some action
    const ground = groups.filter(g => !TD.ENEMIES[g.type].flying && !TD.ENEMIES[g.type].boss && !TD.ENEMIES[g.type].mini);
    open.forEach(r => {
      if (groups.some(g => g.path === r)) return;
      const used = {}; ground.forEach(g => { used[g.path] = (used[g.path] || 0) + 1; });
      let g = ground.find(g => used[g.path] > 1);
      if (!g) { // split the biggest group
        const big = ground.slice().sort((a, b) => b.count - a.count)[0];
        if (big && big.count >= 2) { const half = Math.floor(big.count / 2); big.count -= half; g = Object.assign({}, big, { count: half, delay: big.delay + 2 }); groups.push(g); ground.push(g); }
      }
      if (g) g.path = r;
      else { // nothing to move: send a small scouting party
        const type = (avail.find(u => !TD.ENEMIES[u[0]].flying) || avail[0])[0];
        g = { type, count: 2, gap: TD.ENEMIES[type].gap, delay: 2, path: r }; groups.push(g); ground.push(g);
      }
    });
    return { groups, hpMul, boss, roads: open, fresh, raid, escort: groups.filter(g => g.escort).reduce((a, g) => a + g.count, 0) };
  };
})();
