[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/ArulAdiSanjaya/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/ArulAdiSanjaya/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Labyrinth — map the dark, find the Dawn Gate

An original maze game for the [make.fun best maze game
bounty](https://make.fun/bounty/best-maze-game-20261212-1200)
($100, top 50 share).

Five hedge gardens at night, each bigger, darker and better patrolled
than the last. You are the lantern keeper: collect the Dawn Shards hidden
in the far dead ends to unseal the gold Dawn Gate, fill in the map as you
walk, and get out before the thorn wraiths take your three hearts. The
run is timed and counted — every garden reports its time against par,
its steps against the direct route, and how much of the map you lit.

## How to play

Serve `game/` with any static server (or `node serve.ts`) and open
`game/index.html` in desktop Chrome. No network requests, no libraries,
no build step — just files. WebAudio synth sounds only.

| Key / mouse | Action |
| --- | --- |
| WASD / Arrows | Walk the hedge |
| Left-click maze | Walk there along the dotted route (hover previews it) |
| Shift | Sprint (drinks lantern oil) |
| Space / F / right-click | Lantern pulse — reveals map, dazes wraiths |
| P / Esc | Pause |
| M | Mute |
| R | Restart the run |
| Enter / click | Start, next garden |

## The gardens

- **A map that fills as you go.** The garden only lights up where your
  lantern has been; the panel map inks in corridor by corridor with a
  live explored percentage. The Dawn Gate is always marked ★ on the map —
  reaching it is the game.
- **A way out worth finding.** The gold Dawn Gate throws a beacon you can
  steer by, but it stays sealed until every Dawn Shard ◆ is banked. The
  seal shows how many you still owe.
- **Tools that change the route.** Click-to-walk pathfinding, a sprint,
  and a lantern pulse that reveals a ring of map and stuns wraiths —
  all drinking from the same lantern-oil meter.
- **Wrong turns cost something.** Thorn wraiths patrol and chase; a touch
  costs a heart and adds 5 seconds to the clock. Thorn patches slow your
  ankles on the shortcuts. Dead ends pay consolation fireflies.
- **Timed and counted.** HUD clock (tenths), step counter (one per garden
  cell entered), score, map %, hearts — and a per-garden report against
  par time and the direct-route step count, plus a full-map bonus.
- **Five gardens, one dawn.** 13×9 up to 21×14 cells, 2–4 shards, 1–4
  wraiths, braided loops so a wrong turn can be escaped. Clear all five
  for the dawn screen with total time, steps and score.

## Files

- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/config.js` — tuning, the five gardens, palette, clock format.
- `game/src/rng.js` — seeded randomness (same seed, same garden).
- `game/src/maze.js` — hedge growing (backtracker + braid), BFS routes,
  shard / firefly / thorn / wraith placement by walking distance.
- `game/src/state.js` — run simulation: keeper, wraiths, filling map,
  clock and steps, pickups, pulse, gate, scoring.
- `game/src/input.js` — keyboard + mouse (walk, click-route, pulse).
- `game/src/render.js` — all canvas drawing: garden, fog, minimap, HUD,
  title / clear / dawn screens.
- `game/src/audio.js` — WebAudio synth sounds, no audio files.
- `game/src/shots.js` — staged `?shot=` screenshot presets.
- `game/src/main.js` — wiring, phase transitions, debug surface.
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged).
- `serve.ts` — tiny static server for local play.
- `screenshots/` — four real browser renders; `1-cover.jpg` is the cover.
- `shots.json` — the screenshot presets used to stage them.

## License

MIT — see `LICENSE`.
