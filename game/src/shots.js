// Screenshot scenes (?shot=start|play|end&seed=1): deterministic poses of
// the real game for the entry's screenshots — title, mid-exploration with
// the map half-inked and a hint lit, and the escape celebration.

import { solvePath, cellAt } from './maze.js';

function walkAlong(state, path, steps) {
  for (const cell of path.slice(1, steps + 1)) {
    state.player = cell;
    state.moves++;
    if (!state.trail.includes(cell)) state.trail.push(cell);
    const r = Math.ceil(state.fogRadius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.hypot(dx, dy) > state.fogRadius + 0.4) continue;
        const near = cellAt(state.maze, cell.x + dx, cell.y + dy);
        if (near) state.explored.add(near);
      }
    }
    if (state.coins.includes(cell)) state.collectedCoins.add(cell);
  }
  state.renderX = state.player.x;
  state.renderY = state.player.y;
}

export function applyShot(shot, state, api) {
  if (!shot) return;
  if (shot === 'start') {
    state.screen = 'title';
    return;
  }
  if (shot === 'play') {
    api.startLevel(2);
    state.screen = 'playing';
    const key = state.keys[0];
    const toKey = solvePath(state.maze, state.player, key);
    walkAlong(state, toKey, Math.max(4, Math.floor(toKey.length * 0.72)));
    state.elapsed = 47;
    state.lanternLeft = state.lanternTotal * 0.62;
    state.score = 275;
    state.message = 'The map inks in behind you. A key glints ahead…';
    api.useHint();
    state.hintUntil = performance.now() + 60000;
    return;
  }
  if (shot === 'end') {
    api.startLevel(1);
    state.screen = 'playing';
    for (const key of state.keys) state.collectedKeys.add(key);
    state.gateOpen = true;
    const path = solvePath(state.maze, state.player, state.exit);
    walkAlong(state, path, path.length - 1);
    state.elapsed = 83;
    state.lanternLeft = state.lanternTotal * 0.38;
    state.score = 1240;
    state.stars = 3;
    state.screen = 'won';
    state.message = 'Escaped!';
  }
}
