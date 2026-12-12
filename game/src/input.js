// Keyboard and mouse. WASD/arrows walk, Shift sprints, Space (or a
// right-click) fires the lantern pulse, and a left-click on the maze sets
// a dotted click-to-walk route. Hovering previews that route.

import { MAZE_BOX, VIEW_W, VIEW_H } from './config.js';
import { ensureAudio } from './audio.js';

export function createInput(canvas, handlers) {
  const keys = new Set();
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    mouse: { x: -999, y: -999, insideMaze: false },
    hoverTile: null,
  };

  const refreshAxes = () => {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    input.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    input.moveY = (down ? 1 : 0) - (up ? 1 : 0);
    input.sprint = keys.has('shift');
  };

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    ensureAudio();
    if (event.repeat) return;
    keys.add(key === ' ' ? 'space' : key);
    refreshAxes();
    handlers.onKey(key === ' ' ? 'space' : key);
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keys.delete(key === ' ' ? 'space' : key);
    refreshAxes();
  });
  window.addEventListener('blur', () => { keys.clear(); refreshAxes(); });

  canvas.addEventListener('mousemove', (event) => {
    const pos = toCanvas(event);
    input.mouse.x = pos.x;
    input.mouse.y = pos.y;
    input.mouse.insideMaze =
      pos.x >= MAZE_BOX.x && pos.x < MAZE_BOX.x + MAZE_BOX.w &&
      pos.y >= MAZE_BOX.y && pos.y < MAZE_BOX.y + MAZE_BOX.h;
    input.hoverTile = handlers.tileAt(pos.x, pos.y);
  });
  canvas.addEventListener('mousedown', (event) => {
    ensureAudio();
    const pos = toCanvas(event);
    if (event.button === 2) {
      handlers.onPulse();
      return;
    }
    if (event.button === 0) handlers.onClick(pos.x, pos.y);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}
