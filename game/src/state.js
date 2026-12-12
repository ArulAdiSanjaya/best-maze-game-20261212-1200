// Run state and simulation: the keeper, the wraiths, the filling map,
// the clock and the step counter. Rendering reads this; input writes to it.

import {
  LEVELS, PLAYER_RADIUS, PLAYER_SPEED, SPRINT_MULT, STAMINA_MAX,
  STAMINA_DRAIN, STAMINA_REGEN, PULSE_COST, PULSE_RADIUS, PULSE_STUN,
  HURT_INVULN, HURT_TIME_PENALTY, THORN_SLOW, START_HEARTS,
  SCORE_SHARD, SCORE_FIREFLY, SCORE_MAP_FULL, SCORE_LEVEL_CLEAR, SCORE_HEART_LEFT,
} from './config.js';
import { growGarden, isWall, findPath, tileIndex, tileToCell } from './maze.js';
import { sfx } from './audio.js';

export const PHASE = {
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_CLEAR: 'level-clear',
  GAME_OVER: 'game-over',
  DAWN: 'dawn', // whole run finished
};

export function createRun(seedText) {
  return {
    seedText,
    phase: PHASE.TITLE,
    levelIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    totalShards: 0,
    totalFireflies: 0,
    hearts: START_HEARTS,
    levelResults: [],
    garden: null,
    message: '',
    messageUntil: 0,
    now: 0,
    shake: 0,
    pulseFx: null,
    sparkles: [],
    banner: null,
  };
}

export function startLevel(run, levelIndex) {
  const level = LEVELS[levelIndex];
  const garden = growGarden(level, `${run.seedText}:garden:${levelIndex}`);
  run.levelIndex = levelIndex;
  run.garden = garden;
  run.levelTime = 0;
  run.levelSteps = 0;
  run.shardsHeld = 0;
  run.gateOpen = false;
  run.mapBonusPaid = false;
  run.player = {
    x: garden.start.tx + 0.5,
    y: garden.start.ty + 0.5,
    vx: 0, vy: 0,
    facing: 1,
    walkPhase: 0,
    moving: false,
    sprinting: false,
    stamina: STAMINA_MAX,
    invuln: 0,
    cellKey: `${garden.start.cx},${garden.start.cy}`,
    path: null,       // click-to-walk waypoints (tile centres)
    pathTiles: null,  // same route as tiles, for drawing the dotted trail
    stepAcc: 0,
  };
  run.wraiths = garden.wraithPosts.map((post, i) => ({
    x: post.tx + 0.5,
    y: post.ty + 0.5,
    homeTx: post.tx,
    homeTy: post.ty,
    path: null,
    repathIn: i * 0.4,
    stunned: 0,
    phase: i * 2.1,
    chasing: false,
    warned: false,
  }));
  run.explored = new Uint8Array(garden.tileW * garden.tileH);
  run.exploredCells = 0;
  revealAround(run, run.player.x, run.player.y, 3.2);
  run.phase = PHASE.PLAYING;
  say(run, `${level.name} — find ${level.shards} Dawn Shards`, 3.2);
  return garden;
}

export function say(run, text, seconds = 2.4) {
  run.message = text;
  run.messageUntil = run.now + seconds;
}

function revealAround(run, x, y, radius) {
  const g = run.garden;
  const r = Math.ceil(radius);
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let ty = cy - r; ty <= cy + r; ty++) {
    for (let tx = cx - r; tx <= cx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= g.tileW || ty >= g.tileH) continue;
      const dx = tx + 0.5 - x, dy = ty + 0.5 - y;
      if (dx * dx + dy * dy > radius * radius) continue;
      const idx = tileIndex(g, tx, ty);
      if (!run.explored[idx]) {
        run.explored[idx] = 1;
        if (tx % 2 === 1 && ty % 2 === 1) run.exploredCells++;
      }
    }
  }
}

export function mapPercent(run) {
  const total = run.garden.cols * run.garden.rows;
  return Math.min(100, Math.round((run.exploredCells / total) * 100));
}

