// Bootstrap: canvas, loop, ?shot= staging, error counting, best time.
import { CANVAS_H, CANVAS_W } from './config.js';
import { Game } from './game.js';
import { bindInput } from './input.js';
import { draw, viewport } from './render.js';
import { stageShot } from './shots.js';
import { sfx } from './audio.js';

window.__errCount = 0;
window.addEventListener('error', () => { window.__errCount += 1; });
window.addEventListener('unhandledrejection', () => { window.__errCount += 1; });

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
  document.title = text;
}

function loadBest() {
  try {
    const v = window.localStorage.getItem('lantern-maze-best-ms');
    return v ? Number(v) : null;
  } catch { return null; }
}
function saveBest(ms) {
  try { window.localStorage.setItem('lantern-maze-best-ms', String(ms)); } catch { /* best time is display-only */ }
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

if (shot) {
  // Screenshot mode: stage synchronously, render one frozen frame.
  const game = new Game();
  const { game: staged, line } = stageShot(shot);
  void game;
  draw(ctx, staged);
  setStatus(line);
} else {
  const game = new Game();
  game.bestMs = loadBest();
  game.screen = 'title';
  setStatus(`screen=title level=1 time=0 steps=0 shards=0 errors=${window.__errCount || 0}`);

  bindInput(canvas, {
    move: (d) => game.move(d),
    pause: () => game.togglePause(),
    restart: () => game.restartLevel(),
    torch: () => game.torch(),
    mute: () => sfx.toggleMute(),
    click: (px, py) => {
      if (game.screen === 'title') { game.screen = 'playing'; return; }
      if (game.screen === 'level') { game.advance(); return; }
      if (game.screen === 'win') { game.restartAll(); return; }
      const { tile, ox, oy } = viewport(game.maze);
      game.clickAt(px, py, tile, ox, oy);
    },
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter') {
      if (game.screen === 'title') game.screen = 'playing';
      else if (game.screen === 'level') game.advance();
      else if (game.screen === 'win') game.restartAll();
    }
    if (e.code === 'KeyS' && game.screen === 'title') game.reshuffle();
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    const prevScreen = game.screen;
    game.tick(dt);
    if (prevScreen === 'playing' && game.screen === 'win') {
      if (game.bestMs === null || game.totalTime < game.bestMs) {
        game.bestMs = game.totalTime;
        saveBest(game.totalTime);
      }
    }
    draw(ctx, game);
    setStatus(`screen=${game.screen} level=${game.levelIndex + 1} time=${Math.round(game.levelTime)} steps=${game.player.steps} shards=${game.shardsGot} errors=${window.__errCount || 0}`);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
