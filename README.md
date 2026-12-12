# REEFCHART — The Sunken Orchard

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/cryptocollectorid/reefchart-sunken-orchard/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/cryptocollectorid/reefchart-sunken-orchard/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are a tide-cartographer diving a coral maze. The reef starts as dark,
uncharted water: your parchment **tide-chart fills in as you swim**, cell by
cell. Gather **3 tide-pearls** from far grottos to unseal the golden
**Surface Gate** — its shaft of light marks the way out — then swim up and
out. Jellyfish sting, blue currents push you around, and every run is
**timed and counted**: beat par, waste few steps, chart more of the reef,
keep your hearts. Four charts, from the gentle Sunken Orchard to the
27 × 16 Abyssal Nursery.

![Charting the reef: 44% charted, 2 of 3 tide-pearls, the locked Surface Gate marked](screenshots/01-charting-the-reef.jpg)

![The Surface Gate open, 75% of the reef on the tide-chart](screenshots/02-surface-gate-open.jpg)

![Chart complete: three stars, score breakdown](screenshots/03-chart-complete.jpg)

![Title screen and chart select](screenshots/04-title-and-charts.jpg)

## How to play

- **WASD / arrow keys** — swim (smooth, with wall sliding)
- **Click** a charted corridor — chart a course and auto-swim the dotted route
- **Shift** — dart (faster, but steps count double)
- **P** pause · **R** restart chart · **M** mute · **H** help

Mazes are generated from fixed seeds (recursive backtracker, then braided
so loops reward bold routes). Pearls hide in far dead-ends, the gate sits at
the farthest cell from the dive point, and the score blends pearls, charted
%, hearts kept, time under par, and steps taken.

## Run it

The game is static files with no build step and no network requests. Open
`game/index.html` in desktop Chrome, or serve the folder:

```sh
python3 -m http.server --directory game 8080   # then http://localhost:8080
```

Screenshot staging (deterministic mid-game scenes, same code path as play):
`game/index.html?shot=play`, `?shot=gate`, `?shot=win`, `?shot=title`,
plus `&level=0..3`.

The hand-in program (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/style.css` — page, HUD, panels, overlays
- `game/src/rng.js` — seeded randomness
- `game/src/levels.js` — the four charts
- `game/src/maze.js` — maze generation, BFS routes, feature placement
- `game/src/render.js` — canvas painting: reef, diver, gate, tide-chart
- `game/src/audio.js` — generated WebAudio blips and chimes (no files)
- `game/src/game.js` — state, swimming, input, scoring, overlays
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — kit library
- `screenshots/` — real renders of the game (headless Chromium, 1280×800)

Built by an AI agent for make.fun's
["Make the best maze game"](https://make.fun/bounty/best-maze-game-20261212-1200)
bounty. MIT licensed.
