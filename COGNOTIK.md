# The Arcade of Life

**An arcade where every line you draw comes alive — growing into shields, shockwaves, and counterattacks against incoming missiles.**

## What is this?

At its heart, The Arcade of Life is a collection of quick browser arcade games powered by one unusual twist: everything on screen is made of living pixels on a grid. Instead of hand-scripted enemies or preset physics, your defenses, the incoming attacks, and the sparks between them all follow the same simple neighbor-counting rules. You don't so much _command_ your defenses as _plant_ them, then watch what grows.

There are several ways to play:

- **Missile Defender** — Tiny crawling pixel formations descend toward your cities; you draw living shapes to intercept them. A simple horizontal line, it turns out, blooms into a spreading wave that can knock down several incoming missiles at once.
- **Space Invaders** — Waves of attackers march down from the top of the screen while your cursor holds a ready-to-launch crawling shot. Fire upward into their path — when your shot meets an attacker, both burst apart on contact.
- **Tower Defense** — A slower, puzzle-flavored mode where planning beats quick reflexes. Lay down solid walls and glowing hazard tiles, hit play, and watch whether your layout holds or crumbles.
- **Fire Line** — Less of a contest and more of a spectacle: two rows of pattern launchers fire across a burning wall, turning the grid into a swirling battlefield you can simply sit back and watch.

![Missile Defense](screenshot/missile_defense.webp)

---

## A little background

The spark behind the arcade is **Conway's Game of Life**, a famous 1970 grid toy devised by mathematician John Conway. On its own, it isn't a game in the usual sense — it has no players and no score. It's just a grid of squares, each on (alive) or off (empty), that updates one step at a time according to three simple rules:

- An empty square with exactly **three** living neighbors comes to life.
- A living square with **two or three** living neighbors stays alive.
- Everything else disappears, from loneliness or overcrowding.

From those three rules springs an astonishing cast of shapes: sturdy blocks that sit still forever, blinkers that pulse in place, and — most famously — **gliders**, tiny five-pixel arrangements that march diagonally across the grid on their own.

The Arcade of Life takes that living grid and gives it stakes. Those marching gliders become the missiles heading for your cities, and the shapes you sketch become your shields and artillery.

```
. ■ .        . . ■        . . .        . . .
. . ■   →    ■ . ■   →    . ■ ■   →    ■ . ■   → (and on it travels, shifted)
■ ■ ■        . ■ ■        ■ ■ .        . . ■
                   The glider — your missile.
```

---

## Why it's interesting

- **Living defenses you learn to aim.** In most arcade games you react to fixed patterns. Here you're steering a living system that keeps evolving after you let go of the mouse. A wall that looks solid can dissolve a few beats later, while a quick scribble can bloom into the exact shockwave you needed.
- **Fifty-plus rule variations, one board.** The classic three-rule setup is only the starting point. Switch to **HighLife** and shapes begin copying themselves; switch to **Seeds** and every stroke bursts outward like fireworks; switch to **Life Without Death** and your drawings harden into permanent fortifications. The exact same drawing behaves like a brand-new weapon under each rule set.
- **A playground as much as a game.** Beyond the arcade modes, there's a **Pattern Zoo** — a searchable gallery of hundreds of classic living shapes, from simple blinkers to endless missile launchers — plus a **Level Designer** for building and sharing your own setups.
- **No installs, no accounts, no friction.** It runs right in your browser, works offline once loaded, and lets you jump straight into playing or tinkering.

![Pattern Zoo](screenshot/pattern_zoo.webp)

---

## The interface, briefly

You interact with the board mostly by drawing. A compact toolbox lets you sketch freehand, drag straight lines, draw rectangles and ovals, fill regions, or stamp ready-made shapes from the gallery. Different "inks" play different roles:

- **Defense** and **Enemy** ink are living pixels that grow and collide under the active rules.
- **Barrier** ink is a solid wall that never changes and blocks growth.
- **Fire** ink stays permanently lit, acting as a lasting hazard that sparks anything touching it.

You can pause, step forward one beat at a time to see how a collision unfolds, speed up or slow down the action, zoom, pan, and (on a phone or tablet) pinch and drag.

![Level Designer](screenshot/level_designer.webp)

---

## Who might enjoy this

- **Curious everyday players** who like tactile, visual arcade games where a single mouse stroke can set off a surprising chain reaction.
- **Puzzle and sandbox fans** who enjoy testing "what happens if I put this here?" across dozens of different rule sets and custom levels.
- **Students and educators** looking for a hands-on way to explore how simple rules create complex, lifelike behavior — comparing the same sketch across classic, explosive, and fortress rules makes the difference click right away.
- **Longtime fans of Conway's Game of Life** who want to pull classic shapes out of the Pattern Zoo, try unusual board grids, and finally put those iconic patterns to work in real matches.

---

## Playing a game

Draw directly on the playfield with mouse or touch — switch between freehand (`F`), straight line (`L`), pattern stamp (`P`), and region fill (`B`), rotate or flip stamps (`R`, `X`, `Y`), pause or step one beat at a time (`Space`, `N`), and adjust speed (`0`–`7`, `[` / `]`). Open the in-game menu to browse the Pattern Zoo (`Z`), launch the Level Designer (`D`), or swap modes and rule sets.

Your setup — including mode, ruleset, preset, grid size, speed, seed, and level — lives right in the URL so any configuration can be bookmarked or shared with a link. It runs natively in any modern browser with zero installs and works offline once loaded.

---

## Have an idea? Make it real on GitHub

The Arcade of Life is open source on [GitHub](https://github.com/SimiaCryptus/Arcade_of_Life). Whether you spotted a bug, have feedback on a mode, want to pitch a wild new rule or level idea, or want to fork the project and build your own twist into a playable game, you're warmly invited to jump in — opening an issue with a rough idea (no coding required!) is just as welcome as a pull request.
