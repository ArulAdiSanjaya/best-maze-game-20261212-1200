// Maze growing and route-finding.
//
// A garden is a logical grid of cells joined by carved passages, expanded
// to a tile grid (2*cols+1 by 2*rows+1) where odd tiles are cell floors,
// even tiles are hedge unless a passage was carved through them. Movement,
// collision, click-to-walk and wraith patrols all read the tile grid.

import { makeRng } from './rng.js';

export const TILE_WALL = 1;
export const TILE_FLOOR = 0;

const DIRS = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];

export function tileIndex(maze, tx, ty) {
  return ty * maze.tileW + tx;
}

export function isWall(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.tileW || ty >= maze.tileH) return true;
  return maze.tiles[tileIndex(maze, tx, ty)] === TILE_WALL;
}

export function cellToTile(cx, cy) {
  return { tx: cx * 2 + 1, ty: cy * 2 + 1 };
}

export function tileToCell(tx, ty) {
  return { cx: Math.floor(tx / 2), cy: Math.floor(ty / 2) };
}

// Recursive-backtracker carve, then braid: knock out a share of the
// remaining inner walls so the garden has loops and a wrong turn can be
// escaped without backtracking the whole way.
function carveCells(cols, rows, braid, rng) {
  const visited = new Uint8Array(cols * rows);
  const open = new Set(); // "x,y>nx,ny" passages between cells
  const key = (x, y, nx, ny) => `${x},${y}>${nx},${ny}`;
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ x: cur.x + d.dx, y: cur.y + d.dy }))
      .filter((n) => n.x >= 0 && n.y >= 0 && n.x < cols && n.y < rows && !visited[n.y * cols + n.x]);
    if (!options.length) { stack.pop(); continue; }
    const next = rng.pick(options);
    open.add(key(cur.x, cur.y, next.x, next.y));
    open.add(key(next.x, next.y, cur.x, cur.y));
    visited[next.y * cols + next.x] = 1;
    stack.push(next);
  }
  if (braid > 0) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        for (const d of [DIRS[1], DIRS[2]]) {
          const nx = x + d.dx, ny = y + d.dy;
          if (nx >= cols || ny >= rows) continue;
          if (!open.has(key(x, y, nx, ny)) && rng.next() < braid) {
            open.add(key(x, y, nx, ny));
            open.add(key(nx, ny, x, y));
          }
        }
      }
    }
  }
  return open;
}

function expandToTiles(cols, rows, open) {
  const tileW = cols * 2 + 1;
  const tileH = rows * 2 + 1;
  const tiles = new Uint8Array(tileW * tileH).fill(TILE_WALL);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const { tx, ty } = cellToTile(x, y);
      tiles[ty * tileW + tx] = TILE_FLOOR;
      for (const d of DIRS) {
        if (open.has(`${x},${y}>${x + d.dx},${y + d.dy}`)) {
          tiles[(ty + d.dy) * tileW + (tx + d.dx)] = TILE_FLOOR;
        }
      }
    }
  }
  return { tiles, tileW, tileH };
}

// Breadth-first distances over floor tiles from one tile. Used to place the
// gate far away, shards in far dead ends, and to route click-to-walk.
export function bfsDistances(maze, startTx, startTy) {
  const dist = new Int32Array(maze.tileW * maze.tileH).fill(-1);
  const queue = [tileIndex(maze, startTx, startTy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    const tx = idx % maze.tileW;
    const ty = Math.floor(idx / maze.tileW);
    for (const d of DIRS) {
      const nx = tx + d.dx, ny = ty + d.dy;
      if (isWall(maze, nx, ny)) continue;
      const nIdx = tileIndex(maze, nx, ny);
      if (dist[nIdx] !== -1) continue;
      dist[nIdx] = dist[idx] + 1;
      queue.push(nIdx);
    }
  }
  return dist;
}

// Shortest tile path (list of tile centres) or null when unreachable.
export function findPath(maze, fromTx, fromTy, toTx, toTy) {
  if (isWall(maze, toTx, toTy)) return null;
  const prev = new Int32Array(maze.tileW * maze.tileH).fill(-2);
  const start = tileIndex(maze, fromTx, fromTy);
  const goal = tileIndex(maze, toTx, toTy);
  prev[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    if (idx === goal) break;
    const tx = idx % maze.tileW;
    const ty = Math.floor(idx / maze.tileW);
    for (const d of DIRS) {
      const nx = tx + d.dx, ny = ty + d.dy;
      if (isWall(maze, nx, ny)) continue;
      const nIdx = tileIndex(maze, nx, ny);
      if (prev[nIdx] !== -2) continue;
      prev[nIdx] = idx;
      queue.push(nIdx);
    }
  }
  if (prev[goal] === -2) return null;
  const path = [];
  for (let idx = goal; idx !== -1; idx = prev[idx]) {
    path.push({ tx: idx % maze.tileW, ty: Math.floor(idx / maze.tileW) });
  }
  return path.reverse();
}

function deadEndCells(maze, open) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      let degree = 0;
      for (const d of DIRS) if (open.has(`${x},${y}>${x + d.dx},${y + d.dy}`)) degree++;
      if (degree === 1) ends.push({ cx: x, cy: y });
    }
  }
  return ends;
}