export function isExplored(run, tx, ty) {
  const g = run.garden;
  if (tx < 0 || ty < 0 || tx >= g.tileW || ty >= g.tileH) return false;
  return run.explored[tileIndex(g, tx, ty)] === 1;
}

// Circle-vs-hedge collision, resolved one axis at a time so the keeper
// slides along walls instead of sticking to them.
function moveWithCollision(run, body, dx, dy, radius) {
  const g = run.garden;
  const blocked = (x, y) => {
    const minTx = Math.floor(x - radius), maxTx = Math.floor(x + radius);
    const minTy = Math.floor(y - radius), maxTy = Math.floor(y + radius);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isWall(g, tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        const ddx = x - nearX, ddy = y - nearY;
        if (ddx * ddx + ddy * ddy < radius * radius) return true;
      }
    }
    return false;
  };
  let bumped = false;
  if (dx !== 0) {
    if (!blocked(body.x + dx, body.y)) body.x += dx;
    else bumped = true;
  }
  if (dy !== 0) {
    if (!blocked(body.x, body.y + dy)) body.y += dy;
    else bumped = true;
  }
  return bumped;
}

function inThorns(run, x, y) {
  return run.garden.thorns.some(
    (t) => Math.abs(t.tx + 0.5 - x) < 0.55 && Math.abs(t.ty + 0.5 - y) < 0.55,
  );
}

export function setClickPath(run, tx, ty) {
  const p = run.player;
  const path = findPath(run.garden, Math.floor(p.x), Math.floor(p.y), tx, ty);
  if (!path || path.length < 2) return false;
  p.pathTiles = path;
  p.path = path.slice(1).map((t) => ({ x: t.tx + 0.5, y: t.ty + 0.5 }));
  return true;
}

export function clearClickPath(run) {
  run.player.path = null;
  run.player.pathTiles = null;
}

export function lanternPulse(run) {
  const p = run.player;
  if (run.phase !== PHASE.PLAYING) return false;
  if (p.stamina < PULSE_COST) {
    say(run, 'Lantern too dim — let it recharge', 1.6);
    return false;
  }
  p.stamina -= PULSE_COST;
  revealAround(run, p.x, p.y, PULSE_RADIUS);
  run.pulseFx = { x: p.x, y: p.y, r: 0.4, maxR: PULSE_RADIUS, alpha: 0.85 };
  let stunned = 0;
  for (const w of run.wraiths) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d <= PULSE_RADIUS) { w.stunned = Math.max(w.stunned, PULSE_STUN); stunned++; }
  }
  say(run, stunned ? `Pulse! ${stunned} wraith${stunned > 1 ? 's' : ''} dazed` : 'Lantern pulse — map revealed', 1.8);
  sfx.pulse();
  return true;
}

function addSparkles(run, x, y, colour, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const sp = 1.2 + Math.random() * 2.2;
    run.sparkles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
      life: 0.7 + Math.random() * 0.4, maxLife: 1.1, colour,
    });
  }
}

function hurtPlayer(run, wraith) {
  const p = run.player;
  run.hearts--;
  p.invuln = HURT_INVULN;
  run.levelTime += HURT_TIME_PENALTY;
  run.shake = 0.45;
  clearClickPath(run);
  // Knocked back away from the wraith, through open floor only.
  const dx = p.x - wraith.x, dy = p.y - wraith.y;
  const len = Math.hypot(dx, dy) || 1;
  moveWithCollision(run, p, (dx / len) * 0.9, 0, PLAYER_RADIUS);
  moveWithCollision(run, p, 0, (dy / len) * 0.9, PLAYER_RADIUS);
  addSparkles(run, p.x, p.y, '#ff6b7a', 18);
  sfx.hurt();
  if (run.hearts <= 0) {
    run.phase = PHASE.GAME_OVER;
    say(run, 'The lantern goes out…', 4);
  } else {
    say(run, `Thorn wraith! −1 heart, +${HURT_TIME_PENALTY}s on the clock`, 2.4);
  }
}

