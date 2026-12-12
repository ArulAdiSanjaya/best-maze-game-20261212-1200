// Lantern Labyrinth — tuning constants and the five gardens of the run.
// One clear job: every number the rest of the game agrees on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The maze viewport (left) and the map panel (right) inside the canvas.
export const MAZE_BOX = { x: 22, y: 96, w: 858, h: 600 };
export const PANEL_BOX = { x: 894, y: 96, w: 364, h: 600 };
export const HUD_H = 82;

export const PLAYER_RADIUS = 0.30;      // in tile units
export const PLAYER_SPEED = 4.6;        // tiles per second, walking
export const SPRINT_MULT = 1.55;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 30;        // per second while sprinting
export const STAMINA_REGEN = 20;        // per second while not
export const PULSE_COST = 35;           // stamina for a lantern pulse
export const PULSE_RADIUS = 4.2;        // tiles revealed / wraiths stunned
export const PULSE_STUN = 2.6;          // seconds a wraith stands dazed
export const HURT_INVULN = 1.6;         // seconds of grace after a hit
export const HURT_TIME_PENALTY = 5;     // seconds added to the clock
export const THORN_SLOW = 0.45;         // speed multiplier inside thorns
export const START_HEARTS = 3;

// Score values. A wrong turn costs time; a dead end pays in fireflies.
export const SCORE_SHARD = 250;
export const SCORE_FIREFLY = 40;
export const SCORE_MAP_FULL = 300;
export const SCORE_LEVEL_CLEAR = 500;
export const SCORE_HEART_LEFT = 150;

// Five gardens. Each is bigger, darker, and better patrolled than the last,
// and each asks for one more Dawn Shard before its gate will open.
export const LEVELS = [
  { name: 'Garden 1 · First Hedge', cols: 13, rows: 9,  shards: 2, wraiths: 1, fireflies: 6,  thorns: 3,  braid: 0.10, par: 75 },
  { name: 'Garden 2 · Bramble Rows', cols: 15, rows: 10, shards: 3, wraiths: 2, fireflies: 8,  thorns: 5,  braid: 0.12, par: 105 },
  { name: 'Garden 3 · The Sunken Court', cols: 17, rows: 11, shards: 3, wraiths: 2, fireflies: 10, thorns: 7,  braid: 0.14, par: 135 },
  { name: 'Garden 4 · Thornwatch', cols: 19, rows: 13, shards: 4, wraiths: 3, fireflies: 12, thorns: 9,  braid: 0.15, par: 170 },
  { name: 'Garden 5 · Heart of the Labyrinth', cols: 21, rows: 14, shards: 4, wraiths: 4, fireflies: 14, thorns: 12, braid: 0.16, par: 210 },
];

export const PALETTE = {
  ink: '#eaf3e2',
  dim: '#9db8a4',
  gold: '#ffc94d',
  goldDeep: '#e08a1e',
  shard: '#7fe7ff',
  firefly: '#ffe98a',
  danger: '#ff6b7a',
  panel: '#10231a',
  panelEdge: '#2c5741',
  hedgeTop: '#2e7d4f',
  hedgeFace: '#1d5c39',
  hedgeDark: '#123d27',
  floorA: '#d9c9a3',
  floorB: '#cbb98f',
  floorMoss: '#a8b47e',
  night: '#0a1410',
};

export function formatClock(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  const whole = Math.floor(rest);
  const tenth = Math.floor((rest - whole) * 10);
  return `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenth}`;
}

export function formatClockShort(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
