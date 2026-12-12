[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Dhanzganz/lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Dhanzganz/lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# LANTERN MAZE: The Ember Trail

You are **Wren, the lantern-bearer**, lost in a living dark maze. Your lantern is
the only light. Find all **ember shards** to unseal the golden **exit gate**,
then reach it before your lantern oil runs dry. Three levels, each bigger and
meaner than the last.

- **Maze you can see** — lit by your lantern, with a fog-of-war **minimap that
  fills as you explore**.
- **A way out worth finding** — the golden exit gate stays sealed until all 3
  ember shards are found, then beams light through the dark.
- **Timed and counted** — timer, steps, shards, oil and torch charges on the
  HUD; a star rating vs par on every level-complete card.
- **Depth** — locked doors opened by brass keys (level 2+), drifting wisps that
  punish a wrong turn (level 3), lantern oil that drains as you wander, and a
  torch flare (Space, 3 charges) that bursts light and reveals the map.

## Play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
the printed address). Move with WASD / arrow keys, or click any explored cell
to auto-walk there. `P` pause, `R` restart level, `M` mute, `Space` torch flare.

Static files only — no network requests, no external assets, no build step.
All art is drawn in code; all sounds are WebAudio synth.

## Entry

Built for the make.fun bounty
[best-maze-game-20261212-1200](https://make.fun/bounty/best-maze-game-20261212-1200).
`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`dossier.json` via `vendor/makefun-game.ts`.
