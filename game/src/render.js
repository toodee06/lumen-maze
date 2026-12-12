// All drawing: the foggy maze, the lantern light, the map that fills in
// as you explore, the HUD, and the title / pause / win / lose screens.
// Pure canvas 2D, no images — every wall, key and coin is drawn here.

import { PALETTE, DIFFICULTIES, ALGORITHM_NOTES } from './config.js';
import { cellAt } from './maze.js';

export function computeLayout(width, height) {
  const topBar = 64;
  const sideW = Math.max(210, Math.min(300, width * 0.24));
  const mazeArea = { x: 16, y: topBar + 12, w: width - sideW - 44, h: height - topBar - 28 };
  const side = { x: width - sideW - 16, y: topBar + 12, w: sideW, h: height - topBar - 28 };
  return { width, height, topBar, mazeArea, side };
}

export function mazeGeometry(layout, maze) {
  const cell = Math.floor(Math.min(layout.mazeArea.w / maze.cols, layout.mazeArea.h / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    ox: layout.mazeArea.x + (layout.mazeArea.w - w) / 2,
    oy: layout.mazeArea.y + (layout.mazeArea.h - h) / 2,
    w, h,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Buttons the mouse can press, by screen. Input hit-tests the same list.
export function layoutButtons(layout, state) {
  const buttons = [];
  const add = (id, x, y, w, h, label) => buttons.push({ id, x, y, w, h, label });
  if (state.screen === 'title') {
    const cx = layout.width / 2;
    Object.keys(DIFFICULTIES).forEach((key, i) => {
      add(`difficulty:${key}`, cx - 240 + i * 165, layout.height * 0.62, 150, 44, DIFFICULTIES[key].label);
    });
    add('start', cx - 110, layout.height * 0.62 + 64, 220, 52, '▶  Enter the maze');
  } else if (state.screen === 'playing' || state.screen === 'paused') {
    const labels = [
      ['hint', '💡 Hint (H)'], ['pause', state.screen === 'paused' ? '▶ Resume' : '⏸ Pause'],
      ['restart', '↻ Restart'], ['mute', state.muted ? '🔇 Muted' : '🔊 Sound'],
    ];
    labels.forEach(([id, label], i) => {
      add(id, layout.side.x, layout.side.y + layout.side.h - 196 + i * 48, layout.side.w, 40, label);
    });
    if (state.screen === 'paused') {
      add('resume', layout.width / 2 - 110, layout.height / 2 + 30, 220, 50, '▶  Keep exploring');
      add('title', layout.width / 2 - 110, layout.height / 2 + 92, 220, 44, 'Back to title');
    }
  } else if (state.screen === 'won' || state.screen === 'lost') {
    const cx = layout.width / 2;
    add(state.screen === 'won' ? 'next' : 'retry', cx - 230, layout.height * 0.68, 220, 52,
      state.screen === 'won' ? (state.levelIndex + 1 >= state.levelCount ? '▶  Play again' : '▶  Next maze') : '↻  Try again');
    add('title', cx + 10, layout.height * 0.68, 220, 52, 'Title screen');
  }
  return buttons;
}

function drawButtons(ctx, layout, state) {
  for (const b of layoutButtons(layout, state)) {
    const active = b.id === `difficulty:${state.difficulty}` || b.id === 'start' || b.id === 'next' || b.id === 'retry';
    ctx.fillStyle = active ? PALETTE.gold : '#1d2650';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = active ? PALETTE.goldDeep : PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 16, active ? '#241a02' : PALETTE.text, 'center', '700');
  }
}

function drawKey(ctx, cx, cy, r, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.28);
  ctx.beginPath();
  ctx.arc(cx - r * 0.45, cy - r * 0.45, r * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.1, cy - r * 0.1);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.85);
  ctx.moveTo(cx + r * 0.45, cy + r * 0.45);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.1);
  ctx.moveTo(cx + r * 0.7, cy + r * 0.7);
  ctx.lineTo(cx + r * 1.05, cy + r * 0.35);
  ctx.stroke();
}

