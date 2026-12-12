// Maze carving and solving. A maze is a grid of cells; each cell carries
// four wall flags (N/E/S/W). Five generators carve five flavours of maze,
// a braid pass knocks out a few walls to make loops worth routing through,
// and a breadth-first solver powers hints, par scores and key placement.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function blankGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
    }
  }
  return { cols, rows, cells };
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

function carve(maze, cell, dir) {
  const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
  if (!next) return null;
  cell[dir.wall] = false;
  next[dir.opposite] = false;
  return next;
}

function neighbours(maze, cell) {
  const out = [];
  for (const dir of DIRS) {
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    if (next) out.push({ dir, next });
  }
  return out;
}

// Depth-first carving: one long river of corridor with tributary dead ends.
function carveBacktracker(maze, rng) {
  const start = cellAt(maze, 0, 0);
  start.seen = true;
  const stack = [start];
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = neighbours(maze, cell).filter(({ next }) => !next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { dir, next } = rng.pick(options);
    carve(maze, cell, dir);
    next.seen = true;
    stack.push(next);
  }
}

// Prim's: grow the maze from a frontier of candidate walls.
function carvePrim(maze, rng) {
  const start = cellAt(maze, rng.int(maze.cols), rng.int(maze.rows));
  start.seen = true;
  let frontier = neighbours(maze, start).map(({ dir, next }) => ({ from: start, dir, next }));
  while (frontier.length) {
    const index = rng.int(frontier.length);
    const { from, dir, next } = frontier[index];
    frontier.splice(index, 1);
    if (next.seen) continue;
    carve(maze, from, dir);
    next.seen = true;
    for (const step of neighbours(maze, next)) {
      if (!step.next.seen) frontier.push({ from: next, dir: step.dir, next: step.next });
    }
  }
}

// Kruskal's: shuffle every interior wall, keep the ones joining two regions.
function carveKruskal(maze, rng) {
  const parent = maze.cells.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const walls = [];
  for (const cell of maze.cells) {
    for (const dir of [DIRS[1], DIRS[2]]) {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next) walls.push({ cell, dir, next });
    }
  }
  for (const { cell, dir, next } of rng.shuffle(walls)) {
    const a = find(cell.y * maze.cols + cell.x);
    const b = find(next.y * maze.cols + next.x);
    if (a === b) continue;
    parent[a] = b;
    carve(maze, cell, dir);
  }
  for (const cell of maze.cells) cell.seen = true;
}

// Aldous–Broder: a drunkard's random walk carves only into new cells.
function carveAldous(maze, rng) {
  let cell = cellAt(maze, rng.int(maze.cols), rng.int(maze.rows));
  cell.seen = true;
  let remaining = maze.cols * maze.rows - 1;
  let guard = remaining * 60;
  while (remaining > 0 && guard-- > 0) {
    const { dir, next } = rng.pick(neighbours(maze, cell));
    if (!next.seen) {
      carve(maze, cell, dir);
      next.seen = true;
      remaining--;
    }
    cell = next;
  }
  if (remaining > 0) carveBacktracker(maze, rng); // never ship a broken maze
}

// Eller's: row by row, each row's cells join sets and drop passages down.
function carveEller(maze, rng) {
  let sets = new Array(maze.cols).fill(0);
  let nextSet = 1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) if (!sets[x]) sets[x] = nextSet++;
    const lastRow = y === maze.rows - 1;
    for (let x = 0; x < maze.cols - 1; x++) {
      const join = sets[x] !== sets[x + 1] && (lastRow || rng.next() < 0.55);
      if (!join) continue;
      carve(maze, cellAt(maze, x, y), DIRS[1]);
      const from = sets[x + 1];
      sets = sets.map((s) => (s === from ? sets[x] : s));
    }
    if (lastRow) break;
    const members = new Map();
    sets.forEach((s, x) => {
      if (!members.has(s)) members.set(s, []);
      members.get(s).push(x);
    });
    const below = new Array(maze.cols).fill(0);
    for (const xs of members.values()) {
      const drops = rng.shuffle(xs).slice(0, 1 + rng.int(Math.max(1, Math.ceil(xs.length / 2))));
      for (const x of drops) {
        carve(maze, cellAt(maze, x, y), DIRS[2]);
        below[x] = sets[x];
      }
    }
    sets = below;
  }
  for (const cell of maze.cells) cell.seen = true;
}

