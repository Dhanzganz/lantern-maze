// Deterministic screenshot staging: fast-forward a real autopilot playthrough
// from the fixed seeds, then freeze the frame. Every shot is a real render
// of the real rules — no hand-placed scenery.
import { Game } from './game.js';

const DT = 50; // fixed tick: the staging is identical on every machine
const MAX_TICKS = 60000;

function runUntil(game, stop, ticks = MAX_TICKS) {
  let n = 0;
  while (n++ < ticks) {
    game.autopilotTick(DT);
    if (stop(game)) break;
  }
  return n;
}

function statusLine(game, label) {
  const s = game.status();
  return `${label} screen=${s.screen} level=${s.level} time=${s.time} steps=${s.steps} shards=${s.shards} oil=${s.oil}% errors=${window.__errCount || 0}`;
}

export function stageShot(kind) {
  const game = new Game();
  game.autoAdvance = true;
  let label = kind;
  if (kind === 'cover') {
    game.startLevel(0);
    runUntil(game, (g) => g.shardsGot >= 1 && g.player.steps >= 15);
  } else if (kind === 'door') {
    game.startLevel(1);
    runUntil(game, (g) => g.maze.doors.some((d) => d.open) && g.shardsGot >= 3);
  } else if (kind === 'wisp') {
    game.startLevel(2);
    runUntil(game, (g) => {
      if (g.player.steps < 150 || g.shardsGot < 1) return false;
      return g.wisps.some((w) => Math.abs(w.x - g.player.x) + Math.abs(w.y - g.player.y) <= 5);
    });
  } else if (kind === 'win') {
    // Full three-level run, straight through to the win screen.
    runUntil(game, (g) => g.screen === 'win', MAX_TICKS * 3);
    label = `win stars=${game.stars.join('')}`;
  } else {
    throw new Error(`unknown shot: ${kind}`);
  }
  return { game, line: statusLine(game, label) };
}