// Grow one whole garden: hedge, start, Dawn Gate, shards, fireflies, thorn
// patches and wraith posts, all placed by walking distance from the start
// so the good things sit where a wrong turn would have taken you anyway.
export function growGarden(level, seedText) {
  const rng = makeRng(seedText);
  const open = carveCells(level.cols, level.rows, level.braid, rng);
  const { tiles, tileW, tileH } = expandToTiles(level.cols, level.rows, open);
  const maze = {
    cols: level.cols, rows: level.rows, tiles, tileW, tileH,
    open, rng, level,
  };

  const startCell = { cx: 0, cy: level.rows - 1 };
  const startTile = cellToTile(startCell.cx, startCell.cy);
  maze.start = { ...startCell, ...startTile };
  const dist = bfsDistances(maze, startTile.tx, startTile.ty);
  const cellDist = (cx, cy) => {
    const t = cellToTile(cx, cy);
    return dist[tileIndex(maze, t.tx, t.ty)];
  };

  // The Dawn Gate: the farthest cell from the start, biased to the top so
  // the run reads as a climb toward dawn.
  let gate = { cx: level.cols - 1, cy: 0 };
  let bestScore = -1;
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const score = cellDist(x, y) + (level.rows - y) * 0.6;
      if (score > bestScore) { bestScore = score; gate = { cx: x, cy: y }; }
    }
  }
  maze.gate = { ...gate, ...cellToTile(gate.cx, gate.cy) };

  const taken = new Set([`${startCell.cx},${startCell.cy}`, `${gate.cx},${gate.cy}`]);
  const claim = (cell) => taken.add(`${cell.cx},${cell.cy}`);
  const free = (cell) => !taken.has(`${cell.cx},${cell.cy}`);

  // Shards: far dead ends first, spread apart so no two share a corner.
  const ends = deadEndCells(maze, open)
    .filter(free)
    .sort((a, b) => cellDist(b.cx, b.cy) - cellDist(a.cx, a.cy));
  maze.shards = [];
  for (const cell of ends) {
    if (maze.shards.length >= level.shards) break;
    const spread = maze.shards.every(
      (s) => Math.abs(s.cx - cell.cx) + Math.abs(s.cy - cell.cy) >= 5,
    );
    if (!spread) continue;
    maze.shards.push({ ...cell, ...cellToTile(cell.cx, cell.cy), taken: false });
    claim(cell);
  }
  // If the garden grew too few dead ends, top up with far free cells.
  if (maze.shards.length < level.shards) {
    const far = [];
    for (let y = 0; y < level.rows; y++) {
      for (let x = 0; x < level.cols; x++) {
        if (free({ cx: x, cy: y })) far.push({ cx: x, cy: y, d: cellDist(x, y) });
      }
    }
    far.sort((a, b) => b.d - a.d);
    for (const cell of far) {
      if (maze.shards.length >= level.shards) break;
      maze.shards.push({ cx: cell.cx, cy: cell.cy, ...cellToTile(cell.cx, cell.cy), taken: false });
      claim(cell);
    }
  }

  // Fireflies: the consolation prize in the dead ends you did not need.
  const flySpots = rng.shuffle(ends.filter(free));
  maze.fireflies = flySpots.slice(0, level.fireflies).map((cell, i) => {
    claim(cell);
    return { ...cell, ...cellToTile(cell.cx, cell.cy), taken: false, phase: i * 1.37 };
  });

  // Thorn patches on through-routes: shortcuts that bite your ankles.
  const through = [];
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const cell = { cx: x, cy: y };
      if (free(cell) && cellDist(x, y) > 8) through.push(cell);
    }
  }
  maze.thorns = rng.shuffle(through).slice(0, level.thorns).map((cell) => {
    claim(cell);
    return { ...cell, ...cellToTile(cell.cx, cell.cy) };
  });

  // Wraith posts: mid-to-far cells, spread out, never on top of the start.
  const posts = rng.shuffle(through.filter(free));
  maze.wraithPosts = [];
  for (const cell of posts) {
    if (maze.wraithPosts.length >= level.wraiths) break;
    const spread = maze.wraithPosts.every(
      (p) => Math.abs(p.cx - cell.cx) + Math.abs(p.cy - cell.cy) >= 6,
    );
    if (!spread) continue;
    maze.wraithPosts.push({ ...cell, ...cellToTile(cell.cx, cell.cy) });
    claim(cell);
  }

  maze.parSteps = Math.max(1, Math.round(cellDist(gate.cx, gate.cy) / 2));
  return maze;
}