function drawGate(ctx, x, y, cell, open, now) {
  const pulse = 0.75 + 0.25 * Math.sin(now / 280);
  ctx.save();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = open ? 26 * pulse : 8;
  ctx.strokeStyle = open ? PALETTE.gold : '#8a6a2a';
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.beginPath();
  ctx.moveTo(x + cell * 0.18, y + cell * 0.92);
  ctx.lineTo(x + cell * 0.18, y + cell * 0.42);
  ctx.arc(x + cell / 2, y + cell * 0.42, cell * 0.32, Math.PI, 0);
  ctx.lineTo(x + cell * 0.82, y + cell * 0.92);
  ctx.stroke();
  ctx.restore();
  if (!open) {
    ctx.fillStyle = '#8a6a2a';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + cell * (0.34 + i * 0.16), y + cell * 0.34, cell * 0.05, cell * 0.58);
    }
  }
  text(ctx, open ? 'EXIT' : 'LOCKED', x + cell / 2, y + cell * 0.16, Math.max(9, cell * 0.24),
    open ? PALETTE.gold : PALETTE.textDim, 'center', '800');
}

function visibility(state, cell) {
  const dx = cell.x - state.player.x;
  const dy = cell.y - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= state.fogRadius) return 1 - dist / (state.fogRadius + 1.6);
  return state.explored.has(cell) ? 0.34 : 0;
}

