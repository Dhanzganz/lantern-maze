// LANTERN MAZE: The Ember Trail — constants.
// Levels grow in size and danger; seeds are fixed so every run is reproducible.
export const LEVELS = [
  { name: 'EMBER TRAIL', w: 15, h: 11, seed: 11, doors: 0, keys: 0, wisps: 0, shards: 3, flasks: 2, par3: 40_000, par2: 80_000 },
  { name: 'THE LOCKED HALLS', w: 19, h: 13, seed: 22, doors: 2, keys: 2, wisps: 0, shards: 3, flasks: 2, par3: 70_000, par2: 140_000 },
  { name: 'WISPWOOD DEEP', w: 23, h: 15, seed: 33, doors: 2, keys: 2, wisps: 3, shards: 3, flasks: 2, par3: 150_000, par2: 260_000 },
];

export const TILE_MS = 140; // smooth step time, ms per tile
export const OIL_MAX = 100;
export const OIL_DRAIN_MOVING = 0.9; // units per second while stepping
export const OIL_DRAIN_IDLE = 0.35; // units per second while standing still
export const FLASK_OIL = 35;
export const TORCH_CHARGES = 3;
export const FLARE_MS = 4000;
export const LIGHT_BASE = 3.2; // lantern radius, tiles
export const LIGHT_FLARE = 6.5; // radius while a flare burns
export const LIGHT_DEAD = 1.1; // radius when the oil is gone
export const WISP_PENALTY_MS = 8000;
export const WISP_INVULN_MS = 1500;
export const WISP_STEP_MS = 450;

export const PALETTE = {
  bg: '#070a1a',
  floor: '#12162e',
  floorSeen: '#1a2044',
  wall: '#232a52',
  wallEdge: '#ffb347',
  wallEdgeDim: '#7a5a28',
  player: '#ffd27a',
  lantern: '#ffbf47',
  shard: '#ff8c42',
  exitSealed: '#8a2f2f',
  exitOpen: '#ffd700',
  key: '#e8c15a',
  door: '#b08a3e',
  flask: '#7fe0a8',
  wisp: '#b388ff',
  hud: '#e8e4d8',
  hudDim: '#9a94a8',
  card: '#141833',
  star: '#ffd700',
};

export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const HUD_H = 64;
