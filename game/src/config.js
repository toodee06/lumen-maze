// Lumen Maze — tuning, palette and level table.
// Every level names the maze algorithm that carves it, so the run teaches
// the player five different kinds of labyrinth as it gets harder.

export const PALETTE = {
  ink: '#0a0e1a',        // page background
  panel: '#121830',      // HUD panels
  panelEdge: '#2a3468',
  floor: '#1b2247',      // explored corridor
  floorDim: '#141a38',   // corridor at the edge of lantern light
  wall: '#3d4a9e',       // wall face
  wallTop: '#5a6cd6',    // wall cap highlight
  wallShadow: '#232c5e',
  fog: '#070a16',        // unexplored darkness
  gold: '#ffc94d',       // keys, coins, exit gate
  goldDeep: '#e09a1f',
  mint: '#4de8c2',       // player lantern glow
  rose: '#ff6b8a',       // danger / wrong turns
  violet: '#b18cff',     // hint path
  text: '#eef1ff',
  textDim: '#9aa6d8',
};

export const DIFFICULTIES = {
  wanderer: { label: 'Wanderer', lantern: 1.5, fogRadius: 3.6, hintCost: 5, keys: 1 },
  cartographer: { label: 'Cartographer', lantern: 1.0, fogRadius: 2.9, hintCost: 10, keys: 2 },
  spelunker: { label: 'Spelunker', lantern: 0.72, fogRadius: 2.3, hintCost: 15, keys: 3 },
};

// cols/rows are maze cells. lanternSeconds is the base burn time before the
// difficulty multiplier; par is the move count a clean run should beat.
export const LEVELS = [
  { name: 'The Foyer of Maps', algorithm: 'backtracker', cols: 13, rows: 9, lanternSeconds: 90, coins: 6 },
  { name: 'Primrose Hedges', algorithm: 'prim', cols: 17, rows: 11, lanternSeconds: 110, coins: 8 },
  { name: 'Kruskal Quarry', algorithm: 'kruskal', cols: 21, rows: 13, lanternSeconds: 130, coins: 10 },
  { name: 'The Drunkard\'s Atlas', algorithm: 'aldous', cols: 25, rows: 15, lanternSeconds: 150, coins: 12 },
  { name: 'Eller\'s Deep Archive', algorithm: 'eller', cols: 29, rows: 17, lanternSeconds: 175, coins: 14 },
  { name: 'The Lumen Vault', algorithm: 'backtracker', cols: 33, rows: 19, lanternSeconds: 200, coins: 16 },
];

export const ALGORITHM_NOTES = {
  backtracker: 'Recursive backtracker — long winding corridors, few junctions.',
  prim: 'Prim\'s algorithm — many short branches, a hedge of dead ends.',
  kruskal: 'Kruskal\'s algorithm — even, impartial, no favourite direction.',
  aldous: 'Aldous–Broder — carved by a random walk, unbiased and wild.',
  eller: 'Eller\'s algorithm — built row by row, tight horizontal runs.',
};

export const MOVE_MS = 130;          // one cell of travel
export const BUMP_MS = 90;           // wall bump shake
export const HINT_SECONDS = 4;       // how long a hint path stays lit
export const COIN_TIME_BONUS = 3;    // lantern seconds per coin
export const KEY_TIME_BONUS = 8;     // lantern seconds per key
