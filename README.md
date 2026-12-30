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
- **Dawn** — collect a bounty plus income from every farm. Your game is saved.

Leave or close the tab whenever you like: each realm keeps one game in progress in your
browser, and the menu offers **Continue**. Leaving during a night returns you to the day before it.

### Your hero
Move with `WASD` / arrow keys, or click the ground. The hero fights anything
nearby, reveals cloaked enemies, and buffs towers inside the aura. `Q` uses
their special move. Click the keep to upgrade its garrison or your hero.

You pick a hero before each realm. All are available from the start, and the last pick is remembered:

| Hero | Fights with | Special (`Q`) |
| --- | --- | --- |
| Knight | Sword, all-rounder | Rally: buffed towers fire 50% faster for 6 seconds |
| Ranger | Bow with long reach, low health | Arrow Storm: arrows rain on everyone around her for 3 seconds |
| Frost Mage | Ice blasts that hit groups and slow them | Blizzard: freezes everyone around him for 2.5 seconds |
| Viking | Big axe, very tough, a bit slow | Berserk: attacks twice as fast and takes half damage for 6 seconds |
| Dragon Rider | Burning breath, the fastest | Dragonfire: sets the ground under enemies ablaze for 5 seconds |

The numbers are in `TD.HEROES` in `js/data.js`.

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
| Earth Shaker | Smashes the ground, hitting everything around him; short reach, ground only | Titan (aftershock, knock-back) · Tremor (reach, slow, stun) |
| Blacksmith | Does not fight; strengthens towers and the hero inside his circle | Weaponsmith (tower attack, wider circle, speed) · Armourer (hero health, attack, protection) |
| Sky Ship | An airship that flies after enemies and bombs them; hits flyers, can hang over a road | Bombardier (bigger bombs, fire, carpet bombing) · Captain (speed, sees cloaked, a fleet of three) |
| Farm | Gold every dawn | Harvest (more income) · Treasury (interest on savings) |

### Enemies
Goblins, fast Scouts, Armoured Orcs (shrug off arrows), flying Wyverns,
healing Shamans, cloaked Wraiths, Ogres that split into goblins — and a boss on the last night of each realm: the Giant Robot,
Mountain Dragon, Dungeon Lich and Spider Queen.

### Mini-bosses
Some nights are led by a mini-boss. The day before, a banner names it and says how to beat it.

| Mini-boss | Trick | Answer |
| --- | --- | --- |
| Demon Lord | Speeds up enemies around him | Kill him early |
| Goblin King | Keeps calling goblins | Splash damage |
| Stone Golem | Heavy armour; cannot be slowed, stunned or pushed | Magic, explosives |
| Storm Griffin | Flies and swoops forward | Towers that hit flyers |
| Phantom | Cloaked, and hides enemies near it | Your hero, ninjas, Eagle Eye |
| Cave Troll | Heals itself | Fire or poison |

Each realm lists its nights (`minis`) and who comes (`miniPool`) in `js/data.js`. In Winterfest one
comes every night ending in 5 or 8.

### The Builder
The seventh building (key `7`) does not shoot. It builds small support turrets on
open ground inside its range, starting with two, and rebuilds them as upgrades
raise the limit. Turrets hit flyers and can stand on spots too close to the road
for a tower. The Foreman path adds turrets (up to six); the Engineer path makes
them hit harder, fire faster and finally fire explosive bolts.

### The Earth Shaker
The eighth building (key `8`) is a strongman who punches the earth when enemies come
near. Every ground enemy inside his range is hit at once, armoured and cloaked ones
included, so he is best on a bend or where roads meet. He has no targeting modes. The
Titan path hits harder; the Tremor path reaches further, slows and finally stuns.

### The Blacksmith
The ninth building (key `9`) was Sawyer's idea. Towers inside his orange circle get +10 attack and
the hero gets +10 health, but only while they are inside it. A small hammer marks everyone he is
helping. Towers that fire several shots at once share the bonus between the shots, as do a Builder's
turrets. Two blacksmiths do not add up (the best bonus counts), the keep is not affected, and he
stops helping while Krampus has him frozen.

### The Sky Ship
The tenth building (key `0`) is a flying tower. It hovers at its mooring until enemies enter its
circle, then sails out, keeps above them and drops bombs on ground and flying enemies alike. It is the
only tower that can be placed over a road, and it hangs too high for Krampus to freeze. The hero's
aura and the Blacksmith help it when its mooring is inside their circle, and a fleet or a carpet of
bombs shares the Blacksmith's bonus.

### Realms
Shepherd's Lane (one road) → Greenfield (one road, a second opens halfway) →
Mountain Pass (two, then three) → Dark Dungeon (three, then four) → Castle Siege
(four, then five). Each realm starts with all but its last road; the last one
opens halfway through, announced at dawn with a war chest of bonus gold.
By day, tonight's roads are marked with red dashes and the dawn banner
names the directions. Flying enemies ignore the roads and
follow their own flight lines (shown in purple during the day). Pick one of
three random boons before each realm. Stars and unlocks are saved in your
browser. **Winterfest**, a snowy Christmas bonus realm, is open from the start and never
ends: it begins with one road, opens another every 5 nights up to five, and the
enemies keep getting stronger. Every 10 nights Krampus, who freezes your towers,
raids the keep, a little stronger each time and with a bigger escort. A solid
defence should last 50 to 75 nights on Normal; from night 35 enemies toughen
every night, and a night that drags on enrages the horde (no slowing or knock-back). The
keep always falls in the end, so the ending celebrates the stand: nights held,
raids repelled and a title (Snow Scout up to Legend of Winterfest). The number
of nights you survive is your high score, kept separately for each difficulty.