function collectPickups(run) {
  const p = run.player;
  const g = run.garden;
  for (const shard of g.shards) {
    if (shard.taken) continue;
    if (Math.hypot(shard.tx + 0.5 - p.x, shard.ty + 0.5 - p.y) < 0.62) {
      shard.taken = true;
      run.shardsHeld++;
      run.totalShards++;
      run.score += SCORE_SHARD;
      addSparkles(run, shard.tx + 0.5, shard.ty + 0.5, '#7fe7ff', 22);
      if (run.shardsHeld >= g.level.shards) {
        run.gateOpen = true;
        revealAround(run, g.gate.tx + 0.5, g.gate.ty + 0.5, 2.4);
        say(run, 'The Dawn Gate is OPEN — follow the gold beacon!', 3.4);
        sfx.unlock();
      } else {
        say(run, `Dawn Shard ${run.shardsHeld}/${g.level.shards} — ${g.level.shards - run.shardsHeld} to go`, 2.4);
        sfx.shard();
      }
    }
  }
  for (const fly of g.fireflies) {
    if (fly.taken) continue;
    if (Math.hypot(fly.tx + 0.5 - p.x, fly.ty + 0.5 - p.y) < 0.58) {
      fly.taken = true;
      run.totalFireflies++;
      run.score += SCORE_FIREFLY;
      addSparkles(run, fly.tx + 0.5, fly.ty + 0.5, '#ffe98a', 10);
      sfx.firefly();
    }
  }
}

function checkGate(run) {
  const p = run.player;
  const g = run.garden;
  const d = Math.hypot(g.gate.tx + 0.5 - p.x, g.gate.ty + 0.5 - p.y);
  if (d > 0.62) { run.gateWarned = false; return; }
  if (!run.gateOpen) {
    if (!run.gateWarned) {
      run.gateWarned = true;
      say(run, `Sealed. It wants ${g.level.shards - run.shardsHeld} more Dawn Shard${g.level.shards - run.shardsHeld > 1 ? 's' : ''}.`, 2.4);
      sfx.locked();
    }
    return;
  }
  finishLevel(run);
}

export function finishLevel(run) {
  const level = run.garden.level;
  const timeBonus = Math.max(0, Math.round((level.par - run.levelTime) * 4));
  const mapPct = mapPercent(run);
  let mapBonus = 0;
  if (mapPct >= 95 && !run.mapBonusPaid) { mapBonus = SCORE_MAP_FULL; run.mapBonusPaid = true; }
  const gained = SCORE_LEVEL_CLEAR + timeBonus + mapBonus;
  run.score += gained;
  run.totalTime += run.levelTime;
  run.totalSteps += run.levelSteps;
  const result = {
    level: run.levelIndex + 1,
    name: level.name,
    time: run.levelTime,
    steps: run.levelSteps,
    par: level.par,
    parSteps: run.garden.parSteps,
    mapPct,
    timeBonus,
    mapBonus,
    gained,
  };
  run.levelResults.push(result);
  run.lastResult = result;
  addSparkles(run, run.garden.gate.tx + 0.5, run.garden.gate.ty + 0.5, '#ffc94d', 42);
  if (run.levelIndex >= LEVELS.length - 1) {
    run.score += run.hearts * SCORE_HEART_LEFT;
    run.phase = PHASE.DAWN;
    sfx.dawn();
  } else {
    run.phase = PHASE.LEVEL_CLEAR;
    sfx.clear();
  }
}

