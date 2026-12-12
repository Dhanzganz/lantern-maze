// Maze generation + placement + BFS. Pure logic, no DOM.
// Walls are a bitmask per cell: N=1 E=2 S=4 W=8. A perfect maze: exactly one
// path between any two cells (recursive backtracker, seeded).
import { mulberry32, shuffle } from './random.js';

export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [
  { dx: 0, dy: -1, bit: N, opp: S },
  { dx: 1, dy: 0, bit: E, opp: W },
  { dx: 0, dy: 1, bit: S, opp: N },
  { dx: -1, dy: 0, bit: W, opp: E },
];

export function idx(maze, x, y) { return y * maze.w + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.w && y < maze.h; }
export function cellKey(x, y) { return `${x},${y}`; }

function carve(maze, rng) {
  const seen = new Uint8Array(maze.w * maze.h);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = shuffle(rng, DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !seen[idx(maze, nx, ny)];
    }));
    if (!options.length) { stack.pop(); continue; }
    const d = options[0];
    const nx = cur.x + d.dx, ny = cur.y + d.dy;
    maze.walls[idx(maze, cur.x, cur.y)] &= ~d.bit;
    maze.walls[idx(maze, nx, ny)] &= ~d.opp;
    seen[idx(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
}

// BFS distances from (sx,sy). passDoors=false treats every closed door edge as
// a wall. Returns { dist: Int32Array (-1 = unreachable), prev: Int32Array }.
export function bfs(maze, sx, sy, passDoors = true) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const prev = new Int32Array(maze.w * maze.h).fill(-1);
  const q = [idx(maze, sx, sy)];
  dist[q[0]] = 0;
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    const cx = c % maze.w, cy = Math.floor(c / maze.w);
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (!inBounds(maze, nx, ny)) continue;
      if (maze.walls[c] & d.bit) continue; // solid wall
      const door = doorBetween(maze, cx, cy, nx, ny);
      if (door && !door.open && !passDoors) continue;
      const ni = idx(maze, nx, ny);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[c] + 1;
      prev[ni] = c;
      q.push(ni);
    }
  }
  return { dist, prev };
}

// Reconstruct the cell path from a bfs() result to (tx,ty).
export function bfsPath(maze, from, to, passDoors = true) {
  const { dist, prev } = bfs(maze, from.x, from.y, passDoors);
  const ti = idx(maze, to.x, to.y);
  if (dist[ti] === -1) return null;
  const path = [];
  let c = ti;
  while (c !== -1) {
    path.push({ x: c % maze.w, y: Math.floor(c / maze.w) });
    c = prev[c];
  }
  path.reverse();
  return path;
}

export function doorBetween(maze, ax, ay, bx, by) {
  for (const door of maze.doors) {
    if ((door.x1 === ax && door.y1 === ay && door.x2 === bx && door.y2 === by) ||
        (door.x1 === bx && door.y1 === by && door.x2 === ax && door.y2 === ay)) return door;
  }
  return null;
}

export function edgeOpen(maze, x, y, d) {
  if (maze.walls[idx(maze, x, y)] & d.bit) return false;
  const nx = x + d.dx, ny = y + d.dy;
  if (!inBounds(maze, nx, ny)) return false;
  const door = doorBetween(maze, x, y, nx, ny);
  return !door || door.open;
}

function farthestCells(maze, dist, taken, count, minDist, minGap) {
  // Candidates sorted by distance desc; pick greedily with a pairwise gap.
  const cells = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] >= minDist) cells.push({ x: i % maze.w, y: Math.floor(i / maze.w), d: dist[i] });
  }
  cells.sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x);
  const picked = [];
  for (const c of cells) {
    if (taken.has(cellKey(c.x, c.y))) continue;
    if (picked.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < minGap)) continue;
    picked.push(c);
    taken.add(cellKey(c.x, c.y));
    if (picked.length >= count) break;
  }
  return picked;
}

