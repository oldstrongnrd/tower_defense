# Nightwatch — Tower Defense

A browser tower defense that mixes branching tower upgrades with a day/night
kingdom-defence loop: build by day, then ride out with your hero and hold the
line by night.

**Play:** https://oldstrongnrd.github.io/tower_defense/ — or open `index.html`
in any browser. No build step, no dependencies.

## How it plays

- **Day** — spend gold on towers, upgrades and farms. A banner at each road
  shows exactly what is coming tonight.
- **Night** — enemies march on your keep. Survive every night to win the realm.
- **Dawn** — collect a bounty plus income from every farm.

### Your hero
Move with `WASD` / arrow keys, or click the ground. The hero fights anything
nearby, reveals cloaked enemies, and buffs towers inside the aura. `Q` triggers
**Rally** (buffed towers fire 50% faster for 6 seconds). Click the keep to
upgrade its garrison or your hero.

### Towers
Every tower has **two upgrade paths of three tiers**; only one path can reach
tier 3. Each tower can target First / Last / Strong / Close.

| Tower | Role | Paths |
| --- | --- | --- |
| Archer Tower | Cheap, fast, hits flyers | Marksman (piercing ballista) · Ranger (sees cloaked, multi-shot) |
| Elemental Wizard | Magic splash, ignores armour | Pyromancer (burn, meteor) · Stormcaller (frost, chain lightning, gusts) |
| Shadow Ninja | Rapid crits, sees cloaked | Assassin (executes, boss damage) · Trickster (poison, clones) |
| Crystal Cannon | Explosive, shatters armour, ground only | Shatter (stun, nova) · Battery (fire rate, anti-air) |
| Catapult | Map-wide siege, ground only | Firebrand (burning ground) · Siege (range, cluster shots) |
| Farm | Gold every dawn | Harvest (more income) · Treasury (interest on savings) |

### Enemies
Goblins, fast Scouts, Armoured Orcs (shrug off arrows), flying Wyverns,
healing Shamans, cloaked Wraiths, Ogres that split into goblins, Demon Lord
mini-bosses — and a boss on the last night of each realm: the Giant Robot,
Mountain Dragon, Dungeon Lich and Spider Queen.

### Realms
Greenfield (2 roads) → Mountain Pass (3) → Dark Dungeon (4) → Castle Siege (5).
The keep sits near the middle and enemies close in from the west, east, north
and south. Each realm starts with one road; more open as the nights go on, with
a warning and a war chest of gold at dawn. Flying enemies ignore the roads and
follow their own flight lines (shown in purple during the day). Pick one of
three random boons before each realm. Stars and unlocks are saved in your
browser. Clear all four to unlock **Winterfest**, a snowy Christmas bonus realm
where Krampus freezes your towers.

## Controls

| Key | Action |
| --- | --- |
| `1`–`6` | Pick a building (click to place, `Shift` to keep placing) |
| `Z` / `X` | Upgrade selected tower, path 1 / path 2 |
| `Tab` | Cycle targeting |
| `Del` | Sell |
| `Space` | Start the night |
| `Q` | Rally |
| `F` / `P` / `M` | Speed / pause / mute |

## Project layout

```
index.html      page shell and HUD markup
style.css       interface styling
js/data.js      towers, enemies, realms, boons, wave generator (tune balance here)
js/game.js      simulation: hero, towers, enemies, projectiles, day/night loop
js/render.js    canvas drawing (all art is drawn in code)
js/audio.js     synthesised sound effects
js/ui.js        input, panels, menus, main loop
legacy/         the earlier single-file versions of the game
```

Deploys via GitHub Pages straight from the repository root.
