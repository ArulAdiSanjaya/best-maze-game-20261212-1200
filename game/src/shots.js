// Staged screenshot presets (?shot=cover|title|pulse|dawn&seed=7).
// Each preset puts the real game into a real mid-run state — same maze
// generator, same renderer — then freezes it for the camera.

import { PHASE, startLevel, say } from './state.js';
import { findPath, isWall, tileIndex } from './maze.js';

function revealTiles(run, tiles, radius = 2) {
  const g = run.garden;
  for (const t of tiles) {
    for (let ty = t.ty - radius; ty <= t.ty + radius; ty++) {
      for (let tx = t.tx - radius; tx <= t.tx + radius; tx++) {
        if (tx < 0 || ty < 0 || tx >= g.tileW || ty >= g.tileH) continue;
        const idx = tileIndex(g, tx, ty);
        if (!run.explored[idx]) {
          run.explored[idx] = 1;
          if (tx % 2 === 1 && ty % 2 === 1) run.exploredCells++;
        }
      }
    }
  }
}

function placePlayer(run, tx, ty) {
  run.player.x = tx + 0.5;
  run.player.y = ty + 0.5;
  run.player.facing = 1;
}

function stageCover(run) {
  startLevel(run, 0);
  const g = run.garden;
  // Walk the true route most of the way to the gate, detouring to a shard:
  // the map fills along the walked route and stays dark elsewhere.
  const route = findPath(g, g.start.tx, g.start.ty, g.gate.tx, g.gate.ty);
  const walked = route.slice(0, Math.floor(route.length * 0.72));
  revealTiles(run, walked, 2);
  const here = walked[walked.length - 1];
  placePlayer(run, here.tx, here.ty);
  // One shard banked, one still owed; a couple of fireflies gathered.
  g.shards[0].taken = true;
  run.shardsHeld = 1;
  run.totalShards = 1;
  g.fireflies.slice(0, 3).forEach((f) => { f.taken = true; });
  run.totalFireflies = 3;
  run.score = 250 + 3 * 40;
  run.levelTime = 47.3;
  run.levelSteps = 38;
  run.player.stamina = 72;
  // Dotted click-route onward to the remaining shard.
  const target = g.shards[1];
  const onward = findPath(g, here.tx, here.ty, target.tx, target.ty);
  if (onward) {
    revealTiles(run, onward.slice(0, 6), 2);
    run.player.pathTiles = onward;
    run.player.path = onward.slice(1).map((t) => ({ x: t.tx + 0.5, y: t.ty + 0.5 }));
  }
  // A wraith on patrol a few tiles away, inside the lit map.
  const w = run.wraiths[0];
  if (w) {
    const spot = walked[Math.max(0, walked.length - 9)];
    w.x = spot.tx + 0.5;
    w.y = spot.ty + 0.5;
    w.chasing = false;
  }
  say(run, 'Dawn Shard 1/2 — follow the dotted route', 999);
}

function stageTitle(run) {
  startLevel(run, 0);
  const g = run.garden;
  const route = findPath(g, g.start.tx, g.start.ty, g.gate.tx, g.gate.ty);
  revealTiles(run, route.slice(0, Math.floor(route.length * 0.55)), 2);
  run.levelTime = 0;
  run.levelSteps = 0;
  run.message = '';
  run.phase = PHASE.TITLE;
}

function stagePulse(run) {
  startLevel(run, 3);
  const g = run.garden;
  const route = findPath(g, g.start.tx, g.start.ty, g.gate.tx, g.gate.ty);
  const walked = route.slice(0, Math.floor(route.length * 0.93));
  revealTiles(run, walked, 3);
  const here = walked[walked.length - 1];
  placePlayer(run, here.tx, here.ty);
  g.shards.forEach((s) => { s.taken = true; });
  run.shardsHeld = g.level.shards;
  run.totalShards = 11;
  run.gateOpen = true;
  run.score = 3420;
  run.levelTime = 128.6;
  run.levelSteps = 96;
  run.player.stamina = 48;
  run.pulseFx = { x: run.player.x, y: run.player.y, r: 2.9, maxR: 4.2, alpha: 0.55 };
  const onward = findPath(g, here.tx, here.ty, g.gate.tx, g.gate.ty);
  if (onward) {
    run.player.pathTiles = onward;
    run.player.path = onward.slice(1).map((t) => ({ x: t.tx + 0.5, y: t.ty + 0.5 }));
  }
  // Two wraiths caught in the pulse, dazed.
  run.wraiths.slice(0, 2).forEach((w, i) => {
    const spot = walked[Math.max(0, walked.length - 5 - i * 6)];
    w.x = spot.tx + 0.5;
    w.y = spot.ty + 0.5;
    w.stunned = 2.2;
    w.chasing = false;
  });
  say(run, 'Pulse! 2 wraiths dazed — gate is OPEN', 999);
}

function stageDawn(run) {
  startLevel(run, 4);
  const g = run.garden;
  const route = findPath(g, g.start.tx, g.start.ty, g.gate.tx, g.gate.ty);
  revealTiles(run, route, 4);
  placePlayer(run, g.gate.tx, g.gate.ty);
  g.shards.forEach((s) => { s.taken = true; });
  run.shardsHeld = g.level.shards;
  run.gateOpen = true;
  run.hearts = 2;
  run.totalShards = 16;
  run.totalFireflies = 31;
  run.totalTime = 612.4;
  run.totalSteps = 412;
  run.levelTime = 187.2;
  run.levelSteps = 118;
  run.score = 6840;
  run.levelResults = [
    { level: 1, time: 68.2, steps: 54, mapPct: 71 },
    { level: 2, time: 97.5, steps: 72, mapPct: 66 },
    { level: 3, time: 121.8, steps: 84, mapPct: 63 },
    { level: 4, time: 137.7, steps: 84, mapPct: 58 },
    { level: 5, time: 187.2, steps: 118, mapPct: 61 },
  ];
  run.message = '';
  run.phase = PHASE.DAWN;
}

export function applyShotPreset(run, name) {
  run.now = 12.5; // freeze animations at a photogenic instant
  if (name === 'cover') stageCover(run);
  else if (name === 'title') stageTitle(run);
  else if (name === 'pulse') stagePulse(run);
  else if (name === 'dawn') stageDawn(run);
  else return false;
  // Nobody is mid-blink or mid-shake in a screenshot.
  run.player.invuln = 0;
  run.shake = 0;
  void isWall;
  return true;
}
