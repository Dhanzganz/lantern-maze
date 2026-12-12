// Player state: smooth tile steps, oil, torch flare, knockback, click-to-move.
import { DIRS, bfsPath, doorBetween, idx, inBounds } from './maze.js';
import {
  FLARE_MS, FLASK_OIL, LIGHT_BASE, LIGHT_DEAD, LIGHT_FLARE, OIL_DRAIN_IDLE,
  OIL_DRAIN_MOVING, OIL_MAX, TILE_MS, TORCH_CHARGES,
} from './config.js';

export function createPlayer(maze) {
  return {
    x: maze.start.x, y: maze.start.y, // current cell
    fromX: maze.start.x, fromY: maze.start.y, // step in progress
    toX: maze.start.x, toY: maze.start.y,
    progress: 1, // 1 = standing on a cell
    dir: DIRS[1], // facing east
    buffered: null, // next direction, applied when the step lands
    moving: false,
    oil: OIL_MAX,
    torch: TORCH_CHARGES,
    flareUntil: 0,
    invulnUntil: 0,
    prevX: maze.start.x, prevY: maze.start.y,
    autoTarget: null, // click-to-move destination {x,y}
    autoPath: null,
    keys: 0,
    steps: 0,
    knockback: false,
  };
}

export function lightRadius(p, now) {
  if (p.oil <= 0) return LIGHT_DEAD;
  if (now < p.flareUntil) return LIGHT_FLARE;
  return LIGHT_BASE;
}

// Try to start a step in direction d (or queue it while mid-step).
export function requestMove(p, maze, d, now) {
  if (p.progress < 1) { p.buffered = d; return false; }
  return startStep(p, maze, d, now);
}

function startStep(p, maze, d, now) {
  const nx = p.x + d.dx, ny = p.y + d.dy;
  // A wall stops you; a closed door stops you unless you carry a key.
  // (edgeOpen() already folds closed doors in, so check the wall bit here.)
  if (!inBounds(maze, nx, ny)) return false;
  if (maze.walls[idx(maze, p.x, p.y)] & d.bit) return false;
  const door = doorBetween(maze, p.x, p.y, nx, ny);
  if (door && !door.open) {
    if (p.keys <= 0) return false;
    p.keys -= 1;
    door.open = true;
    p.doorOpened = true; // consumed by the game for the sound/effect
  }
  p.prevX = p.x; p.prevY = p.y;
  p.fromX = p.x; p.fromY = p.y;
  p.toX = nx; p.toY = ny;
  p.dir = d;
  p.progress = 0;
  p.moving = true;
  p.knockback = false;
  return true;
}

export function useTorch(p, now) {
  if (p.torch <= 0 || now < p.flareUntil) return false;
  p.torch -= 1;
  p.flareUntil = now + FLARE_MS;
  return true;
}

export function knockback(p, now, invulnMs) {
  // Thrown back to the cell the player just came from.
  p.fromX = p.x; p.fromY = p.y;
  p.toX = p.prevX; p.toY = p.prevY;
  p.progress = 0;
  p.moving = true;
  p.knockback = true;
  p.invulnUntil = now + invulnMs;
  p.autoTarget = null;
  p.autoPath = null;
}

export function playerPixel(p, tile) {
  const x = (p.fromX + (p.toX - p.fromX) * p.progress + 0.5) * tile;
  const y = (p.fromY + (p.toY - p.fromY) * p.progress + 0.5) * tile;
  return { x, y };
}

// Advance the player by dt ms. Returns events: { stepped, collected, ... }.
export function tickPlayer(p, maze, dt, now, events) {
  // Oil drains faster while stepping than while standing still.
  p.oil = Math.max(0, p.oil - (p.moving ? OIL_DRAIN_MOVING : OIL_DRAIN_IDLE) * (dt / 1000));

  if (p.moving) {
    p.progress += dt / TILE_MS;
    if (p.progress >= 1) {
      p.progress = 1;
      p.x = p.toX; p.y = p.toY;
      p.moving = false;
      p.steps += 1;
      events.stepped = true;
      collectHere(p, maze, events);
      // Buffered turn answers at once.
      if (p.buffered) {
        const d = p.buffered;
        p.buffered = null;
        if (startStep(p, maze, d, now)) events.stepped = false;
      }
    }
  }

  // Click-to-move: rebuild the path from the real cell whenever it goes stale.
  if (p.autoTarget && !p.moving) {
    if (p.x === p.autoTarget.x && p.y === p.autoTarget.y) {
      p.autoTarget = null; p.autoPath = null;
    } else {
      if (!p.autoPath || p.autoPath.length < 2 ||
          p.autoPath[0].x !== p.x || p.autoPath[0].y !== p.y) {
        p.autoPath = bfsPath(maze, { x: p.x, y: p.y }, p.autoTarget, p.keys > 0);
      }
      if (!p.autoPath) { p.autoTarget = null; }
      else {
        const next = p.autoPath[1];
        const d = DIRS.find((dd) => p.x + dd.dx === next.x && p.y + dd.dy === next.y);
        if (d && !startStep(p, maze, d, now)) { p.autoTarget = null; p.autoPath = null; }
      }
    }
  }
  return events;
}

function collectHere(p, maze, events) {
  for (const s of maze.shards) {
    if (!s.taken && s.x === p.x && s.y === p.y) {
      s.taken = true;
      events.shard = true;
    }
  }
  for (const k of maze.keys) {
    if (!k.taken && k.x === p.x && k.y === p.y) {
      k.taken = true;
      p.keys += 1;
      events.key = true;
    }
  }
  for (const f of maze.flasks) {
    if (!f.taken && f.x === p.x && f.y === p.y) {
      f.taken = true;
      p.oil = Math.min(OIL_MAX, p.oil + FLASK_OIL);
      events.flask = true;
    }
  }
  if (p.x === maze.exit.x && p.y === maze.exit.y && maze.shards.every((s) => s.taken)) {
    events.exit = true;
  }
}