export function generateLevel(cfg) {
  const rng = mulberry32(cfg.seed);
  const maze = {
    ...cfg,
    walls: new Uint8Array(cfg.w * cfg.h).fill(N | E | S | W),
    start: { x: 0, y: 0 },
    exit: null,
    shards: [],
    keys: [],
    doors: [],
    flasks: [],
  };
  carve(maze, rng);

  // 1) Doors first: internal open edges well away from the start, spread out.
  const full = bfs(maze, 0, 0, true);
  const doorCandidates = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      for (const d of [DIRS[1], DIRS[2]]) { // E and S only: each edge once
        const nx = x + d.dx, ny = y + d.dy;
        if (!inBounds(maze, nx, ny)) continue;
        if (maze.walls[idx(maze, x, y)] & d.bit) continue;
        const dd = Math.min(full.dist[idx(maze, x, y)], full.dist[idx(maze, nx, ny)]);
        if (dd >= 8) doorCandidates.push({ x1: x, y1: y, x2: nx, y2: ny, d: dd });
      }
    }
  }
  shuffle(rng, doorCandidates);
  doorCandidates.sort((a, b) => b.d - a.d);
  for (const c of doorCandidates) {
    if (maze.doors.length >= cfg.doors) break;
    if (maze.doors.some((dr) => Math.abs(dr.x1 - c.x1) + Math.abs(dr.y1 - c.y1) < 6)) continue;
    maze.doors.push({ x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, open: false });
  }

  // 2) Region reachable with every door still locked — shards, keys and flasks
  //    live here, so the level can never deadlock behind a locked door.
  const locked = bfs(maze, 0, 0, false);
  const taken = new Set([cellKey(0, 0)]);

  // Exit: the farthest cell in the whole maze (may sit behind a door; the
  // autopilot fetches a key first when that happens).
  let best = -1, bestI = 0;
  for (let i = 0; i < full.dist.length; i++) {
    if (full.dist[i] > best) { best = full.dist[i]; bestI = i; }
  }
  maze.exit = { x: bestI % maze.w, y: Math.floor(bestI / maze.w), dist: best };
  taken.add(cellKey(maze.exit.x, maze.exit.y));

  // 3) Shards: far from the start, spread across the locked region.
  const shardCells = farthestCells(maze, locked.dist, taken, cfg.shards, 10, 5);
  maze.shards = shardCells.map((c) => ({ x: c.x, y: c.y, taken: false }));

  // 4) Keys: far from their door, inside the locked region. The BFS origin
  //    is the door endpoint reachable from the start — the door's midpoint
  //    can sit on the far side, which would strand the key behind the door.
  //    Relax the distance until a cell is found so a key is always placed.
  for (const door of maze.doors) {
    const nearStart = locked.dist[idx(maze, door.x1, door.y1)] !== -1
      ? { x: door.x1, y: door.y1 } : { x: door.x2, y: door.y2 };
    const fromDoor = bfs(maze, nearStart.x, nearStart.y, false);
    let placed = null;
    for (const minD of [10, 6, 3, 1, 0]) {
      const keyCells = farthestCells(maze, fromDoor.dist, taken, 1, minD, 0);
      // A key only counts if the start can reach it with doors still locked.
      const ok = keyCells.filter((c) => locked.dist[idx(maze, c.x, c.y)] !== -1);
      if (ok.length) { placed = ok[0]; break; }
    }
    if (placed) maze.keys.push({ x: placed.x, y: placed.y, taken: false });
  }

  // 5) Flasks: hidden in the locked region, a few steps from the start.
  const flaskCells = farthestCells(maze, locked.dist, taken, cfg.flasks, 5, 4);
  maze.flasks = flaskCells.map((c) => ({ x: c.x, y: c.y, taken: false }));

  return maze;
}

// A short stable fingerprint of the maze shape (walls + placements).
export function mazeFingerprint(maze) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v & 0xff; h = Math.imul(h, 16777619) >>> 0; };
  for (const w of maze.walls) mix(w);
  for (const s of maze.shards) { mix(s.x); mix(s.y); }
  for (const k of maze.keys) { mix(k.x); mix(k.y); }
  for (const d of maze.doors) { mix(d.x1); mix(d.y1); mix(d.x2); mix(d.y2); }
  for (const f of maze.flasks) { mix(f.x); mix(f.y); }
  mix(maze.exit.x); mix(maze.exit.y);
  return h.toString(16).padStart(8, '0');
}