### Holidays
The realm menu has a second tab, **Holidays**, with four realms that are open from the start:
Winterfest (Christmas, endless) and three 10-night realms with their own scenery, party hats
and final boss.

- **Midnight Square** (New Year's Eve): the road circles the keep like a clock hand. Father Time
  speeds up his army and, once, turns back time: he returns down the road and heals.
- **Egg Hollow** (Easter): three roads draw a painted egg. The Big Bad Bunny leaps forward and lays
  eggs that hatch into Scouts.
- **Spooky Hollow** (Halloween, the hardest): a graveyard full of cloaked Wraiths. The Pumpkin King
  calls more of them out of the ground.

To add another, give a map in `TD.MAPS` `holiday: true, bonus: true` and a theme in `js/render.js`.

### Bonus play
Winning any other realm offers **Keep going: bonus play**. The keep is repaired, your towers stay,
and the nights carry on until the keep falls. Each bonus night brings tougher enemies and a slightly
bigger crowd, mini-bosses come on the 5th and 8th, and the realm's boss raids with an escort on the 10th,
over and over. Your stars are safe whatever happens. The most nights you have held shows on the realm's
card, separately for each difficulty. You can also leave and start bonus play later from the menu.
The numbers are in `TD.BONUS` in `js/data.js`.

### Difficulty
Pick Easy, Normal, Hard or EXTREME on the realm select screen. It changes enemy
health, wave size, dawn income and the keep's health, and is remembered in your
browser. The numbers are in `TD.DIFFS` in `js/data.js`.

## Controls

| Key | Action |
| --- | --- |
| `1`–`9`, `0` | Pick a building (click to place, `Shift` to keep placing) |
| `Z` / `X` | Upgrade selected tower, path 1 / path 2 |
| `Tab` | Cycle targeting |
| `Del` | Sell |
| `Space` | Start the night |
| `Q` | Hero's special move |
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
js/cloud.js     optional Google sign-in and cloud saves (client side)
worker/         Cloudflare Worker that verifies sign-ins and stores saves
wrangler.jsonc  Cloudflare deployment settings
legacy/         the earlier single-file versions of the game
```

Deploys two ways from the repository root:

- **GitHub Pages**: guest-only. Progress is saved in the player's browser.
- **Cloudflare Workers** (`wrangler.jsonc`): the same game plus optional Google sign-in.

## Google sign-in and cloud saves (optional)

On Cloudflare, the game can offer "Sign in with Google" so a player's stars follow them to
any device. Signing in is optional; guests keep playing with browser saves. Until the steps
below are done, the sign-in row simply does not appear.

What is stored: one small record per player (stars per realm, the most nights held in each realm, sound setting, whether the
help screen was seen), keyed by their Google account ID. No name or email is stored.

### 1. Deploy the game as a Cloudflare Worker

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository**, and pick this repository.
2. Keep the Worker name `tower-defense` (it must match `name` in `wrangler.jsonc`), production
   branch `master`, no build command, deploy command `npx wrangler deploy`.
3. Deploy and note the address, for example `https://tower-defense.<your-subdomain>.workers.dev`.

The first deploy creates the KV namespace for saves automatically and binds it as `SAVES`.

### 2. Create a Google client ID

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project (no billing account is needed).
2. **APIs & Services → OAuth consent screen**: choose **External**, fill in the app name and
   your contact email, then **Publish app** so anyone can sign in, not only test users.
   No extra scopes are needed.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**.
4. Under **Authorized JavaScript origins** add your Cloudflare address exactly, with `https://`
   and no trailing slash. Add any custom domain you use as well.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). The client secret is not used.

### 3. Give the Worker the client ID

1. Open the Worker → **Settings → Variables and Secrets** → add a variable named
   `GOOGLE_CLIENT_ID` with the client ID from step 2, and deploy the change.

Open the site: the realm select screen now shows a Google sign-in button under the menu buttons.

### How saving behaves

- On first sign-in, progress already in the browser is merged into the account.
- Stars never go down: each realm keeps the best result from any device.
- A cloud save is written when a realm is won or lost, when you leave one with a new high score, or when a setting changes.
- Games in progress stay in the browser they were started in; they are not uploaded.
- Signing out uploads anything new first, then returns that browser to a fresh guest. If the upload fails you stay signed in, so nothing is lost.
- If the save limit is reached or the player is offline, the game keeps working from the browser save.

### Running it locally

```bash
npx wrangler dev --var GOOGLE_CLIENT_ID:your-client-id
```

For real sign-ins locally, also add `http://localhost:8787` to the client's authorized origins.