function updatePlayer(run, input, dt) {
  const p = run.player;
  let mx = input.moveX;
  let my = input.moveY;
  const manual = mx !== 0 || my !== 0;
  if (manual && p.path) clearClickPath(run);

  if (!manual && p.path && p.path.length) {
    const target = p.path[0];
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.09) {
      p.path.shift();
      if (p.pathTiles) p.pathTiles.shift();
      if (!p.path.length) clearClickPath(run);
    } else {
      mx = dx / d; my = dy / d;
    }
  }

  const wantSprint = input.sprint && (mx !== 0 || my !== 0) && p.stamina > 1;
  p.sprinting = wantSprint;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);

  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (!p.moving) { p.vx = 0; p.vy = 0; return; }
  mx /= len; my /= len;
  if (Math.abs(mx) > 0.2) p.facing = Math.sign(mx);
  let speed = PLAYER_SPEED * (wantSprint ? SPRINT_MULT : 1);
  if (inThorns(run, p.x, p.y)) speed *= THORN_SLOW;
  p.vx = mx * speed;
  p.vy = my * speed;
  const beforeX = p.x, beforeY = p.y;
  const bumped = moveWithCollision(run, p, p.vx * dt, p.vy * dt, PLAYER_RADIUS);
  if (bumped && manual && run.now - (run.lastBumpAt || -9) > 0.35) {
    run.lastBumpAt = run.now;
    sfx.bump();
  }
  const travelled = Math.hypot(p.x - beforeX, p.y - beforeY);
  p.walkPhase += travelled * 3.4;
  p.stepAcc += travelled;
  if (p.stepAcc > 0.85) { p.stepAcc = 0; sfx.step(); }

  // A step is counted when the keeper enters a new garden cell: the run is
  // counted in decisions, not in pixels.
  const { cx, cy } = tileToCell(Math.floor(p.x), Math.floor(p.y));
  const key = `${cx},${cy}`;
  if (key !== p.cellKey) {
    p.cellKey = key;
    run.levelSteps++;
  }
  revealAround(run, p.x, p.y, 3.2);
}

function updateWraiths(run, dt) {
  const p = run.player;
  const g = run.garden;
  for (const w of run.wraiths) {
    if (w.stunned > 0) { w.stunned -= dt; continue; }
    const distToPlayer = Math.hypot(p.x - w.x, p.y - w.y);
    w.chasing = distToPlayer < 5.2;
    if (w.chasing && !w.warned) { w.warned = true; sfx.wraithNear(); }
    if (!w.chasing) w.warned = false;

    w.repathIn -= dt;
    if (w.repathIn <= 0 || !w.path || !w.path.length) {
      w.repathIn = w.chasing ? 0.45 : 1.4;
      let goalTx, goalTy;
      if (w.chasing) {
        goalTx = Math.floor(p.x); goalTy = Math.floor(p.y);
      } else {
        // Patrol: drift to a random floor tile near home.
        goalTx = w.homeTx; goalTy = w.homeTy;
        for (let tries = 0; tries < 12; tries++) {
          const tx = w.homeTx + Math.round((Math.random() * 2 - 1) * 7);
          const ty = w.homeTy + Math.round((Math.random() * 2 - 1) * 7);
          if (!isWall(g, tx, ty)) { goalTx = tx; goalTy = ty; break; }
        }
      }
      const path = findPath(g, Math.floor(w.x), Math.floor(w.y), goalTx, goalTy);
      w.path = path ? path.slice(1).map((t) => ({ x: t.tx + 0.5, y: t.ty + 0.5 })) : null;
    }
    if (w.path && w.path.length) {
      const target = w.path[0];
      const dx = target.x - w.x, dy = target.y - w.y;
      const d = Math.hypot(dx, dy);
      const speed = (w.chasing ? 2.55 : 1.55) + run.levelIndex * 0.14;
      if (d < 0.1) w.path.shift();
      else {
        moveWithCollision(run, w, (dx / d) * speed * dt, (dy / d) * speed * dt, 0.30);
      }
    }
    if (p.invuln <= 0 && distToPlayer < 0.58) hurtPlayer(run, w);
  }
}

export function updateRun(run, input, dt) {
  run.now += dt;
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt * 1.4);
  if (run.pulseFx) {
    run.pulseFx.r += dt * 9;
    run.pulseFx.alpha = Math.max(0, 0.85 * (1 - run.pulseFx.r / run.pulseFx.maxR));
    if (run.pulseFx.r >= run.pulseFx.maxR) run.pulseFx = null;
  }
  run.sparkles = run.sparkles.filter((s) => (s.life -= dt) > 0);
  for (const s of run.sparkles) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.vy += 2.2 * dt; s.vx *= 0.96;
  }
  if (run.phase !== PHASE.PLAYING) return;
  run.levelTime += dt;
  if (run.player.invuln > 0) run.player.invuln -= dt;
  updatePlayer(run, input, dt);
  updateWraiths(run, dt);
  collectPickups(run);
  checkGate(run);
}
