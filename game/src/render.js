// All drawing: the hedge garden under lantern light, the map that fills
// in as you walk, the timed-and-counted HUD, and the title / clear / dawn
// screens. Pure canvas, no images — every leaf is drawn here.

import {
  VIEW_W, VIEW_H, MAZE_BOX, PANEL_BOX, PALETTE,
  formatClock, formatClockShort, STAMINA_MAX,
} from './config.js';
import { isWall, findPath } from './maze.js';
import { PHASE, mapPercent, isExplored } from './state.js';
import { makeRng } from './rng.js';

const decor = makeRng('lantern-decor');
let hoverCache = { key: '', path: null };

export function cameraFor(run) {
  const g = run.garden;
  const fit = Math.min(MAZE_BOX.w / g.tileW, MAZE_BOX.h / g.tileH);
  const tile = Math.max(28, Math.min(34, fit));
  const viewTilesW = MAZE_BOX.w / tile;
  const viewTilesH = MAZE_BOX.h / tile;
  let camX = run.player.x - viewTilesW / 2;
  let camY = run.player.y - viewTilesH / 2;
  camX = Math.max(0, Math.min(Math.max(0, g.tileW - viewTilesW), camX));
  camY = Math.max(0, Math.min(Math.max(0, g.tileH - viewTilesH), camY));
  // When the whole garden fits, centre it in the box.
  const offX = MAZE_BOX.x + Math.max(0, (MAZE_BOX.w - g.tileW * tile) / 2);
  const offY = MAZE_BOX.y + Math.max(0, (MAZE_BOX.h - g.tileH * tile) / 2);
  return { tile, camX, camY, offX, offY };
}

export function screenToTile(run, sx, sy) {
  if (!run.garden) return null;
  const cam = cameraFor(run);
  const tx = Math.floor(cam.camX + (sx - cam.offX) / cam.tile);
  const ty = Math.floor(cam.camY + (sy - cam.offY) / cam.tile);
  if (tx < 0 || ty < 0 || tx >= run.garden.tileW || ty >= run.garden.tileH) return null;
  return { tx, ty };
}

