// Logic tests for LANTERN MAZE (Node, stdlib only). Run: node test/logic.mjs
import { createHash } from 'node:crypto';
import { LEVELS, WISP_PENALTY_MS } from '../game/src/config.js';
import { bfs, bfsPath, doorBetween, generateLevel, idx, mazeFingerprint } from '../game/src/maze.js';
import { Game, starsFor } from '../game/src/game.js';
import { createPlayer, lightRadius, requestMove, useTorch } from '../game/src/player.js';
import { createWisps, tickWisps } from '../game/src/wisps.js';
import { mulberry32 } from '../game/src/random.js';
import { DIRS } from '../game/src/maze.js';

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = '') {
  if (ok) { pass++; results.push(`PASS ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail++; results.push(`FAIL ${name}${detail ? ' — ' + detail : ''}`); }
}
function sha(obj) {
  return createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 8);
}

// ---- 1. Determinism: same seed -> same maze, twice, all levels ----
for (const cfg of LEVELS) {
  const a = generateLevel(cfg);
  const b = generateLevel(cfg);
  check(`determinism L${LEVELS.indexOf(cfg) + 1}`, mazeFingerprint(a) === mazeFingerprint(b),
    `fp=${mazeFingerprint(a)} sha=${sha([...a.walls])}`);
}

// ---- 2. Connectivity: every cell reachable from the start (perfect maze) ----
for (const cfg of LEVELS) {
  const m = generateLevel(cfg);
  const { dist } = bfs(m, 0, 0, true);
  const unreachable = [...dist].filter((d) => d === -1).length;
  check(`connectivity L${LEVELS.indexOf(cfg) + 1}`, unreachable === 0, `${unreachable} unreachable`);
}

// ---- 3. Placement: distinct cells, none on start; exit is the farthest cell ----
for (const cfg of LEVELS) {
  const m = generateLevel(cfg);
  const cells = [
    ...m.shards.map((s) => `${s.x},${s.y}`),
    ...m.keys.map((k) => `${k.x},${k.y}`),
    ...m.flasks.map((f) => `${f.x},${f.y}`),
    `${m.exit.x},${m.exit.y}`,
  ];
  const distinct = new Set(cells).size === cells.length;
  const notOnStart = !cells.includes('0,0');
  const { dist } = bfs(m, 0, 0, true);
  const maxDist = Math.max(...dist);
  check(`placement L${LEVELS.indexOf(cfg) + 1}`, distinct && notOnStart && m.exit.dist === maxDist,
    `distinct=${distinct} notOnStart=${notOnStart} exitDist=${m.exit.dist} max=${maxDist}`);
  // Everything placeable must be reachable with all doors still locked.
  const locked = bfs(m, 0, 0, false);
  const allReach = [...m.shards, ...m.keys, ...m.flasks]
    .every((c) => locked.dist[idx(m, c.x, c.y)] !== -1);
  check(`locked-region placement L${LEVELS.indexOf(cfg) + 1}`, allReach);
}

// ---- 4. Torch rules ----
{
  const m = generateLevel(LEVELS[0]);
  const p = createPlayer(m);
  const ok1 = useTorch(p, 1000) && p.torch === 2;
  const rFlare = lightRadius(p, 2000);
  const rAfter = lightRadius(p, 1000 + 4000 + 1);
  p.oil = 0;
  const rDead = lightRadius(p, 2000);
  check('torch', ok1 && rFlare === 6.5 && rAfter === 3.2 && rDead === 1.1,
    `charges→2 flare=${rFlare} after=${rAfter} dead=${rDead}`);
}

// ---- 5. Wisps: 3 on L3, drift only on open cells ----
{
  const m = generateLevel(LEVELS[2]);
  const rng = mulberry32(33 + 7);
  const wisps = createWisps(m, 3, rng);
  let onOpen = wisps.length === 3;
  for (let i = 0; i < 2000; i++) tickWisps(wisps, m, 50, rng);
  for (const w of wisps) {
    // A wisp's cell must be reachable from the start (i.e. inside the maze).
    const { dist } = bfs(m, 0, 0, true);
    if (dist[idx(m, w.x, w.y)] === -1) onOpen = false;
  }
  check('wisps drift on open cells', onOpen, `${wisps.length} wisps`);
}

// ---- 6. Door opens with a key, consumes it ----
{
  const m = generateLevel(LEVELS[1]);
  const p = createPlayer(m);
  const door = m.doors[0];
  check('L2 has doors+keys', m.doors.length === 2 && m.keys.length === 2,
    `doors=${m.doors.length} keys=${m.keys.length}`);
  // Walk the player (teleport for the unit check) onto a key, then to the door.
  const key = m.keys[0];
  // Land a step onto the key cell so collectHere() runs.
  p.x = key.x; p.y = key.y; p.fromX = key.x; p.fromY = key.y; p.toX = key.x; p.toY = key.y;
  p.progress = 0.5; p.moving = true;
  const events = {};
  const { tickPlayer } = await import('../game/src/player.js');
  tickPlayer(p, m, 100, 0, events);
  check('key pickup', p.keys === 1, `keys=${p.keys}`);
  // Stand on one side of the door and step through it.
  p.x = door.x1; p.y = door.y1; p.fromX = door.x1; p.fromY = door.y1; p.toX = door.x1; p.toY = door.y1; p.progress = 1;
  const d = DIRS.find((dd) => p.x + dd.dx === door.x2 && p.y + dd.dy === door.y2);
  const moved = requestMove(p, m, d, 0);
  check('door opens with key', moved && door.open && p.keys === 0,
    `moved=${moved} open=${door.open} keys=${p.keys}`);
}

// ---- 7. Autopilot finishes every level inside the oil budget ----
function runAutopilot(levelIndex, capTicks = 30000) {
  const game = new Game();
  game.autoAdvance = true;
  game.startLevel(levelIndex);
  const baseTime = game.totalTime, baseSteps = game.totalSteps;
  let ticks = 0, lastShards = 0, lastOil = 100, lastTime = 0, lastSteps = 0;
  // Stop as soon as THIS level completes (screen leaves 'playing' only on
  // the final level; otherwise autoAdvance starts the next level).
  while (game.screen === 'playing' && game.levelIndex === levelIndex && ticks++ < capTicks) {
    game.autopilotTick(50);
    if (game.levelIndex === levelIndex) {
      lastShards = game.shardsGot; lastOil = Math.round(game.player.oil);
      lastTime = Math.round(game.levelTime); lastSteps = game.player.steps;
    }
  }
  const finished = game.levelIndex !== levelIndex || game.screen !== 'playing';
  return {
    game, ticks, finished,
    levelTime: lastTime,
    levelSteps: lastSteps,
    shards: lastShards, oil: lastOil,
  };
}
const autoResults = [];
for (let i = 0; i < 3; i++) {
  const r = runAutopilot(i);
  autoResults.push({ level: i + 1, time: r.levelTime, steps: r.levelSteps, shards: r.shards, oil: r.oil, stars: r.game.stars[i], ticks: r.ticks });
  check(`autopilot L${i + 1} finishes`, r.finished && r.shards === 3 && r.oil > 0,
    `time=${r.levelTime}ms steps=${r.levelSteps} shards=${r.shards} oil=${r.oil}% ticks=${r.ticks}`);
}

// ---- 8. Autopilot determinism: same level twice -> identical outcome ----
{
  const a = runAutopilot(0);
  const b = runAutopilot(0);
  check('autopilot determinism L1', a.levelTime === b.levelTime && a.levelSteps === b.levelSteps && a.oil === b.oil,
    `a=${a.levelTime}ms/${a.levelSteps}/${a.oil}% b=${b.levelTime}ms/${b.levelSteps}/${b.oil}%`);
}

// ---- 9. Full run: 3 levels back to back -> win screen, 3 stars each ----
{
  const game = new Game();
  game.autoAdvance = true;
  let ticks = 0;
  while (game.screen !== 'win' && ticks++ < 90000) game.autopilotTick(50);
  check('full run wins', game.screen === 'win' && game.stars.join('') === '333',
    `screen=${game.screen} stars=${game.stars.join('')} total=${game.totalTime}ms steps=${game.totalSteps} ticks=${ticks}`);
}

// ---- 10. Click-to-move arrives at the clicked cell ----
{
  const game = new Game();
  game.startLevel(0);
  const target = { x: 2, y: 0 };
  game.player.autoTarget = target;
  let ticks = 0;
  while ((game.player.x !== 2 || game.player.y !== 0) && ticks++ < 500) game.tick(50);
  check('click-to-move', game.player.x === 2 && game.player.y === 0, `ticks=${ticks}`);
}

// ---- 11. Pause freezes the clock; restart resets the level ----
{
  const game = new Game();
  game.startLevel(0);
  game.tick(50);
  const t0 = game.levelTime;
  game.togglePause();
  game.tick(5000);
  const frozen = game.levelTime === t0;
  game.togglePause();
  game.tick(50);
  const resumed = game.levelTime > t0;
  game.player.steps = 9;
  game.restartLevel();
  check('pause + restart', frozen && resumed && game.player.steps === 0 && game.shardsGot === 0 &&
    game.player.x === 0 && game.player.y === 0,
    `frozen=${frozen} resumed=${resumed} steps=${game.player.steps}`);
}

// ---- 12. Wisp hit: +8 s, knockback, invulnerability ----
{
  const game = new Game();
  game.autoAdvance = true;
  game.startLevel(2);
  const p = game.player;
  const w = game.wisps[0];
  // Put a wisp on the player's cell and the player one step in.
  p.x = 1; p.y = 0; p.fromX = 1; p.fromY = 0; p.toX = 1; p.toY = 0; p.progress = 1;
  p.prevX = 0; p.prevY = 0;
  w.x = 1; w.y = 0; w.toX = 1; w.toY = 0; w.progress = 1; w.wait = 100000;
  const t0 = game.levelTime;
  game.tick(50);
  const penalized = game.levelTime >= t0 + WISP_PENALTY_MS;
  // Knockback is a real step: it lands ~140 ms after the hit.
  game.tick(50); game.tick(50); game.tick(50);
  const knocked = p.x === 0 && p.y === 0;
  check('wisp hit penalty + knockback', penalized && knocked && game.now < p.invulnUntil,
    `+${game.levelTime - t0}ms knocked=${knocked}`);
}

// ---- 13. Stars vs par ----
check('stars vs par', starsFor(10000, LEVELS[0]) === 3 && starsFor(50000, LEVELS[0]) === 2 && starsFor(999999, LEVELS[0]) === 1);

// ---- 14. BFS path exists start -> exit on every level ----
for (const cfg of LEVELS) {
  const m = generateLevel(cfg);
  const path = bfsPath(m, { x: 0, y: 0 }, m.exit, true);
  check(`path start->exit L${LEVELS.indexOf(cfg) + 1}`, path !== null && path.length - 1 === m.exit.dist,
    `len=${path ? path.length - 1 : 'null'} dist=${m.exit.dist}`);
}

console.log(results.join('\n'));
console.log(`\n${pass} PASS, ${fail} FAIL`);
console.log('autopilot:', JSON.stringify(autoResults));
if (fail) process.exitCode = 1;
