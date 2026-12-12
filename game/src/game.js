// State machine, levels, timer, steps, stars, autopilot. No DOM, no canvas.
import { LEVELS, WISP_INVULN_MS, WISP_PENALTY_MS } from './config.js';
import { bfs, bfsPath, doorBetween, generateLevel } from './maze.js';
import { mulberry32 } from './random.js';
import { createPlayer, knockback, lightRadius, requestMove, tickPlayer, useTorch } from './player.js';
import { createWisps, tickWisps, wispAt } from './wisps.js';
import { sfx } from './audio.js';

export function starsFor(levelTime, cfg) {
  if (levelTime <= cfg.par3) return 3;
  if (levelTime <= cfg.par2) return 2;
  return 1;
}

export class Game {
  constructor(levels = LEVELS) {
    this.levels = levels;
    this.screen = 'title'; // title | playing | paused | level | win
    this.levelIndex = 0;
    this.now = 0; // ms since boot (game clock)
    this.levelTime = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.stars = [];
    this.bestMs = null;
    this.autoAdvance = false; // shots/tests: skip the level card delay
    this.flash = 0; // red-flash timestamp (wisp hit)
    this.gateBurst = 0; // golden burst timestamp (gate opened)
    this.explored = new Set();
    this.startLevel(0);
  }

  get cfg() { return this.levels[this.levelIndex]; }
  get maze() { return this._maze; }
  get player() { return this._player; }
  get wisps() { return this._wisps; }

  startLevel(i) {
    this.levelIndex = i;
    this._maze = generateLevel(this.levels[i]);
    this._player = createPlayer(this._maze);
    this._wisps = createWisps(this._maze, this.levels[i].wisps, mulberry32(this.levels[i].seed + 7));
    this.levelTime = 0;
    this.explored = new Set([`0,0`]);
    this.screen = 'playing';
  }

  reshuffle() {
    // Title-screen Shuffle: fresh seeds, same sizes. Deterministic per call only
    // in the sense that the game re-rolls; screenshots always use fixed seeds.
    this.levels = this.levels.map((l) => ({ ...l, seed: 1 + Math.floor(Math.random() * 900) }));
    this.startLevel(0);
    this.screen = 'title';
  }

  get shardsGot() { return this._maze.shards.filter((s) => s.taken).length; }
  get gateOpen() { return this.shardsGot === this._maze.shards.length; }
  get oilOut() { return this._player.oil <= 0; }

  move(dir) {
    if (this.screen !== 'playing') return;
    requestMove(this._player, this._maze, dir, this.now);
  }

  torch() {
    if (this.screen !== 'playing') return;
    if (useTorch(this._player, this.now)) sfx.flare();
  }

  togglePause() {
    if (this.screen === 'playing') this.screen = 'paused';
    else if (this.screen === 'paused') this.screen = 'playing';
  }

  restartLevel() {
    this.startLevel(this.levelIndex);
  }

  restartAll() {
    this.stars = [];
    this.totalTime = 0;
    this.totalSteps = 0;
    this.startLevel(0);
  }

  advance() {
    if (this.levelIndex + 1 < this.levels.length) this.startLevel(this.levelIndex + 1);
    else this.screen = 'win';
  }

  // Click-to-move: (px,py) are canvas pixels; tile/offset come from the renderer.
  clickAt(px, py, tile, ox, oy) {
    if (this.screen !== 'playing') return;
    const cx = Math.floor((px - ox) / tile);
    const cy = Math.floor((py - oy) / tile);
    if (cx < 0 || cy < 0 || cx >= this._maze.w || cy >= this._maze.h) return;
    if (!this.explored.has(`${cx},${cy}`)) return; // only walk where you've been
    this._player.autoTarget = { x: cx, y: cy };
    this._player.autoPath = null;
  }

