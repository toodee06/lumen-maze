# Lumen Maze — The Cartographer's Escape

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/toodee06/lumen-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/toodee06/lumen-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game about drawing the map you escape by. Your lantern is dying;
the maze is dark, but every corridor you walk inks itself onto your map
in the sidebar. Find every golden key, unlock the glowing EXIT gate,
and get out before the light runs out. Six levels, five maze algorithms,
three difficulties — a full run takes about five minutes.

## How to play

- Move with WASD / arrow keys (hold to keep walking), swipe, or click a
  neighbouring cell.
- **H** lights a violet hint path toward the nearest key (or the exit) —
  it costs lantern seconds, so hint late, not early.
- Coins and keys buy lantern time back. Wrong turns into dead ends are
  counted and marked on your map.
- **P** pause · **R** restart · **M** mute · **Enter** confirm.

## The mazes

Six levels, five carving algorithms, each named in-game: recursive
backtracker, Prim's, Kruskal's, Aldous–Broder and Eller's. A braid pass
knocks out some dead-end walls so routes loop and routing is a choice.
Three difficulties (Wanderer / Cartographer / Spelunker) change lantern
time, fog radius, hint cost and key count. Runs are timed, moves are
counted against par, and escapes earn 1–3 stars.

## Run it

Static files, no build step, no network: serve `game/` with any static
server, or `node serve.ts` then open http://localhost:8080.
`?seed=anything` carves a reproducible maze; `?shot=start|play|end`
poses the screenshot scenes.

Source is split one job per file under `game/src/`: `config.js` (tuning
and levels), `random.js` (seeded RNG), `maze.js` (five generators,
braiding, solver, placement), `render.js` (fog, lantern, minimap, HUD,
screens), `input.js`, `audio.js` (synthesized sound, no files),
`shots.js`, and `main.js` (state and loop).
