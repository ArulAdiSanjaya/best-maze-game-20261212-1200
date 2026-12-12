// WebAudio synth sounds only — no audio files, nothing loaded.
// The context is created on the first user gesture, as browsers require.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { gain = 0.15, delay = 0, lowpass = 1200 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter).connect(env).connect(master);
  src.start(t0);
}

export const sfx = {
  step() { noiseBurst(0.05, { gain: 0.035, lowpass: 700 }); },
  bump() { tone(110, 0.09, { type: 'triangle', gain: 0.10, slideTo: 70 }); },
  shard() {
    tone(880, 0.22, { gain: 0.16 });
    tone(1318, 0.3, { gain: 0.14, delay: 0.07 });
    tone(1760, 0.42, { gain: 0.12, delay: 0.14 });
  },
  firefly() { tone(1568, 0.16, { gain: 0.10, slideTo: 2093 }); },
  unlock() {
    tone(523, 0.3, { type: 'triangle', gain: 0.18 });
    tone(659, 0.3, { type: 'triangle', gain: 0.18, delay: 0.1 });
    tone(784, 0.5, { type: 'triangle', gain: 0.2, delay: 0.2 });
    noiseBurst(0.4, { gain: 0.05, lowpass: 3000, delay: 0.2 });
  },
  locked() { tone(196, 0.18, { type: 'square', gain: 0.06 }); tone(185, 0.22, { type: 'square', gain: 0.06, delay: 0.12 }); },
  pulse() { tone(392, 0.45, { gain: 0.14, slideTo: 1175 }); noiseBurst(0.3, { gain: 0.04, lowpass: 2400 }); },
  hurt() { tone(330, 0.3, { type: 'sawtooth', gain: 0.12, slideTo: 110 }); noiseBurst(0.2, { gain: 0.12, lowpass: 900 }); },
  wraithNear() { tone(740, 0.5, { type: 'sine', gain: 0.05, slideTo: 698 }); },
  clear() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.18, delay: i * 0.12 }));
  },
  dawn() {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.8, { type: 'triangle', gain: 0.16, delay: i * 0.16 }));
    noiseBurst(1.2, { gain: 0.03, lowpass: 4000, delay: 0.5 });
  },
  ui() { tone(660, 0.08, { gain: 0.08 }); },
};