const GENERATORS = {
  backtracker: carveBacktracker,
  prim: carvePrim,
  kruskal: carveKruskal,
  aldous: carveAldous,
  eller: carveEller,
};

// Knock out walls at some dead ends so wrong turns can loop back instead
// of always forcing a full retreat — routing becomes a real choice.
function braid(maze, rng, fraction) {
  for (const cell of maze.cells) {
    const open = DIRS.filter((dir) => !cell[dir.wall]);
    if (open.length !== 1 || rng.next() > fraction) continue;
    const closed = neighbours(maze, cell).filter(({ dir }) => cell[dir.wall]);
    if (closed.length) carve(maze, cell, rng.pick(closed).dir);
  }
}

export function generateMaze(cols, rows, algorithm, rng) {
  const maze = blankGrid(cols, rows);
  (GENERATORS[algorithm] || carveBacktracker)(maze, rng);
  braid(maze, rng, 0.35);
  for (const cell of maze.cells) cell.seen = false;
  return maze;
}

// Breadth-first distances from one cell; Infinity where unreachable.
export function distancesFrom(maze, start) {
  const dist = new Array(maze.cols * maze.rows).fill(Infinity);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cell.y * maze.cols + cell.x];
    for (const dir of DIRS) {
      if (cell[dir.wall]) continue;
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && dist[next.y * maze.cols + next.x] === Infinity) {
        dist[next.y * maze.cols + next.x] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest path as a list of cells, start and goal included.
export function solvePath(maze, start, goal) {
  const prev = new Map();
  const queue = [start];
  prev.set(start, null);
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell === goal) break;
    for (const dir of DIRS) {
      if (cell[dir.wall]) continue;
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && !prev.has(next)) {
        prev.set(next, cell);
        queue.push(next);
      }
    }
  }
  if (!prev.has(goal)) return [];
  const path = [];
  for (let cell = goal; cell; cell = prev.get(cell)) path.push(cell);
  return path.reverse();
}

// The exit is the cell farthest from the start; keys hide in dead ends far
// from both, so collecting them bends the route instead of padding it.
export function placeExitAndKeys(maze, start, keyCount, rng) {
  const fromStart = distancesFrom(maze, start);
  let exit = start;
  for (const cell of maze.cells) {
    if (fromStart[cell.y * maze.cols + cell.x] > fromStart[exit.y * maze.cols + exit.x]) exit = cell;
  }
  const fromExit = distancesFrom(maze, exit);
  const deadEnds = maze.cells.filter((cell) =>
    cell !== start && cell !== exit &&
    DIRS.filter((dir) => !cell[dir.wall]).length === 1);
  const scored = (deadEnds.length >= keyCount ? deadEnds : maze.cells)
    .filter((cell) => cell !== start && cell !== exit)
    .map((cell) => ({
      cell,
      score: Math.min(fromStart[cell.y * maze.cols + cell.x], fromExit[cell.y * maze.cols + cell.x])
        + rng.next() * 6,
    }))
    .sort((a, b) => b.score - a.score);
  const keys = [];
  for (const { cell } of scored) {
    if (keys.length >= keyCount) break;
    if (keys.every((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) > 4)) keys.push(cell);
  }
  while (keys.length < keyCount && scored.length) keys.push(scored[keys.length].cell);
  return { exit, keys, par: fromStart[exit.y * maze.cols + exit.x] };
}

export function scatterCoins(maze, count, reserved, rng) {
  const free = maze.cells.filter((cell) => !reserved.has(cell));
  return rng.shuffle(free).slice(0, count);
}
