// Lantern Labyrinth — entry point. Wires input to the simulation and the
// renderer, owns the phase transitions (title → gardens → dawn), and
// exposes a small debug surface the play-test drives.

import { VIEW_W, VIEW_H, MAZE_BOX } from './config.js';
import {
  PHASE, createRun, startLevel, updateRun, setClickPath,
  lanternPulse, mapPercent, say,
} from './state.js';
import { isWall } from './maze.js';
import { createInput } from './input.js';
import { drawGame, screenToTile } from './render.js';
import { applyShotPreset } from './shots.js';
import { ensureAudio, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || `garden-${Math.floor(Math.random() * 1e9)}`;
const shotName = params.get('shot');

let run = createRun(seed);
startLevel(run, 0);
run.phase = PHASE.TITLE;

function announce(text) {
  if (status) status.textContent = text;
}

function beginRun() {
  ensureAudio();
  run = createRun(seed);
  startLevel(run, 0);
  announce('Garden 1. Find 2 Dawn Shards to open the Dawn Gate.');
  sfx.ui();
}

function nextGarden() {
  ensureAudio();
  startLevel(run, run.levelIndex + 1);
  announce(`${run.garden.level.name}. Find ${run.garden.level.shards} Dawn Shards.`);
  sfx.ui();
}

function nearestFloorTile(tx, ty) {
  if (!isWall(run.garden, tx, ty)) return { tx, ty };
  for (let r = 1; r <= 2; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!isWall(run.garden, tx + dx, ty + dy)) return { tx: tx + dx, ty: ty + dy };
      }
    }
  }
  return null;
}

const input = createInput(canvas, {
  tileAt: (x, y) => screenToTile(run, x, y),
  onPulse: () => {
    if (run.phase === PHASE.PLAYING) lanternPulse(run);
  },
  onClick: (x, y) => {
    if (run.phase === PHASE.TITLE) { beginRun(); return; }
    if (run.phase === PHASE.LEVEL_CLEAR) { nextGarden(); return; }
    if (run.phase === PHASE.DAWN || run.phase === PHASE.GAME_OVER) { beginRun(); return; }
    if (run.phase !== PHASE.PLAYING) return;
    if (x < MAZE_BOX.x || x > MAZE_BOX.x + MAZE_BOX.w || y < MAZE_BOX.y || y > MAZE_BOX.y + MAZE_BOX.h) return;
    const tile = screenToTile(run, x, y);
    if (!tile) return;
    const target = nearestFloorTile(tile.tx, tile.ty);
    if (target && setClickPath(run, target.tx, target.ty)) {
      sfx.ui();
    }
  },
  onKey: (key) => {
    if (key === 'm') {
      const muted = setMuted(!isMuted());
      if (run.garden) say(run, muted ? 'Sound off' : 'Sound on', 1.4);
      return;
    }
    if (key === 'p' || key === 'escape') {
      if (run.phase === PHASE.PLAYING) run.phase = PHASE.PAUSED;
      else if (run.phase === PHASE.PAUSED) run.phase = PHASE.PLAYING;
      return;
    }
    if (key === 'r') {
      if (run.phase !== PHASE.TITLE) beginRun();
      return;
    }
    if (key === 'space' || key === 'f') {
      if (run.phase === PHASE.PLAYING) lanternPulse(run);
      return;
    }
    if (key === 'enter') {
      if (run.phase === PHASE.TITLE) beginRun();
      else if (run.phase === PHASE.LEVEL_CLEAR) nextGarden();
      else if (run.phase === PHASE.DAWN || run.phase === PHASE.GAME_OVER) beginRun();
    }
  },
});

// Screenshot staging: freeze the staged state and flag readiness.
if (shotName && applyShotPreset(run, shotName)) {
  drawGame(ctx, run, input);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (nowMs) => {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    updateRun(run, input, dt);
    drawGame(ctx, run, input);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Debug / play-test surface. Harmless in play; the headless test uses it to
// verify movement, the filling map, the counters and the win path.
window.__game = {
  debug() {
    return {
      phase: run.phase,
      level: run.levelIndex + 1,
      time: run.levelTime || 0,
      steps: run.levelSteps || 0,
      score: run.score,
      hearts: run.hearts,
      shardsHeld: run.shardsHeld || 0,
      shardsNeeded: run.garden ? run.garden.level.shards : 0,
      gateOpen: !!run.gateOpen,
      mapPct: run.garden ? mapPercent(run) : 0,
      player: run.player ? { x: run.player.x, y: run.player.y } : null,
      gate: run.garden ? { tx: run.garden.gate.tx, ty: run.garden.gate.ty } : null,
      start: run.garden ? { tx: run.garden.start.tx, ty: run.garden.start.ty } : null,
      shards: run.garden
        ? run.garden.shards.map((s) => ({ tx: s.tx, ty: s.ty, taken: s.taken }))
        : [],
      wraiths: run.wraiths ? run.wraiths.length : 0,
      stamina: run.player ? run.player.stamina : 0,
      hasPath: !!(run.player && run.player.path),
      totalTime: run.totalTime,
      totalSteps: run.totalSteps,
    };
  },
  test: {
    begin: () => beginRun(),
    teleport(tx, ty) {
      run.player.x = tx + 0.5;
      run.player.y = ty + 0.5;
    },
    giveShards() {
      run.garden.shards.forEach((s) => { s.taken = true; });
      run.shardsHeld = run.garden.level.shards;
      run.gateOpen = true;
    },
    hurt() {
      run.player.invuln = 0;
      const w = run.wraiths[0];
      if (w) { w.x = run.player.x; w.y = run.player.y; w.stunned = 0; }
    },
    setLevel(index) {
      startLevel(run, index);
    },
  },
};