  tick(dt) {
    this.now += dt;
    if (this.screen !== 'playing') return;
    this.levelTime += dt;
    const events = {};
    tickPlayer(this._player, this._maze, dt, this.now, events);
    // Standing on the exit when the last shard is collected elsewhere also
    // unseals the gate — collecting only fires on a step landing.
    if (this._player.x === this._maze.exit.x && this._player.y === this._maze.exit.y && this.gateOpen) {
      events.exit = true;
    }
    this.explored.add(`${this._player.x},${this._player.y}`);
    tickWisps(this._wisps, this._maze, dt, mulberry32(this._maze.seed + 99 + Math.floor(this.now / 450)));

    if (events.stepped) sfx.step();
    if (events.shard) sfx.shard();
    if (events.key) sfx.key();
    if (events.flask) sfx.flask();
    if (this._player.doorOpened) { this._player.doorOpened = false; sfx.door(); }

    // Wisp touch: +8 s, knockback, brief invulnerability, red flash.
    const w = wispAt(this._wisps, this._player.x, this._player.y);
    if (w && this.now >= this._player.invulnUntil) {
      this.levelTime += WISP_PENALTY_MS;
      knockback(this._player, this.now, WISP_INVULN_MS);
      this.flash = this.now;
      sfx.thud();
    }

    if (events.exit) {
      const stars = starsFor(this.levelTime, this.cfg);
      this.stars[this.levelIndex] = stars;
      this.totalTime += this.levelTime;
      this.totalSteps += this._player.steps;
      sfx.gate();
      this.gateBurst = this.now;
      if (this.autoAdvance) this.advance();
      else this.screen = 'level';
    }
  }

  // ---- Autopilot: nearest reachable target, key first when a door blocks. ----
  autopilotTarget() {
    const p = this._player;
    const canPassDoors = p.keys > 0;
    const { dist } = bfs(this._maze, p.x, p.y, canPassDoors);
    const reach = (c) => dist[c.y * this._maze.w + c.x] !== -1;
    const nearest = (cells) => {
      let bestCell = null, bestD = Infinity;
      for (const c of cells) {
        const d = dist[c.y * this._maze.w + c.x];
        if (d !== -1 && d < bestD) { bestD = d; bestCell = c; }
      }
      return bestCell;
    };

    // Oil low? Detour to a flask first.
    if (p.oil < 45) {
      const f = nearest(this._maze.flasks.filter((x) => !x.taken));
      if (f) return f;
    }
    const shards = this._maze.shards.filter((s) => !s.taken);
    if (shards.length) {
      const s = nearest(shards);
      if (s) return s;
      // Every shard sits behind a locked door: fetch a key.
      const k = nearest(this._maze.keys.filter((x) => !x.taken));
      if (k) return k;
    }
    if (this.gateOpen) {
      if (reach(this._maze.exit)) return this._maze.exit;
      const k = nearest(this._maze.keys.filter((x) => !x.taken));
      if (k) return k;
    }
    return null;
  }

  autopilotTick(dt) {
    if (this.screen !== 'playing') return;
    const p = this._player;
    if (!p.moving && !p.autoTarget) {
      const target = this.autopilotTarget();
      if (!target) return;
      const path = bfsPath(this._maze, { x: p.x, y: p.y }, target, p.keys > 0);
      if (path && path.length > 1) {
        p.autoTarget = target;
        p.autoPath = path;
      }
    }
    this.tick(dt);
  }

  status() {
    const p = this._player;
    return {
      screen: this.screen,
      level: this.levelIndex + 1,
      levelName: this.cfg.name,
      time: Math.round(this.levelTime),
      steps: p.steps,
      shards: this.shardsGot,
      oil: Math.round(p.oil),
      torch: p.torch,
      keys: p.keys,
      stars: [...this.stars],
      totalTime: Math.round(this.totalTime),
      totalSteps: this.totalSteps,
      light: +lightRadius(p, this.now).toFixed(1),
      errors: 0,
    };
  }
}
