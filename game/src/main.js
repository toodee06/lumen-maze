// Lumen Maze — game state and loop. Explore a foggy maze with a dying
// lantern: the map inks in as you walk, golden keys unlock the exit gate,
// coins buy lantern seconds, hints cost them, and every wrong turn counts.

import {
  LEVELS, DIFFICULTIES, MOVE_MS, BUMP_MS, HINT_SECONDS,
  COIN_TIME_BONUS, KEY_TIME_BONUS,
} from './config.js';
import { makeRandom } from './random.js';
import { DIRS, generateMaze, cellAt, solvePath, placeExitAndKeys, scatterCoins } from './maze.js';
import { computeLayout, drawScene, layoutButtons, cellFromPoint } from './render.js';
import { attachInput } from './input.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const baseSeed = params.get('seed') || 'lumen';

const state = {
  screen: 'title',
  difficulty: 'cartographer',
  levelIndex: 0,
  levelCount: LEVELS.length,
  levelName: LEVELS[0].name,
  algorithm: LEVELS[0].algorithm,
  maze: null, player: null, exit: null, keys: [], coins: [],
  collectedKeys: new Set(), collectedCoins: new Set(),
  explored: new Set(), trail: [],
  renderX: 0, renderY: 0, facing: 'east',
  moves: 0, par: 0, hintsUsed: 0, wrongTurns: 0, score: 0, stars: 0,
  elapsed: 0, lanternLeft: 0, lanternTotal: 1, fogRadius: 2.9,
  hintPath: null, hintUntil: 0,
  message: 'Find the golden keys.',
  muted: false, gateOpen: false,
  particles: [],
};

let layout = computeLayout(innerWidth, innerHeight);
let anim = null;          // {fromX, fromY, toX, toY, start, ms, bump}
let heldDir = null;
let lastTickSecond = -1;
let lastFrame = performance.now();

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = computeLayout(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

function announce(message) {
  state.message = message;
  if (statusEl) statusEl.textContent = message;
}

export function startLevel(levelIndex) {
  const level = LEVELS[levelIndex % LEVELS.length];
  const diff = DIFFICULTIES[state.difficulty];
  const rng = makeRandom(`${baseSeed}:${levelIndex}:${state.difficulty}`);
  state.levelIndex = levelIndex % LEVELS.length;
  state.levelName = level.name;
  state.algorithm = level.algorithm;
  state.maze = generateMaze(level.cols, level.rows, level.algorithm, rng);
  state.player = cellAt(state.maze, 0, 0);
  const keyCount = Math.min(diff.keys + Math.floor(levelIndex / 3), 4);
  const placed = placeExitAndKeys(state.maze, state.player, keyCount, rng);
  state.exit = placed.exit;
  state.keys = placed.keys;
  state.par = placed.par;
  const reserved = new Set([state.player, state.exit, ...state.keys]);
  state.coins = scatterCoins(state.maze, level.coins, reserved, rng);
  state.collectedKeys = new Set();
  state.collectedCoins = new Set();
  state.explored = new Set();
  state.trail = [state.player];
  state.renderX = state.player.x;
  state.renderY = state.player.y;
  state.facing = 'east';
  state.moves = 0;
  state.hintsUsed = 0;
  state.wrongTurns = 0;
  state.elapsed = 0;
  state.lanternTotal = Math.round(level.lanternSeconds * diff.lantern);
  state.lanternLeft = state.lanternTotal;
  state.fogRadius = diff.fogRadius;
  state.hintPath = null;
  state.gateOpen = false;
  state.particles = [];
  anim = null;
  exploreAround(state.player);
  announce(`Level ${state.levelIndex + 1}: ${level.name}. Find ${state.keys.length} golden key${state.keys.length > 1 ? 's' : ''}.`);
}

function exploreAround(cell) {
  const r = Math.ceil(state.fogRadius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dy) > state.fogRadius + 0.4) continue;
      const near = cellAt(state.maze, cell.x + dx, cell.y + dy);
      if (near) state.explored.add(near);
    }
  }
}

function burst(cell, color, count = 14) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: cell.x + (Math.random() - 0.5) * 0.6,
      y: cell.y + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 1.6,
      vy: (Math.random() - 0.5) * 1.6 - 0.4,
      life: 1, color,
    });
  }
}

function isDeadEnd(cell) {
  return DIRS.filter((dir) => !cell[dir.wall]).length === 1;
}

export function tryMove(dirName) {
  if (state.screen !== 'playing' || anim) return;
  const dir = DIRS.find((d) => d.name === dirName);
  state.facing = dirName;
  const from = state.player;
  if (from[dir.wall]) {
    anim = {
      fromX: from.x, fromY: from.y,
      toX: from.x + dir.dx * 0.22, toY: from.y + dir.dy * 0.22,
      start: performance.now(), ms: BUMP_MS, bump: true,
    };
    sfx.bump();
    return;
  }
  const next = cellAt(state.maze, from.x + dir.dx, from.y + dir.dy);
  state.player = next;
  state.moves++;
  anim = { fromX: from.x, fromY: from.y, toX: next.x, toY: next.y, start: performance.now(), ms: MOVE_MS };
  sfx.step();
  exploreAround(next);
  if (!state.trail.includes(next)) state.trail.push(next);
  if (isDeadEnd(next) && next !== state.exit && !state.keys.includes(next)) {
    state.wrongTurns++;
    announce('Dead end — marked on your map. Backtrack!');
  }
  collectAt(next);
}