function tileRect(cam, tx, ty) {
  return {
    x: cam.offX + (tx - cam.camX) * cam.tile,
    y: cam.offY + (ty - cam.camY) * cam.tile,
    s: cam.tile,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, colour = PALETTE.ink, align = 'left', weight = 700, font = 'Georgia, serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function drawBackdrop(ctx, run) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0d2018');
  grad.addColorStop(0.55, '#0a1712');
  grad.addColorStop(1, '#071009');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant stars and a low moon over the hedge tops.
  for (let i = 0; i < 90; i++) {
    const x = decor.cellNoise(i, 7, 1) * VIEW_W;
    const y = decor.cellNoise(i, 13, 2) * 90;
    ctx.globalAlpha = 0.25 + decor.cellNoise(i, 3, 3) * 0.6;
    ctx.fillStyle = '#d9ecd2';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f4e9c8';
  ctx.beginPath(); ctx.arc(1218, 40, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d2018';
  ctx.beginPath(); ctx.arc(1209, 34, 14, 0, Math.PI * 2); ctx.fill();
  void run;
}

function hudChip(ctx, x, label, value, colour = PALETTE.ink) {
  roundRect(ctx, x, 14, 118, 56, 10);
  ctx.fillStyle = 'rgba(16,35,26,0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + 59, 30, { size: 12, colour: PALETTE.dim, align: 'center', font: 'Verdana, sans-serif' });
  text(ctx, value, x + 59, 54, { size: 23, colour, align: 'center', font: 'Verdana, sans-serif' });
  return x + 128;
}

function drawHud(ctx, run) {
  text(ctx, 'LANTERN LABYRINTH', 24, 34, { size: 27, colour: PALETTE.gold });
  const level = run.garden ? run.garden.level : null;
  text(ctx, level ? level.name : 'Map the dark · find the Dawn Gate', 25, 62, {
    size: 15, colour: PALETTE.dim, weight: 400, font: 'Verdana, sans-serif',
  });
  let x = 470;
  x = hudChip(ctx, x, 'TIME', formatClock(run.levelTime || 0), '#ffffff');
  x = hudChip(ctx, x, 'STEPS', String(run.levelSteps || 0), '#ffffff');
  x = hudChip(ctx, x, 'SCORE', String(run.score), PALETTE.gold);
  x = hudChip(ctx, x, 'MAP', `${run.garden ? mapPercent(run) : 0}%`, PALETTE.shard);
  // Hearts.
  for (let i = 0; i < 3; i++) {
    const hx = x + 18 + i * 34;
    ctx.font = '26px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = i < run.hearts ? '#ff6b7a' : 'rgba(255,107,122,0.22)';
    ctx.fillText('♥', hx, 44);
  }
}

function drawFloorTile(ctx, cam, tx, ty) {
  const { x, y, s } = tileRect(cam, tx, ty);
  const checker = (tx + ty) % 2 === 0;
  ctx.fillStyle = checker ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(x, y, s + 1, s + 1);
  const n = decor.cellNoise(tx, ty, 5);
  if (n > 0.72) {
    ctx.fillStyle = 'rgba(120,140,84,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + s * (0.3 + n * 0.4), y + s * 0.65, s * 0.22, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (n < 0.16) {
    ctx.fillStyle = 'rgba(90,74,50,0.55)';
    ctx.beginPath();
    ctx.arc(x + s * 0.7, y + s * 0.3, Math.max(1.6, s * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedgeTile(ctx, cam, tx, ty, run) {
  const { x, y, s } = tileRect(cam, tx, ty);
  const g = run.garden;
  const openBelow = !isWall(g, tx, ty + 1);
  // Face first (the shaded south side), then the leafy top.
  ctx.fillStyle = PALETTE.hedgeDark;
  ctx.fillRect(x, y, s + 1, s + 1);
  if (openBelow) {
    ctx.fillStyle = PALETTE.hedgeFace;
    ctx.fillRect(x, y + s * 0.72, s + 1, s * 0.28 + 1);
  }
  const grad = ctx.createLinearGradient(x, y, x, y + s);
  grad.addColorStop(0, '#37965e');
  grad.addColorStop(1, PALETTE.hedgeTop);
  ctx.fillStyle = grad;
  roundRect(ctx, x + 1, y + 1, s - 2, s * (openBelow ? 0.78 : 0.96), Math.min(8, s * 0.24));
  ctx.fill();
  // Leaf speckle, stable per tile.
  for (let i = 0; i < 5; i++) {
    const lx = x + s * (0.14 + decor.cellNoise(tx * 3 + i, ty, 11) * 0.72);
    const ly = y + s * (0.12 + decor.cellNoise(tx, ty * 3 + i, 12) * 0.55);
    ctx.fillStyle = i % 2 ? 'rgba(140,220,160,0.5)' : 'rgba(18,70,40,0.55)';
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(1.6, s * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // The odd night flower in the hedge.
  if (decor.cellNoise(tx, ty, 21) > 0.93) {
    const fx = x + s * 0.5, fy = y + s * 0.34;
    ctx.fillStyle = '#ffb7d5';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * s * 0.09, fy + Math.sin(a) * s * 0.09, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(fx, fy, s * 0.06, 0, Math.PI * 2); ctx.fill();
  }
}

function drawThorns(ctx, cam, run) {
  for (const t of run.garden.thorns) {
    const { x, y, s } = tileRect(cam, t.tx, t.ty);
    ctx.strokeStyle = '#4a2c4f';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const bx = x + s * (0.2 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(bx, y + s * 0.86);
      ctx.quadraticCurveTo(bx + s * 0.16, y + s * 0.5, bx - s * 0.06, y + s * 0.2);
      ctx.stroke();
      ctx.fillStyle = '#c9a7d8';
      ctx.beginPath();
      ctx.moveTo(bx - s * 0.06, y + s * 0.14);
      ctx.lineTo(bx + s * 0.03, y + s * 0.3);
      ctx.lineTo(bx - s * 0.15, y + s * 0.3);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawGate(ctx, cam, run) {
  const g = run.garden;
  const { x, y, s } = tileRect(cam, g.gate.tx, g.gate.ty);
  const cx = x + s / 2, cy = y + s / 2;
  const open = run.gateOpen;
  const pulse = 0.75 + Math.sin(run.now * 3.2) * 0.25;
  // Beacon: a column of dawn light you can steer by from anywhere.
  const beam = ctx.createLinearGradient(0, MAZE_BOX.y, 0, cy);
  beam.addColorStop(0, 'rgba(255,201,77,0)');
  beam.addColorStop(1, `rgba(255,201,77,${open ? 0.5 : 0.28})`);
  ctx.fillStyle = beam;
  ctx.fillRect(cx - s * 0.34, MAZE_BOX.y, s * 0.68, Math.max(0, cy - MAZE_BOX.y));
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 2.1 * pulse);
  glow.addColorStop(0, open ? 'rgba(255,214,110,0.85)' : 'rgba(255,190,80,0.45)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s * 2.2, cy - s * 2.2, s * 4.4, s * 4.4);
  // Stone arch with twin doors.
  ctx.fillStyle = '#8d8574';
  roundRect(ctx, x - s * 0.18, y - s * 0.42, s * 1.36, s * 1.5, s * 0.3);
  ctx.fill();
  ctx.fillStyle = '#6f6757';
  roundRect(ctx, x - s * 0.08, y - s * 0.32, s * 1.16, s * 1.34, s * 0.24);
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(x, y, x, y + s);
  doorGrad.addColorStop(0, open ? '#ffe9a8' : '#b5792e');
  doorGrad.addColorStop(1, open ? '#ffb84d' : '#7c4f16');
  ctx.fillStyle = doorGrad;
  const gap = open ? s * 0.3 : s * 0.03;
  roundRect(ctx, x + s * 0.06, y - s * 0.2, s * 0.44 - gap / 2, s * 1.18, s * 0.16); ctx.fill();
  roundRect(ctx, x + s * 0.5 + gap / 2, y - s * 0.2, s * 0.44 - gap / 2, s * 1.18, s * 0.16); ctx.fill();
  if (open) {
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(cx - gap / 2, y - s * 0.2, gap, s * 1.18);
  } else {
    // The seal: one socket per shard still owed.
    const owed = g.level.shards - run.shardsHeld;
    ctx.fillStyle = '#2b2118';
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.05, s * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.shard;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(owed), cx, cy - s * 0.04, { size: Math.max(13, s * 0.42), colour: PALETTE.shard, align: 'center', font: 'Verdana, sans-serif' });
  }
  // Label so the way out reads at a glance, even shrunk. A gate in the
  // top row wears its label underneath, where the maze box cannot clip it.
  const label = open ? 'DAWN GATE — OPEN!' : 'DAWN GATE';
  ctx.font = '700 15px Verdana, sans-serif';
  const w = ctx.measureText(label).width + 18;
  let labelY = y - s * 0.42 - 30;
  if (labelY < MAZE_BOX.y + 6) labelY = y + s * 1.18;
  roundRect(ctx, cx - w / 2, labelY, w, 24, 12);
  ctx.fillStyle = open ? 'rgba(224,138,30,0.95)' : 'rgba(20,34,24,0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, cx, labelY + 12, { size: 15, colour: open ? '#fff8e6' : PALETTE.gold, align: 'center', font: 'Verdana, sans-serif' });
}

function drawShard(ctx, cam, shard, run) {
  const { x, y, s } = tileRect(cam, shard.tx, shard.ty);
  const cx = x + s / 2;
  const cy = y + s / 2 + Math.sin(run.now * 2.6 + shard.tx) * s * 0.07;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 0.95);
  glow.addColorStop(0, 'rgba(127,231,255,0.75)');
  glow.addColorStop(1, 'rgba(127,231,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(run.now * 1.8 + shard.ty) * 0.18);
  const grad = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.42);
  grad.addColorStop(0, '#e8fbff');
  grad.addColorStop(0.5, PALETTE.shard);
  grad.addColorStop(1, '#1d8fb8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.44);
  ctx.lineTo(s * 0.26, -s * 0.08);
  ctx.lineTo(s * 0.15, s * 0.4);
  ctx.lineTo(-s * 0.15, s * 0.4);
  ctx.lineTo(-s * 0.26, -s * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawFireflies(ctx, cam, run) {
  for (const fly of run.garden.fireflies) {
    if (fly.taken) continue;
    const { x, y, s } = tileRect(cam, fly.tx, fly.ty);
    for (let i = 0; i < 3; i++) {
      const a = run.now * (1.1 + i * 0.35) + fly.phase + i * 2.1;
      const fx = x + s / 2 + Math.cos(a) * s * 0.26;
      const fy = y + s / 2 + Math.sin(a * 1.3) * s * 0.2;
      const glow = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, s * 0.34);
      glow.addColorStop(0, 'rgba(255,233,138,0.95)');
      glow.addColorStop(1, 'rgba(255,233,138,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - s * 0.36, fy - s * 0.36, s * 0.72, s * 0.72);
      ctx.fillStyle = '#fff8cf';
      ctx.beginPath(); ctx.arc(fx, fy, Math.max(2, s * 0.07), 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawPathTrail(ctx, cam, tiles, colour, alpha) {
  if (!tiles || tiles.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  for (let i = 1; i < tiles.length; i++) {
    const { x, y, s } = tileRect(cam, tiles[i].tx, tiles[i].ty);
    ctx.beginPath();
    ctx.arc(x + s / 2, y + s / 2, Math.max(2.4, s * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  const last = tiles[tiles.length - 1];
  const end = tileRect(cam, last.tx, last.ty);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(end.x + end.s / 2, end.y + end.s / 2, end.s * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawWraith(ctx, cam, w, run) {
  const x = cam.offX + (w.x - cam.camX) * cam.tile;
  const y = cam.offY + (w.y - cam.camY) * cam.tile;
  const s = cam.tile;
  const bob = Math.sin(run.now * 3.4 + w.phase) * s * 0.06;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.4, s * 0.34, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Thorn body: a spiky violet mass with a tattered hem.
  const grad = ctx.createRadialGradient(x, y + bob - s * 0.1, s * 0.08, x, y + bob, s * 0.52);
  grad.addColorStop(0, w.stunned > 0 ? '#7d6a9e' : '#5b3a7d');
  grad.addColorStop(1, '#241233');
  ctx.fillStyle = grad;
  ctx.beginPath();
  const spikes = 11;
  for (let i = 0; i <= spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const r = s * (i % 2 ? 0.34 : 0.5) * (1 + Math.sin(run.now * 5 + w.phase + i) * 0.05);
    const px = x + Math.cos(a) * r;
    const py = y + bob + Math.sin(a) * r * 1.08;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  // Eyes: red when hunting, swirly when dazed by a pulse.
  if (w.stunned > 0) {
    text(ctx, '✦ ✦', x, y + bob - s * 0.08, { size: Math.max(13, s * 0.42), colour: '#ffe98a', align: 'center', font: 'Verdana, sans-serif' });
  } else {
    ctx.fillStyle = w.chasing ? '#ff4757' : '#ffb3ba';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * s * 0.16, y + bob - s * 0.1, Math.max(2.4, s * 0.085), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,179,186,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y + bob + s * 0.16, s * 0.14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  if (w.chasing && w.stunned <= 0) {
    text(ctx, '!', x, y + bob - s * 0.72, { size: 24, colour: '#ff4757', align: 'center', font: 'Verdana, sans-serif' });
  }
}

function drawKeeper(ctx, cam, run) {
  const p = run.player;
  const x = cam.offX + (p.x - cam.camX) * cam.tile;
  const y = cam.offY + (p.y - cam.camY) * cam.tile;
  const s = cam.tile;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * s * 0.09 : Math.sin(run.now * 2) * s * 0.02;
  const blink = p.invuln > 0 && Math.floor(run.now * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.42, s * 0.32, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(x, y - s * 0.5, x, y + s * 0.45);
  cloak.addColorStop(0, '#1f8a70');
  cloak.addColorStop(1, '#0d4f3e');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.52 - bob);
  ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.28 - bob, x + s * 0.34, y + s * 0.42);
  ctx.quadraticCurveTo(x, y + s * 0.3, x - s * 0.34, y + s * 0.42);
  ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.28 - bob, x, y - s * 0.52 - bob);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.34, y + s * 0.42);
  ctx.quadraticCurveTo(x, y + s * 0.3, x + s * 0.34, y + s * 0.42);
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#14624e';
  ctx.beginPath(); ctx.arc(x, y - s * 0.34 - bob, s * 0.27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(x + p.facing * s * 0.05, y - s * 0.3 - bob, s * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#263238';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + p.facing * s * 0.05 + side * s * 0.07, y - s * 0.32 - bob, Math.max(1.7, s * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern, held out toward the facing side, swinging as you walk.
  const swing = p.moving ? Math.sin(p.walkPhase) * s * 0.08 : Math.sin(run.now * 2.2) * s * 0.03;
  const lx = x + p.facing * s * 0.46;
  const ly = y - s * 0.02 - bob + swing;
  ctx.strokeStyle = '#5a4020';
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(x + p.facing * s * 0.2, y - s * 0.12 - bob);
  ctx.lineTo(lx, ly - s * 0.2);
  ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.55);
  flame.addColorStop(0, 'rgba(255,236,170,0.95)');
  flame.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = flame;
  ctx.fillRect(lx - s * 0.6, ly - s * 0.6, s * 1.2, s * 1.2);
  ctx.fillStyle = '#3d2c14';
  roundRect(ctx, lx - s * 0.14, ly - s * 0.2, s * 0.28, s * 0.42, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd76e';
  roundRect(ctx, lx - s * 0.1, ly - s * 0.14, s * 0.2, s * 0.3, 3);
  ctx.fill();
  ctx.restore();
}

function drawMaze(ctx, run, input) {
  const g = run.garden;
  const cam = cameraFor(run);
  ctx.save();
  roundRect(ctx, MAZE_BOX.x - 4, MAZE_BOX.y - 4, MAZE_BOX.w + 8, MAZE_BOX.h + 8, 14);
  ctx.fillStyle = '#08130d';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  ctx.clip();
  if (run.shake > 0) {
    ctx.translate((Math.random() - 0.5) * run.shake * 14, (Math.random() - 0.5) * run.shake * 14);
  }
  const tx0 = Math.max(0, Math.floor(cam.camX));
  const ty0 = Math.max(0, Math.floor(cam.camY));
  const tx1 = Math.min(g.tileW - 1, Math.ceil(cam.camX + MAZE_BOX.w / cam.tile));
  const ty1 = Math.min(g.tileH - 1, Math.ceil(cam.camY + MAZE_BOX.h / cam.tile));
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!isWall(g, tx, ty)) drawFloorTile(ctx, cam, tx, ty);
    }
  }
  drawThorns(ctx, cam, run);
  // Hover route preview (mouse aim) under the committed click route.
  if (input && input.hoverTile && run.phase === PHASE.PLAYING && !run.player.path) {
    const key = `${Math.floor(run.player.x)},${Math.floor(run.player.y)}>${input.hoverTile.tx},${input.hoverTile.ty}`;
    if (hoverCache.key !== key) {
      hoverCache = {
        key,
        path: isWall(g, input.hoverTile.tx, input.hoverTile.ty)
          ? null
          : findPath(g, Math.floor(run.player.x), Math.floor(run.player.y), input.hoverTile.tx, input.hoverTile.ty),
      };
    }
    drawPathTrail(ctx, cam, hoverCache.path, '#ffffff', 0.4);
  }
  drawPathTrail(ctx, cam, run.player.pathTiles, PALETTE.gold, 0.9);
  for (const shard of g.shards) if (!shard.taken) drawShard(ctx, cam, shard, run);
  drawFireflies(ctx, cam, run);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (isWall(g, tx, ty)) drawHedgeTile(ctx, cam, tx, ty, run);
    }
  }
  // Fog of the unmapped: hedge silhouettes stay readable, but the garden
  // only truly lights up where your lantern has been.
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const { x, y, s } = tileRect(cam, tx, ty);
      if (!isExplored(run, tx, ty)) {
        ctx.fillStyle = 'rgba(5,16,12,0.66)';
        ctx.fillRect(x, y, s + 1, s + 1);
      } else {
        const d = Math.hypot(tx + 0.5 - run.player.x, ty + 0.5 - run.player.y);
        if (d > 4.6) {
          ctx.fillStyle = `rgba(5,16,12,${Math.min(0.34, (d - 4.6) * 0.07)})`;
          ctx.fillRect(x, y, s + 1, s + 1);
        }
      }
    }
  }
  // Lantern light pool around the keeper.
  const px = cam.offX + (run.player.x - cam.camX) * cam.tile;
  const py = cam.offY + (run.player.y - cam.camY) * cam.tile;
  const pool = ctx.createRadialGradient(px, py, cam.tile * 0.4, px, py, cam.tile * 4.4);
  pool.addColorStop(0, 'rgba(255,214,120,0.34)');
  pool.addColorStop(0.6, 'rgba(255,190,90,0.13)');
  pool.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  // The Dawn Gate draws over hedge and fog alike: its beacon is the one
  // landmark you can always steer by, wherever in the garden you stand.
  drawGate(ctx, cam, run);
  if (run.pulseFx) {
    ctx.strokeStyle = `rgba(255,224,150,${run.pulseFx.alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(
      cam.offX + (run.pulseFx.x - cam.camX) * cam.tile,
      cam.offY + (run.pulseFx.y - cam.camY) * cam.tile,
      run.pulseFx.r * cam.tile, 0, Math.PI * 2,
    );
    ctx.stroke();
  }
  for (const w of run.wraiths) drawWraith(ctx, cam, w, run);
  drawKeeper(ctx, cam, run);
  for (const s of run.sparkles) {
    const sx = cam.offX + (s.x - cam.camX) * cam.tile;
    const sy = cam.offY + (s.y - cam.camY) * cam.tile;
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = s.colour;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawMinimap(ctx, run) {
  const g = run.garden;
  const boxX = PANEL_BOX.x + 18;
  const boxY = PANEL_BOX.y + 52;
  const boxW = PANEL_BOX.w - 36;
  const boxH = 252;
  text(ctx, 'MAP — fills as you explore', boxX, PANEL_BOX.y + 26, {
    size: 16, colour: PALETTE.gold, font: 'Verdana, sans-serif',
  });
  text(ctx, `${mapPercent(run)}%`, boxX + boxW, PANEL_BOX.y + 26, {
    size: 20, colour: PALETTE.shard, align: 'right', font: 'Verdana, sans-serif',
  });
  roundRect(ctx, boxX - 4, boxY - 4, boxW + 8, boxH + 8, 10);
  ctx.fillStyle = '#08130d';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const scale = Math.min(boxW / g.tileW, boxH / g.tileH);
  const ox = boxX + (boxW - g.tileW * scale) / 2;
  const oy = boxY + (boxH - g.tileH * scale) / 2;
  for (let ty = 0; ty < g.tileH; ty++) {
    for (let tx = 0; tx < g.tileW; tx++) {
      const x = ox + tx * scale, y = oy + ty * scale;
      if (!isExplored(run, tx, ty)) {
        ctx.fillStyle = '#0e2016';
        ctx.fillRect(x, y, scale + 0.6, scale + 0.6);
        continue;
      }
      ctx.fillStyle = isWall(g, tx, ty) ? '#2e7d4f' : '#e6d7ae';
      ctx.fillRect(x, y, scale + 0.6, scale + 0.6);
    }
  }
  const dot = (tx, ty, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * scale, oy + (ty + 0.5) * scale, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // The way out is always marked on the map — getting there is the game.
  const gx = ox + (g.gate.tx + 0.5) * scale;
  const gy = oy + (g.gate.ty + 0.5) * scale;
  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = '#7c4f16';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 5 : 10;
    const px = gx + Math.cos(a) * r, py = gy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (const shard of g.shards) {
    if (!shard.taken && isExplored(run, shard.tx, shard.ty)) dot(shard.tx, shard.ty, PALETTE.shard, 5);
  }
  for (const w of run.wraiths) {
    if (isExplored(run, Math.floor(w.x), Math.floor(w.y))) dot(Math.floor(w.x), Math.floor(w.y), '#ff4757', 4.5);
  }
  // Keeper: white ring, teal heart, gentle pulse.
  const px = ox + run.player.x * scale;
  const py = oy + run.player.y * scale;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(px, py, 6.5 + Math.sin(run.now * 4) * 1.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1f8a70';
  ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fill();
  return boxY + boxH + 22;
}

function drawPanel(ctx, run) {
  roundRect(ctx, PANEL_BOX.x - 4, PANEL_BOX.y - 4, PANEL_BOX.w + 8, PANEL_BOX.h + 8, 14);
  ctx.fillStyle = 'rgba(16,35,26,0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  let y = drawMinimap(ctx, run);
  const g = run.garden;
  const x = PANEL_BOX.x + 18;
  const w = PANEL_BOX.w - 36;

  // Objective line with shard pips.
  text(ctx, run.gateOpen ? 'OBJECTIVE: reach the Dawn Gate!' : `OBJECTIVE: ${g.level.shards} Dawn Shards unlock the gate`, x, y + 6, {
    size: 15, colour: run.gateOpen ? PALETTE.gold : PALETTE.ink, font: 'Verdana, sans-serif',
  });
  y += 34;
  for (let i = 0; i < g.level.shards; i++) {
    const cx = x + 16 + i * 40;
    ctx.save();
    ctx.translate(cx, y);
    ctx.fillStyle = i < run.shardsHeld ? PALETTE.shard : 'rgba(127,231,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(9, -2); ctx.lineTo(5, 13); ctx.lineTo(-5, 13); ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  text(ctx, `${run.shardsHeld}/${g.level.shards} shards`, x + 16 + g.level.shards * 40 + 8, y, {
    size: 16, colour: PALETTE.dim, font: 'Verdana, sans-serif',
  });
  y += 34;

  // Compass to the gate: direction + walking distance, not a free route.
  const dx = g.gate.tx + 0.5 - run.player.x;
  const dy = g.gate.ty + 0.5 - run.player.y;
  const dist = Math.round(Math.hypot(dx, dy) / 2);
  const angle = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(x + 20, y + 4);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-8, -8); ctx.lineTo(-3, 0); ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  text(ctx, `Dawn Gate ≈ ${dist} cells that way`, x + 48, y + 4, {
    size: 15, colour: PALETTE.dim, font: 'Verdana, sans-serif',
  });
  y += 38;

  // Lantern stamina: sprint and pulses drink from the same oil.
  text(ctx, 'LANTERN OIL (sprint + pulse)', x, y, {
    size: 12, colour: PALETTE.dim, font: 'Verdana, sans-serif',
  });
  y += 16;
  roundRect(ctx, x, y, w, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  const frac = run.player.stamina / STAMINA_MAX;
  roundRect(ctx, x, y, Math.max(14, w * frac), 14, 7);
  ctx.fillStyle = frac > 0.35 ? PALETTE.gold : '#ff8a5c';
  ctx.fill();
  y += 38;

  const lines = [
    ['WASD / Arrows', 'walk the hedge'],
    ['Click maze', 'walk there (dotted route)'],
    ['Shift', 'sprint · Space / right-click: pulse'],
    ['P pause · M mute · R restart', ''],
  ];
  for (const [key, what] of lines) {
    text(ctx, key, x, y, { size: 14.5, colour: PALETTE.ink, font: 'Verdana, sans-serif' });
    if (what) {
      const kw = ctx.measureText(key).width;
      text(ctx, ` — ${what}`, x + kw, y, { size: 14.5, colour: PALETTE.dim, weight: 400, font: 'Verdana, sans-serif' });
    }
    y += 25;
  }
  y += 4;
  text(ctx, '★ gate   ◆ shard   ● wraith   ◎ you', x, y, {
    size: 14, colour: PALETTE.dim, weight: 400, font: 'Verdana, sans-serif',
  });
}

function drawMessage(ctx, run) {
  if (!run.message || run.now > run.messageUntil) return;
  ctx.font = '700 19px Verdana, sans-serif';
  const w = ctx.measureText(run.message).width + 44;
  const x = MAZE_BOX.x + MAZE_BOX.w / 2 - w / 2;
  const y = MAZE_BOX.y + MAZE_BOX.h - 52;
  roundRect(ctx, x, y, w, 40, 20);
  ctx.fillStyle = 'rgba(8,19,13,0.9)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, run.message, MAZE_BOX.x + MAZE_BOX.w / 2, y + 21, {
    size: 19, colour: '#fff3d6', align: 'center', font: 'Verdana, sans-serif',
  });
}

function overlayCard(ctx, w, h) {
  ctx.fillStyle = 'rgba(4,10,7,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2;
  roundRect(ctx, x, y, w, h, 22);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(23,52,38,0.97)');
  grad.addColorStop(1, 'rgba(12,32,22,0.97)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  return { x, y, w, h };
}

function drawTitle(ctx, run) {
  const card = overlayCard(ctx, 760, 520);
  const cx = VIEW_W / 2;
  let y = card.y + 72;
  text(ctx, 'LANTERN LABYRINTH', cx, y, { size: 54, colour: PALETTE.gold, align: 'center' });
  y += 46;
  text(ctx, 'Map the dark. Find the Dawn Gate.', cx, y, { size: 24, colour: PALETTE.ink, align: 'center', weight: 400 });
  y += 52;
  const how = [
    'Five hedge gardens, each bigger and darker than the last.',
    'Collect the Dawn Shards ◆ to unseal the gold Dawn Gate ★,',
    'fill in the map as you walk, and mind the thorn wraiths —',
    'a touch costs a heart and 5 seconds on the clock.',
    'Dead ends pay in fireflies. Wrong turns cost time.',
  ];
  for (const line of how) {
    text(ctx, line, cx, y, { size: 19, colour: PALETTE.dim, align: 'center', weight: 400, font: 'Verdana, sans-serif' });
    y += 30;
  }
  y += 16;
  text(ctx, 'WASD / Arrows walk · Click maze to walk there · Shift sprint', cx, y, {
    size: 17, colour: PALETTE.ink, align: 'center', font: 'Verdana, sans-serif',
  });
  y += 28;
  text(ctx, 'Space / right-click: lantern pulse — reveals map, dazes wraiths', cx, y, {
    size: 17, colour: PALETTE.ink, align: 'center', font: 'Verdana, sans-serif',
  });
  y += 52;
  const blink = Math.floor(run.now * 1.6) % 2 === 0;
  roundRect(ctx, cx - 190, y - 28, 380, 56, 28);
  ctx.fillStyle = blink ? PALETTE.goldDeep : '#b56f16';
  ctx.fill();
  text(ctx, '▶  Press ENTER or click to enter', cx, y + 1, {
    size: 21, colour: '#fff8e6', align: 'center', font: 'Verdana, sans-serif',
  });
}

function drawLevelClear(ctx, run) {
  const r = run.lastResult;
  const card = overlayCard(ctx, 640, 460);
  const cx = VIEW_W / 2;
  let y = card.y + 64;
  text(ctx, 'GARDEN CLEAR!', cx, y, { size: 44, colour: PALETTE.gold, align: 'center' });
  y += 42;
  text(ctx, r.name, cx, y, { size: 20, colour: PALETTE.dim, align: 'center', weight: 400, font: 'Verdana, sans-serif' });
  y += 56;
  const rows = [
    ['Time', `${formatClock(r.time)}  (par ${formatClockShort(r.par)})`],
    ['Steps', `${r.steps}  (direct route ≈ ${r.parSteps})`],
    ['Map explored', `${r.mapPct}%${r.mapBonus ? '  — full-map bonus!' : ''}`],
    ['Time bonus', `+${r.timeBonus}`],
    ['Garden score', `+${r.gained}`],
    ['Run score', String(run.score)],
  ];
  for (const [label, value] of rows) {
    text(ctx, label, cx - 220, y, { size: 20, colour: PALETTE.dim, font: 'Verdana, sans-serif' });
    text(ctx, value, cx + 220, y, { size: 20, colour: PALETTE.ink, align: 'right', font: 'Verdana, sans-serif' });
    y += 36;
  }
  y += 22;
  text(ctx, 'Press ENTER for the next garden', cx, y, {
    size: 21, colour: PALETTE.gold, align: 'center', font: 'Verdana, sans-serif',
  });
}

function drawGameOver(ctx, run) {
  const card = overlayCard(ctx, 620, 400);
  const cx = VIEW_W / 2;
  let y = card.y + 76;
  text(ctx, 'THE LANTERN GOES OUT', cx, y, { size: 40, colour: '#ff8a96', align: 'center' });
  y += 58;
  const rows = [
    ['Gardens cleared', `${run.levelResults.length} of 5`],
    ['Score', String(run.score)],
    ['Shards found', String(run.totalShards)],
    ['Fireflies', String(run.totalFireflies)],
  ];
  for (const [label, value] of rows) {
    text(ctx, label, cx - 200, y, { size: 20, colour: PALETTE.dim, font: 'Verdana, sans-serif' });
    text(ctx, value, cx + 200, y, { size: 20, colour: PALETTE.ink, align: 'right', font: 'Verdana, sans-serif' });
    y += 38;
  }
  y += 30;
  text(ctx, 'Press R to relight and try again', cx, y, {
    size: 21, colour: PALETTE.gold, align: 'center', font: 'Verdana, sans-serif',
  });
}

function drawDawn(ctx, run) {
  // Dawn breaks over the hedge: warm wash + rising sun behind the card.
  const wash = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  wash.addColorStop(0, 'rgba(255,170,80,0.35)');
  wash.addColorStop(1, 'rgba(255,214,120,0.08)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const card = overlayCard(ctx, 720, 540);
  const cx = VIEW_W / 2;
  let y = card.y + 62;
  text(ctx, '☀ DAWN BREAKS ☀', cx, y, { size: 48, colour: PALETTE.gold, align: 'center' });
  y += 44;
  text(ctx, 'You mapped the whole labyrinth and walked out into morning.', cx, y, {
    size: 19, colour: PALETTE.ink, align: 'center', weight: 400, font: 'Verdana, sans-serif',
  });
  y += 50;
  const rows = [
    ['Total time', formatClock(run.totalTime)],
    ['Total steps', String(run.totalSteps)],
    ['Dawn Shards', String(run.totalShards)],
    ['Fireflies', String(run.totalFireflies)],
    ['Hearts left', `${run.hearts}  (+${run.hearts * 150})`],
    ['FINAL SCORE', String(run.score)],
  ];
  for (const [label, value] of rows) {
    const last = label === 'FINAL SCORE';
    text(ctx, label, cx - 240, y, { size: last ? 24 : 20, colour: last ? PALETTE.gold : PALETTE.dim, font: 'Verdana, sans-serif' });
    text(ctx, value, cx + 240, y, { size: last ? 28 : 20, colour: last ? PALETTE.gold : PALETTE.ink, align: 'right', font: 'Verdana, sans-serif' });
    y += last ? 44 : 36;
  }
  y += 8;
  for (const r of run.levelResults) {
    text(ctx, `Garden ${r.level}: ${formatClock(r.time)} · ${r.steps} steps · map ${r.mapPct}%`, cx, y, {
      size: 16, colour: PALETTE.dim, align: 'center', weight: 400, font: 'Verdana, sans-serif',
    });
    y += 24;
  }
  y += 14;
  text(ctx, 'Press R to walk the labyrinth again', cx, y, {
    size: 20, colour: PALETTE.gold, align: 'center', font: 'Verdana, sans-serif',
  });
}

export function drawGame(ctx, run, input) {
  drawBackdrop(ctx, run);
  drawHud(ctx, run);
  if (run.garden) {
    drawMaze(ctx, run, input);
    drawPanel(ctx, run);
    drawMessage(ctx, run);
  }
  if (run.phase === PHASE.TITLE) drawTitle(ctx, run);
  else if (run.phase === PHASE.PAUSED) {
    const card = overlayCard(ctx, 440, 220);
    text(ctx, 'PAUSED', VIEW_W / 2, card.y + 84, { size: 42, colour: PALETTE.gold, align: 'center' });
    text(ctx, 'Press P to keep walking', VIEW_W / 2, card.y + 146, {
      size: 19, colour: PALETTE.ink, align: 'center', font: 'Verdana, sans-serif',
    });
  } else if (run.phase === PHASE.LEVEL_CLEAR) drawLevelClear(ctx, run);
  else if (run.phase === PHASE.GAME_OVER) drawGameOver(ctx, run);
  else if (run.phase === PHASE.DAWN) drawDawn(ctx, run);
}