function drawMaze(ctx, layout, state, now) {
  const { maze } = state;
  const g = mazeGeometry(layout, maze);
  panel(ctx, g.ox - 10, g.oy - 10, g.w + 20, g.h + 20);
  ctx.fillStyle = PALETTE.fog;
  ctx.fillRect(g.ox, g.oy, g.w, g.h);

  for (const cell of maze.cells) {
    const vis = visibility(state, cell);
    if (vis <= 0) continue;
    const x = g.ox + cell.x * g.cell;
    const y = g.oy + cell.y * g.cell;
    ctx.globalAlpha = Math.min(1, vis + 0.25);
    ctx.fillStyle = (cell.x + cell.y) % 2 ? PALETTE.floor : PALETTE.floorDim;
    ctx.fillRect(x, y, g.cell, g.cell);
    ctx.globalAlpha = 1;
  }

  // Breadcrumb trail of where the cartographer has walked.
  ctx.fillStyle = 'rgba(77,232,194,0.35)';
  for (const cell of state.trail) {
    if (visibility(state, cell) <= 0) continue;
    ctx.beginPath();
    ctx.arc(g.ox + (cell.x + 0.5) * g.cell, g.oy + (cell.y + 0.5) * g.cell, Math.max(1.6, g.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }

  // Hint path: violet lanterns lighting the way for a few seconds.
  if (state.hintPath && now < state.hintUntil) {
    state.hintPath.forEach((cell, i) => {
      const wave = 0.55 + 0.45 * Math.sin(now / 160 - i * 0.55);
      ctx.fillStyle = `rgba(177,140,255,${0.35 + 0.5 * wave})`;
      ctx.beginPath();
      ctx.arc(g.ox + (cell.x + 0.5) * g.cell, g.oy + (cell.y + 0.5) * g.cell,
        Math.max(2.5, g.cell * 0.16 * wave), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (const coin of state.coins) {
    if (state.collectedCoins.has(coin) || visibility(state, coin) <= 0) continue;
    const cx = g.ox + (coin.x + 0.5) * g.cell;
    const cy = g.oy + (coin.y + 0.5) * g.cell + Math.sin(now / 300 + coin.x) * g.cell * 0.05;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(cx, cy, g.cell * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '✦', cx, cy, g.cell * 0.24, '#7a5200', 'center', '800');
  }

  for (const key of state.keys) {
    if (state.collectedKeys.has(key) || visibility(state, key) <= 0) continue;
    const cx = g.ox + (key.x + 0.5) * g.cell;
    const cy = g.oy + (key.y + 0.5) * g.cell;
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 16;
    drawKey(ctx, cx, cy, g.cell * 0.34, PALETTE.gold);
    ctx.restore();
  }

  if (visibility(state, state.exit) > 0 || state.gateOpen) {
    drawGate(ctx, g.ox + state.exit.x * g.cell, g.oy + state.exit.y * g.cell,
      g.cell, state.gateOpen, now);
  }

  // Walls last, with a lit cap so corridors read instantly.
  const wallW = Math.max(3, g.cell * 0.16);
  for (const cell of maze.cells) {
    const vis = visibility(state, cell);
    if (vis <= 0) continue;
    const x = g.ox + cell.x * g.cell;
    const y = g.oy + cell.y * g.cell;
    ctx.globalAlpha = Math.min(1, vis + 0.3);
    ctx.fillStyle = PALETTE.wallShadow;
    if (cell.n) ctx.fillRect(x - wallW / 2, y - wallW / 2, g.cell + wallW, wallW);
    if (cell.w) ctx.fillRect(x - wallW / 2, y - wallW / 2, wallW, g.cell + wallW);
    if (cell.s) ctx.fillRect(x - wallW / 2, y + g.cell - wallW / 2, g.cell + wallW, wallW);
    if (cell.e) ctx.fillRect(x + g.cell - wallW / 2, y - wallW / 2, wallW, g.cell + wallW);
    ctx.fillStyle = PALETTE.wallTop;
    const cap = Math.max(1.2, wallW * 0.38);
    if (cell.n) ctx.fillRect(x - wallW / 2, y - wallW / 2, g.cell + wallW, cap);
    if (cell.w) ctx.fillRect(x - wallW / 2, y - wallW / 2, cap, g.cell + wallW);
    ctx.globalAlpha = 1;
  }

  drawPlayer(ctx, g, state, now);
  drawParticles(ctx, g, state);
  return g;
}

function drawPlayer(ctx, g, state, now) {
  const px = g.ox + (state.renderX + 0.5) * g.cell;
  const py = g.oy + (state.renderY + 0.5) * g.cell;
  const glow = ctx.createRadialGradient(px, py, g.cell * 0.2, px, py, g.cell * (state.fogRadius + 0.6));
  glow.addColorStop(0, 'rgba(255,214,120,0.34)');
  glow.addColorStop(0.55, 'rgba(255,190,90,0.12)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(g.ox, g.oy, g.w, g.h);

  const bob = Math.sin(now / 220) * g.cell * 0.03;
  ctx.save();
  ctx.shadowColor = PALETTE.mint;
  ctx.shadowBlur = 18;
  ctx.fillStyle = PALETTE.mint;
  ctx.beginPath();
  ctx.arc(px, py + bob, g.cell * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#0b2e26';
  const look = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[state.facing] || [1, 0];
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + look[0] * g.cell * 0.1 + side * g.cell * 0.11 * (look[1] ? 1 : 0.4),
      py + bob + look[1] * g.cell * 0.1 + side * g.cell * 0.11 * (look[0] ? 1 : 0.4),
      Math.max(1.6, g.cell * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  // The little lantern the cartographer carries.
  const lx = px + look[0] * g.cell * 0.42;
  const ly = py + bob + g.cell * 0.18;
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, lx - g.cell * 0.09, ly - g.cell * 0.13, g.cell * 0.18, g.cell * 0.26, 3);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawParticles(ctx, g, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(g.ox + (p.x + 0.5) * g.cell, g.oy + (p.y + 0.5) * g.cell, Math.max(1.5, g.cell * 0.07 * p.life), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The cartographer's map: blank parchment that inks in cell by cell.
function drawMinimap(ctx, layout, state, now) {
  const { side } = layout;
  const { maze } = state;
  text(ctx, '🗺  YOUR MAP', side.x + 4, side.y + 16, 15, PALETTE.text, 'left', '800');
  const pct = Math.round((state.explored.size / maze.cells.length) * 100);
  text(ctx, `${pct}% charted`, side.x + side.w - 4, side.y + 16, 14, PALETTE.mint, 'right', '700');

  const mapH = Math.min(side.h * 0.42, side.w * (maze.rows / maze.cols));
  const cell = Math.min(side.w / maze.cols, mapH / maze.rows);
  const ox = side.x + (side.w - cell * maze.cols) / 2;
  const oy = side.y + 34;
  ctx.fillStyle = '#0d1230';
  roundRect(ctx, ox - 6, oy - 6, cell * maze.cols + 12, cell * maze.rows + 12, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();

  for (const cellObj of maze.cells) {
    if (!state.explored.has(cellObj)) continue;
    const x = ox + cellObj.x * cell;
    const y = oy + cellObj.y * cell;
    ctx.fillStyle = '#2c3872';
    ctx.fillRect(x, y, cell, cell);
    ctx.fillStyle = PALETTE.wallTop;
    const w = Math.max(1, cell * 0.22);
    if (cellObj.n) ctx.fillRect(x, y, cell, w);
    if (cellObj.w) ctx.fillRect(x, y, w, cell);
    if (cellObj.s) ctx.fillRect(x, y + cell - w, cell, w);
    if (cellObj.e) ctx.fillRect(x + cell - w, y, w, cell);
  }
  for (const key of state.keys) {
    if (state.collectedKeys.has(key) || !state.explored.has(key)) continue;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(2, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.explored.has(state.exit) || state.gateOpen) {
    const pulse = 0.6 + 0.4 * Math.sin(now / 240);
    ctx.fillStyle = `rgba(255,201,77,${pulse})`;
    ctx.fillRect(ox + state.exit.x * cell, oy + state.exit.y * cell, cell, cell);
    text(ctx, '★', ox + (state.exit.x + 0.5) * cell, oy + (state.exit.y + 0.5) * cell,
      Math.max(9, cell), '#241a02', 'center', '800');
  }
  ctx.fillStyle = PALETTE.mint;
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * cell, oy + (state.player.y + 0.5) * cell,
    Math.max(2.4, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#06352a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  return oy + cell * maze.rows + 18;
}

function drawSidebar(ctx, layout, state, now) {
  const { side } = layout;
  panel(ctx, side.x - 8, side.y - 8, side.w + 16, side.h + 16);
  let y = drawMinimap(ctx, layout, state, now);
  text(ctx, state.levelName, side.x + 4, y + 8, 16, PALETTE.text, 'left', '800');
  wrapText(ctx, ALGORITHM_NOTES[state.algorithm] || '', side.x + 4, y + 32, side.w - 8, 13, PALETTE.textDim);
  y += 78;
  const rows = [
    ['🔑 Keys', `${state.collectedKeys.size} / ${state.keys.length}`],
    ['✦ Coins', `${state.collectedCoins.size} / ${state.coins.length}`],
    ['👣 Moves', `${state.moves}  (par ${state.par})`],
    ['💡 Hints used', `${state.hintsUsed}`],
    ['↩ Wrong turns', `${state.wrongTurns}`],
  ];
  for (const [label, value] of rows) {
    text(ctx, label, side.x + 4, y, 14, PALETTE.textDim);
    text(ctx, value, side.x + side.w - 4, y, 14, PALETTE.text, 'right', '700');
    y += 24;
  }
  wrapText(ctx, state.message, side.x + 4, layout.side.y + layout.side.h - 224, side.w - 8, 13.5, PALETTE.gold);
}

function wrapText(ctx, value, x, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = value.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += size + 5;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) text(ctx, line, x, cy, size, color);
}

function drawTopBar(ctx, layout, state) {
  panel(ctx, 12, 10, layout.width - 24, layout.topBar - 14);
  text(ctx, '✦ LUMEN MAZE', 28, 35, 22, PALETTE.gold, 'left', '900');
  text(ctx, `Level ${state.levelIndex + 1} / ${state.levelCount} · ${DIFFICULTIES[state.difficulty].label}`,
    252, 35, 15, PALETTE.textDim);

  const frac = Math.max(0, state.lanternLeft / state.lanternTotal);
  const barX = layout.width * 0.42;
  const barW = layout.width * 0.3;
  text(ctx, '🏮', barX - 26, 35, 18, PALETTE.text, 'center');
  ctx.fillStyle = '#0d1230';
  roundRect(ctx, barX, 24, barW, 20, 10);
  ctx.fill();
  ctx.fillStyle = frac < 0.22 ? PALETTE.rose : frac < 0.45 ? '#ffb84d' : PALETTE.gold;
  if (frac > 0.01) {
    roundRect(ctx, barX + 2, 26, (barW - 4) * frac, 16, 8);
    ctx.fill();
  }
  text(ctx, formatTime(state.lanternLeft), barX + barW + 14, 35, 19,
    frac < 0.22 ? PALETTE.rose : PALETTE.text, 'left', '800');
  text(ctx, `⏱ ${formatTime(state.elapsed)}   👣 ${state.moves}   ⭐ ${state.score}`,
    layout.width - 28, 35, 16, PALETTE.text, 'right', '700');
}

function drawOverlay(ctx, layout, title, lines, titleColor = PALETTE.gold) {
  ctx.fillStyle = 'rgba(6,8,20,0.78)';
  ctx.fillRect(0, 0, layout.width, layout.height);
  const cx = layout.width / 2;
  text(ctx, title, cx, layout.height * 0.3, 54, titleColor, 'center', '900');
  lines.forEach((line, i) => {
    text(ctx, line, cx, layout.height * 0.3 + 58 + i * 30, 18, PALETTE.text, 'center', '600');
  });
}

export function drawScene(ctx, layout, state, now) {
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, layout.width, layout.height);
  drawTopBar(ctx, layout, state);
  drawMaze(ctx, layout, state, now);
  drawSidebar(ctx, layout, state, now);

  if (state.screen === 'title') {
    drawOverlay(ctx, layout, '✦ LUMEN MAZE ✦', [
      'The Cartographer\'s Escape',
      'Your lantern is dying. Chart the maze as you walk — the map inks in behind you.',
      'Find every golden key, unlock the glowing EXIT gate, and escape in time.',
      'Move: WASD / arrow keys / swipe / click a neighbouring cell · Hint: H (costs lantern time)',
      'Coins buy lantern seconds. Wrong turns are counted. Dead ends are marked on your map.',
    ]);
  } else if (state.screen === 'paused') {
    drawOverlay(ctx, layout, '⏸ Paused', ['The lantern waits for no one — except now.']);
  } else if (state.screen === 'won') {
    const stars = '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars);
    drawOverlay(ctx, layout, '🏆 You escaped!', [
      `${state.levelName} charted in ${formatTime(state.elapsed)} · ${state.moves} moves (par ${state.par})`,
      `Keys ${state.collectedKeys.size}/${state.keys.length} · Coins ${state.collectedCoins.size}/${state.coins.length} · Hints ${state.hintsUsed} · Wrong turns ${state.wrongTurns}`,
      `Score ${state.score}    ${stars}`,
    ], PALETTE.mint);
  } else if (state.screen === 'lost') {
    drawOverlay(ctx, layout, '🌑 The lantern died', [
      `You charted ${Math.round((state.explored.size / state.maze.cells.length) * 100)}% of ${state.levelName}.`,
      'Coins and keys buy lantern seconds — detour for them early, hint late.',
    ], PALETTE.rose);
  }
  drawButtons(ctx, layout, state);
}

export function cellFromPoint(layout, maze, px, py) {
  const g = mazeGeometry(layout, maze);
  const x = Math.floor((px - g.ox) / g.cell);
  const y = Math.floor((py - g.oy) / g.cell);
  return cellAt(maze, x, y);
}