function collectAt(cell) {
  if (state.coins.includes(cell) && !state.collectedCoins.has(cell)) {
    state.collectedCoins.add(cell);
    state.lanternLeft = Math.min(state.lanternTotal, state.lanternLeft + COIN_TIME_BONUS);
    state.score += 25;
    burst(cell, '#ffc94d', 10);
    sfx.coin();
    announce(`Coin! +${COIN_TIME_BONUS}s of lantern light.`);
  }
  if (state.keys.includes(cell) && !state.collectedKeys.has(cell)) {
    state.collectedKeys.add(cell);
    state.lanternLeft = Math.min(state.lanternTotal, state.lanternLeft + KEY_TIME_BONUS);
    state.score += 150;
    burst(cell, '#ffc94d', 22);
    sfx.key();
    if (state.collectedKeys.size === state.keys.length) {
      state.gateOpen = true;
      sfx.gateOpen();
      announce('The EXIT gate swings open — follow the gold star on your map!');
    } else {
      announce(`Key ${state.collectedKeys.size} of ${state.keys.length}. The gate still holds.`);
    }
  }
  if (cell === state.exit) {
    if (state.gateOpen) winLevel();
    else announce(`Locked. ${state.keys.length - state.collectedKeys.size} key(s) still hide in the maze.`);
  }
}

function winLevel() {
  state.screen = 'won';
  const timeBonus = Math.round(state.lanternLeft) * 5;
  const parBonus = Math.max(0, (state.par * 2 - state.moves)) * 2;
  state.score += 500 + timeBonus + parBonus;
  state.stars = state.moves <= state.par * 1.6 && state.hintsUsed === 0 ? 3
    : state.moves <= state.par * 2.4 ? 2 : 1;
  burst(state.exit, '#4de8c2', 40);
  sfx.win();
  announce(`Escaped ${state.levelName}! Score ${state.score}.`);
}

function loseLevel() {
  state.screen = 'lost';
  sfx.lose();
  announce('The lantern died. The maze keeps its secrets — this time.');
}

export function useHint() {
  if (state.screen !== 'playing') return;
  const target = state.gateOpen
    ? state.exit
    : state.keys.find((key) => !state.collectedKeys.has(key)) || state.exit;
  const path = solvePath(state.maze, state.player, target);
  if (!path.length) return;
  state.hintPath = path.slice(0, 14);
  state.hintUntil = performance.now() + HINT_SECONDS * 1000;
  state.hintsUsed++;
  state.lanternLeft -= DIFFICULTIES[state.difficulty].hintCost;
  sfx.hint();
  announce(`Hint lit for ${HINT_SECONDS}s (−${DIFFICULTIES[state.difficulty].hintCost}s lantern). Follow the violet lights.`);
}

function doAction(id) {
  ensureAudio();
  if (id.startsWith('difficulty:')) {
    state.difficulty = id.split(':')[1];
    startLevel(state.levelIndex);
    return;
  }
  switch (id) {
    case 'start':
      state.score = 0;
      startLevel(0);
      state.screen = 'playing';
      break;
    case 'next':
      startLevel(state.levelIndex + 1 >= LEVELS.length ? 0 : state.levelIndex + 1);
      if (state.levelIndex === 0) state.score = 0;
      state.screen = 'playing';
      break;
    case 'retry':
    case 'restart':
      startLevel(state.levelIndex);
      state.screen = 'playing';
      break;
    case 'hint': useHint(); break;
    case 'pause':
      if (state.screen === 'playing') state.screen = 'paused';
      else if (state.screen === 'paused') state.screen = 'playing';
      break;
    case 'resume': state.screen = 'playing'; break;
    case 'mute':
      state.muted = toggleMute();
      announce(state.muted ? 'Sound off.' : 'Sound on.');
      break;
    case 'title':
      state.screen = 'title';
      startLevel(state.levelIndex);
      break;
    case 'confirm':
      if (state.screen === 'title') doAction('start');
      else if (state.screen === 'won') doAction('next');
      else if (state.screen === 'lost') doAction('retry');
      else if (state.screen === 'paused') doAction('resume');
      break;
  }
}

attachInput(canvas, {
  move: (dir) => { ensureAudio(); tryMove(dir); },
  hold: (dir) => { heldDir = dir; },
  release: (dir) => { if (heldDir === dir) heldDir = null; },
  action: doAction,
  click: (px, py) => {
    ensureAudio();
    for (const b of layoutButtons(layout, state)) {
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        doAction(b.id);
        return;
      }
    }
    if (state.screen !== 'playing') return;
    const cell = cellFromPoint(layout, state.maze, px, py);
    if (!cell) return;
    const dx = cell.x - state.player.x;
    const dy = cell.y - state.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      tryMove(dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north');
    }
  },
});

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (state.screen === 'playing') {
    state.elapsed += dt;
    state.lanternLeft -= dt;
    const second = Math.ceil(state.lanternLeft);
    if (second !== lastTickSecond && second <= 10 && second > 0) sfx.tick();
    lastTickSecond = second;
    if (state.lanternLeft <= 0) {
      state.lanternLeft = 0;
      loseLevel();
    }
    if (!anim && heldDir) tryMove(heldDir);
  }

  if (anim) {
    const t = Math.min(1, (now - anim.start) / anim.ms);
    const ease = anim.bump ? Math.sin(t * Math.PI) : 1 - (1 - t) * (1 - t);
    state.renderX = anim.fromX + (anim.toX - anim.fromX) * ease;
    state.renderY = anim.fromY + (anim.toY - anim.fromY) * ease;
    if (t >= 1) {
      state.renderX = state.player.x;
      state.renderY = state.player.y;
      anim = null;
    }
  }

  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  drawScene(ctx, layout, state, now);
  requestAnimationFrame(frame);
}

startLevel(0);
applyShot(params.get('shot'), state, { startLevel, tryMove, useHint, doAction });
requestAnimationFrame(frame);
