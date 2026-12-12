# VALIDATION — LANTERN MAZE: The Ember Trail (rebuild)

Bounty: **best-maze-game-20261212-1200** — "Make the best maze game", $100, 50 paid
places, free entry. Opens 2026-12-12 19:00 WIB, deadline 2026-12-13 19:00 WIB.
Blind round 1 cutoff 2026-12-13 01:00 WIB.

Rebuilt fresh in-window (session started after 19:00 WIB 2026-12-12) from
`build/CONCEPT.md` only. No code file from the pre-opening reference build
was opened or read. Validated: **2026-12-12** (Node v24.22.1, Chromium
headless shell 140.x via Playwright cache). All commands run from `rebuild/`.

## 1. Logic tests — `node test/logic.mjs`

**29 PASS, 0 FAIL**, twice in a row with identical output.

| Area | Result |
|---|---|
| Determinism, all 3 levels | identical fingerprints (27515179 / 2cb18d3d / 4a688000) + sha256 |
| Connectivity, all 3 levels | 0 unreachable cells |
| Placement, all 3 levels | shards/keys/flasks distinct, none on start; exit is farthest cell (BFS 91 / 138 / 167) |
| Locked-region placement | shards/keys/flasks reachable with all doors still locked |
| Torch | charge 3→2, light 6.5 tiles during flare, 3.2 after, 1.1 when oil empty |
| Wisps | 3 spawn on level 3, drift on open cells only |
| Door opens with key | step through consumes 1 key, door opens |
| Autopilot L1 EMBER TRAIL | 27,600 ms, 182 steps, 3 shards, oil 100%, deterministic |
| Autopilot L2 THE LOCKED HALLS | 24,450 ms, 161 steps, 3 shards, oil 100%, deterministic |
| Autopilot L3 WISPWOOD DEEP | 74,650 ms, 281 steps, 3 shards, oil 100%, deterministic |
| Full run (3 levels back to back) | win screen, total 110,300 ms, 624 steps, stars **3★ 3★ 3★** |
| Click-to-move | route queued, player arrives at clicked cell (7 ticks) |
| Pause | clock frozen on `pause`, resumes on second press |
| Restart | level state reset (steps 0, shards 0, player back at start) |
| Wisp hit | +8,200 ms penalty, knockback to previous cell, invulnerability set |

Three real bugs were found and fixed during validation (not papered over):

1. **Key stranded behind its own door.** Keys were placed by BFS from the
   door's midpoint, which can sit on the far side of the door — the key was
   then unreachable without opening the door it was meant to unlock, and the
   autopilot stalled one cell from the exit. Fix: BFS origin is the door
   endpoint reachable from the start, and a key only counts if the start can
   reach it with doors still locked.
2. **Closed door reported as a wall before the key check.** `startStep`
   used `edgeOpen()`, which already folds closed doors in, so the
   consume-a-key branch was unreachable. Fix: check the wall bit directly,
   then handle the door.
3. **Standing on the exit when the last shard lands elsewhere.** The exit
   only fired on a step landing, so a player already standing on the gate
   stalled forever. Fix: the game also checks the exit when the player is
   standing on it with the gate open.

## 2. Browser renders — `bash test/capture.sh`

Headless shell, 1280×720, `--virtual-time-budget=12000`, via `?shot=` staging.
All four shots report **errors=0** (window error + unhandledrejection counters):

| Shot | Status line | Size | Cap |
|---|---|---|---|
| 1-cover.jpg | play L1, 12,050 ms, 80 steps, 1 shard, oil 89% | 49,418 B | ≤256 KiB OK |
| 2-door.jpg | play L2, 24,350 ms, 161 steps, 3 shards, oil 100% | 49,766 B | OK |
| 3-wisp.jpg | play L3, 39,200 ms, 153 steps, 1 shard, oil 79% | 50,666 B | OK |
| 4-win.jpg | win, stars 333, L3 58,150 ms, 279 steps, 3 shards | 51,759 B | OK |

Numeric render check (no image read-back, per builder context rules):
1280×720 RGB, max pixel 255, bright pixels ~2%, amber lantern/wall pixels
0.4–1.0% — real lit content in a deliberately dark fog-of-war frame.

Title screen (no `?shot=`) also loads clean:
`screen=title level=1 time=0 steps=0 shards=0 errors=0`.

## 3. Entry program determinism — `main.ts`

```
MAKEFUN_OUTPUT_DIR=/tmp/lm-out1 node main.ts
MAKEFUN_OUTPUT_DIR=/tmp/lm-out2 node main.ts
diff -r /tmp/lm-out1 /tmp/lm-out2   → identical
```

- `dossier.json` 315,766 bytes (cap 1.5 MiB), schema `makefun/dossier/v1`,
  4 images.
- `game/` 13 entries / 44,176 bytes (cap 993 entries / 48 MiB);
  `game/index.html` 645 bytes (cap 1 MiB). No network references
  (no http/https, fetch, XHR, eval, or Function in `game/`); stdlib-only
  Node program; `vendor/makefun-game.ts` is the kit copy, byte-identical.

## 4. What was NOT done (main session's job)

- No GitHub repo, no bundle, no check, no submit, no signature.
- No other entrant's code was read.
- This rebuild session started after the competition opened (19:00 WIB
  2026-12-12), so its transcript is in-window for `thinking_in_window`.
