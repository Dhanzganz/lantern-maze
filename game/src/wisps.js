// Wisps (level 3): slow drifting hazards on open cells.
import { DIRS, edgeOpen, inBounds, idx } from './maze.js';
import { WISP_STEP_MS } from './config.js';

export function createWisps(maze, count, rng) {
  const wisps = [];
  const taken = new Set([`0,0`, `${maze.exit.x},${maze.exit.y}`]);
  let guard = 0;
  while (wisps.length < count && guard++ < 500) {
    const x = Math.floor(rng() * maze.w);
    const y = Math.floor(rng() * maze.h);
    if (taken.has(`${x},${y}`)) continue;
    taken.add(`${x},${y}`);
    wisps.push({ x, y, fromX: x, fromY: y, toX: x, toY: y, progress: 1, wait: Math.floor(rng() * WISP_STEP_MS) });
  }
  return wisps;
}

export function tickWisps(wisps, maze, dt, rng) {
  for (const w of wisps) {
    if (w.progress < 1) {
      w.progress += dt / WISP_STEP_MS;
      if (w.progress >= 1) { w.progress = 1; w.x = w.toX; w.y = w.toY; }
      continue;
    }
    w.wait -= dt;
    if (w.wait > 0) continue;
    w.wait = WISP_STEP_MS;
    const options = DIRS.filter((d) => edgeOpen(maze, w.x, w.y, d));
    if (!options.length) continue;
    const d = options[Math.floor(rng() * options.length)];
    w.fromX = w.x; w.fromY = w.y;
    w.toX = w.x + d.dx; w.toY = w.y + d.dy;
    w.progress = 0;
  }
}

export function wispAt(wisps, x, y) {
  return wisps.find((w) => w.x === x && w.y === y) || null;
}

export function wispPixel(w, tile) {
  const x = (w.fromX + (w.toX - w.fromX) * w.progress + 0.5) * tile;
  const y = (w.fromY + (w.toY - w.fromY) * w.progress + 0.5) * tile;
  return { x, y };
}
