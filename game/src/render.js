// All canvas drawing: maze, lantern fog, HUD, minimap, screens.
import { CANVAS_H, CANVAS_W, HUD_H, PALETTE } from './config.js';
import { DIRS, idx } from './maze.js';
import { lightRadius, playerPixel } from './player.js';
import { wispPixel } from './wisps.js';

export function viewport(maze) {
  const availW = CANVAS_W - 260; // minimap reserve on the right
  const availH = CANVAS_H - HUD_H - 24;
  const tile = Math.max(18, Math.floor(Math.min(availW / maze.w, availH / maze.h)));
  const ox = Math.floor((CANVAS_W - 240 - tile * maze.w) / 2);
  const oy = HUD_H + Math.floor((availH - tile * maze.h) / 2);
  return { tile, ox, oy };
}

export function fmtTime(ms) {
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = Math.floor((total % 1000) / 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

let fogCanvas = null;

function drawMaze(ctx, game) {
  const maze = game.maze;
  const { tile, ox, oy } = viewport(maze);
  const seen = game.explored;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (!seen.has(`${x},${y}`)) continue;
      const px = ox + x * tile, py = oy + y * tile;
      ctx.fillStyle = PALETTE.floorSeen;
      ctx.fillRect(px, py, tile, tile);
      // Amber edge-light on walls so corridors read instantly.
      ctx.fillStyle = PALETTE.wallEdgeDim;
      const w = maze.walls[idx(maze, x, y)];
      if (w & 1) ctx.fillRect(px, py, tile, 3);
      if (w & 2) ctx.fillRect(px + tile - 3, py, 3, tile);
      if (w & 4) ctx.fillRect(px, py + tile - 3, tile, 3);
      if (w & 8) ctx.fillRect(px, py, 3, tile);
    }
  }
  // Locked doors: brass bars across the corridor.
  for (const d of maze.doors) {
    const midX = (d.x1 + d.x2) / 2, midY = (d.y1 + d.y2) / 2;
    if (!seen.has(`${d.x1},${d.y1}`) && !seen.has(`${d.x2},${d.y2}`)) continue;
    const px = ox + midX * tile, py = oy + midY * tile;
    ctx.fillStyle = d.open ? '#5a4a22' : PALETTE.door;
    if (d.x1 === d.x2) ctx.fillRect(px + tile * 0.5 - 4, py, 8, tile);
    else ctx.fillRect(px, py + tile * 0.5 - 4, tile, 8);
    if (!d.open) {
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(px + tile * 0.5, py + tile * 0.5, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Shards, keys, flasks — only where the player has been (or the shard glows).
  const drawDot = (cx, cy, color, r, glow) => {
    const px = ox + (cx + 0.5) * tile, py = oy + (cy + 0.5) * tile;
    if (glow) {
      const g = ctx.createRadialGradient(px, py, 2, px, py, tile * 0.9);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - tile, py - tile, tile * 2, tile * 2);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const s of maze.shards) {
    if (!s.taken) drawDot(s.x, s.y, PALETTE.shard, 7, true);
  }
  for (const k of maze.keys) {
    if (!k.taken && seen.has(`${k.x},${k.y}`)) drawDot(k.x, k.y, PALETTE.key, 6, false);
  }
  for (const f of maze.flasks) {
    if (!f.taken && seen.has(`${f.x},${f.y}`)) drawDot(f.x, f.y, PALETTE.flask, 6, false);
  }
  // Exit gate: red chains while sealed, golden beacon once unsealed.
  const ex = maze.exit;
  const epx = ox + (ex.x + 0.5) * tile, epy = oy + (ex.y + 0.5) * tile;
  if (game.gateOpen) {
    const g = ctx.createRadialGradient(epx, epy, 4, epx, epy, tile * 2.2);
    g.addColorStop(0, 'rgba(255,215,0,0.9)');
    g.addColorStop(1, 'rgba(255,215,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(epx - tile * 2.2, epy - tile * 2.2, tile * 4.4, tile * 4.4);
    ctx.fillStyle = PALETTE.exitOpen;
  } else {
    ctx.fillStyle = PALETTE.exitSealed;
  }
  ctx.fillRect(epx - tile * 0.32, epy - tile * 0.32, tile * 0.64, tile * 0.64);
  ctx.strokeStyle = game.gateOpen ? '#fff2b0' : '#d8d8d8';
  ctx.lineWidth = 2;
  ctx.strokeRect(epx - tile * 0.32, epy - tile * 0.32, tile * 0.64, tile * 0.64);
}

function drawFog(ctx, game) {
  const maze = game.maze;
  const { tile, ox, oy } = viewport(maze);
  if (!fogCanvas) fogCanvas = document.createElement('canvas');
  fogCanvas.width = CANVAS_W;
  fogCanvas.height = CANVAS_H;
  const f = fogCanvas.getContext('2d');
  f.clearRect(0, 0, CANVAS_W, CANVAS_H);
  f.fillStyle = 'rgba(3,5,16,0.93)';
  f.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const p = playerPixel(game.player, tile);
  const px = ox + p.x, py = oy + p.y;
  const r = lightRadius(game.player, game.now) * tile;
  f.globalCompositeOperation = 'destination-out';
  const g = f.createRadialGradient(px, py, r * 0.15, px, py, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  f.fillStyle = g;
  f.beginPath();
  f.arc(px, py, r, 0, Math.PI * 2);
  f.fill();
  f.globalCompositeOperation = 'source-over';
  ctx.drawImage(fogCanvas, 0, 0);
}

function drawActors(ctx, game) {
  const maze = game.maze;
  const { tile, ox, oy } = viewport(maze);
  // Wisps drift as violet flames.
  for (const w of game.wisps) {
    const wp = wispPixel(w, tile);
    const px = ox + wp.x, py = oy + wp.y;
    const g = ctx.createRadialGradient(px, py, 1, px, py, tile * 0.7);
    g.addColorStop(0, '#e6d4ff');
    g.addColorStop(0.5, PALETTE.wisp);
    g.addColorStop(1, 'rgba(179,136,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, tile * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wren, the lantern-bearer: warm dot + halo.
  const p = playerPixel(game.player, tile);
  const px = ox + p.x, py = oy + p.y;
  const halo = ctx.createRadialGradient(px, py, 2, px, py, tile * 0.9);
  halo.addColorStop(0, 'rgba(255,191,71,0.85)');
  halo.addColorStop(1, 'rgba(255,191,71,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, tile * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(6, tile * 0.22), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a4d00';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (game.now < game.player.flareUntil) {
    ctx.strokeStyle = 'rgba(255,220,130,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, tile * 0.45 + Math.sin(game.now / 90) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawMinimap(ctx, game) {
  const maze = game.maze;
  const mw = 200, mh = Math.round((200 * maze.h) / maze.w);
  const mx = CANVAS_W - mw - 16, my = HUD_H + 12;
  ctx.fillStyle = 'rgba(8,10,26,0.85)';
  ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
  ctx.strokeStyle = '#3a4066';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx - 6, my - 6, mw + 12, mh + 12);
  const cw = mw / maze.w, ch = mh / maze.h;
  for (const key of game.explored) {
    const [x, y] = key.split(',').map(Number);
    ctx.fillStyle = '#4a5488';
    ctx.fillRect(mx + x * cw, my + y * ch, Math.ceil(cw), Math.ceil(ch));
  }
  for (const s of maze.shards) {
    if (!s.taken && game.explored.has(`${s.x},${s.y}`)) {
      ctx.fillStyle = PALETTE.shard;
      ctx.fillRect(mx + s.x * cw - 1, my + s.y * ch - 1, 4, 4);
    }
  }
  for (const d of maze.doors) {
    if (!d.open) {
      ctx.fillStyle = PALETTE.door;
      ctx.fillRect(mx + ((d.x1 + d.x2) / 2) * cw - 1, my + ((d.y1 + d.y2) / 2) * ch - 1, 4, 4);
    }
  }
  const ex = maze.exit;
  if (game.explored.has(`${ex.x},${ex.y}`)) {
    ctx.fillStyle = game.gateOpen ? PALETTE.exitOpen : PALETTE.exitSealed;
    ctx.fillRect(mx + ex.x * cw - 1, my + ex.y * ch - 1, 5, 5);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + (game.player.x + 0.5) * cw, my + (game.player.y + 0.5) * ch, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('MAP', mx, my - 8 + 0); // label sits on the panel edge
}

function drawHUD(ctx, game) {
  const p = game.player;
  ctx.fillStyle = '#0b0e22';
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`LANTERN MAZE — ${game.cfg.name}`, 16, 28);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(`LEVEL ${game.levelIndex + 1}/3`, 16, 50);
  const mid = [
    `TIME ${fmtTime(game.levelTime)}`,
    `STEPS ${p.steps}`,
    `SHARDS ${game.shardsGot}/3`,
    `KEYS ${p.keys}`,
    `TORCH ${'●'.repeat(p.torch)}${'○'.repeat(3 - p.torch)}`,
  ].join('    ');
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(mid, 330, 30);
  // Oil bar.
  const bx = 330, by = 44, bw = 260, bh = 12;
  ctx.fillStyle = '#2a2140';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = p.oil > 25 ? PALETTE.lantern : '#ff5a4e';
  ctx.fillRect(bx, by, (bw * p.oil) / 100, bh);
  ctx.strokeStyle = '#555';
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`OIL ${Math.round(p.oil)}%`, bx + bw + 10, by + 11);
  ctx.fillText('WASD move · SPACE flare · P pause · R restart · M mute', 700, 50);
  if (game.oilOut && game.screen === 'playing') {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('OIL OUT — find a green flask!', 700, 28);
  }
}

function drawCard(ctx, title, lines, accent = PALETTE.lantern) {
  const w = 560, h = 120 + lines.length * 30;
  const x = (CANVAS_W - w) / 2, y = (CANVAS_H - h) / 2;
  ctx.fillStyle = 'rgba(3,5,16,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = PALETTE.card;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, CANVAS_W / 2, y + 44);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '17px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, y + 84 + i * 30));
  ctx.textAlign = 'left';
}

export function draw(ctx, game) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  if (game.screen === 'title') {
    drawMaze(ctx, game);
    drawFog(ctx, game);
    drawActors(ctx, game);
    drawCard(ctx, 'LANTERN MAZE', [
      'You are Wren, the lantern-bearer. Find all 3 ember shards',
      'to unseal the golden exit — before your oil runs dry.',
      '',
      'WASD / arrows to move · click a lit cell to walk there',
      'SPACE torch flare · P pause · R restart · M mute',
      'L2 adds locked doors & brass keys · L3 adds drifting wisps',
      '',
      'Press ENTER or click to begin — S shuffles the maze',
    ]);
    return;
  }
  drawMaze(ctx, game);
  drawFog(ctx, game);
  drawActors(ctx, game);
  drawMinimap(ctx, game);
  drawHUD(ctx, game);
  if (game.now - game.flash < 300) {
    ctx.fillStyle = 'rgba(255,40,40,0.25)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  if (game.screen === 'paused') {
    drawCard(ctx, 'PAUSED', ['Press P to resume', 'R restarts the level']);
  } else if (game.screen === 'level') {
    const stars = '★'.repeat(game.stars[game.levelIndex]) + '☆'.repeat(3 - game.stars[game.levelIndex]);
    drawCard(ctx, `${game.cfg.name} — CLEAR!`, [
      `${stars}   (par ${fmtTime(game.cfg.par3)} for 3 stars)`,
      `Time ${fmtTime(game.levelTime)}   Steps ${game.player.steps}   Shards ${game.shardsGot}/3`,
      `Oil left ${Math.round(game.player.oil)}%`,
      '',
      'Press ENTER for the next level',
    ], PALETTE.star);
  } else if (game.screen === 'win') {
    const total = game.stars.reduce((a, b) => a + b, 0);
    drawCard(ctx, 'THE EMBER TRAIL IS LIT!', [
      `Total time ${fmtTime(game.totalTime)}   Total steps ${game.totalSteps}`,
      `Stars ${total}/9`,
      '',
      game.bestMs ? `Best total: ${fmtTime(game.bestMs)}` : 'A new best — the maze remembers!',
      '',
      'Press ENTER to play again',
    ], PALETTE.exitOpen);
  }
}
