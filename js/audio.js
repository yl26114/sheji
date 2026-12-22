// Tiny WebAudio synth for all game SFX. No assets needed.
let ctx = null;
let master = null;
let enabled = true;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { enabled = false; return; }
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function now() { return ctx.currentTime; }

function tone({ type = 'square', from = 440, to = 220, dur = 0.12, vol = 0.5, delay = 0 }) {
  if (!ctx || !enabled) return;
  const t = now() + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise({ dur = 0.12, vol = 0.4, filterFrom = 3000, filterTo = 400, delay = 0 }) {
  if (!ctx || !enabled) return;
  const t = now() + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(filterFrom, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, filterTo), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  shoot() {
    noise({ dur: 0.09, vol: 0.45, filterFrom: 4200, filterTo: 500 });
    tone({ type: 'square', from: 320, to: 90, dur: 0.08, vol: 0.22 });
  },
  dryFire() {
    tone({ type: 'square', from: 180, to: 120, dur: 0.05, vol: 0.18 });
  },
  reload() {
    tone({ type: 'triangle', from: 220, to: 260, dur: 0.07, vol: 0.3 });
    tone({ type: 'triangle', from: 300, to: 420, dur: 0.09, vol: 0.3, delay: 0.16 });
    tone({ type: 'square', from: 500, to: 640, dur: 0.06, vol: 0.22, delay: 0.42 });
  },
  hit() {
    tone({ type: 'square', from: 880, to: 620, dur: 0.05, vol: 0.22 });
  },
  crit() {
    tone({ type: 'square', from: 1320, to: 880, dur: 0.07, vol: 0.26 });
  },
  kill() {
    tone({ type: 'triangle', from: 520, to: 1040, dur: 0.12, vol: 0.34 });
    noise({ dur: 0.16, vol: 0.3, filterFrom: 1800, filterTo: 200 });
  },
  hurt() {
    tone({ type: 'sawtooth', from: 220, to: 70, dur: 0.22, vol: 0.4 });
  },
  jump() {
    tone({ type: 'sine', from: 300, to: 520, dur: 0.12, vol: 0.22 });
  },
  dash() {
    noise({ dur: 0.18, vol: 0.3, filterFrom: 1200, filterTo: 3000 });
  },
  pickup() {
    tone({ type: 'sine', from: 660, to: 990, dur: 0.1, vol: 0.3 });
    tone({ type: 'sine', from: 990, to: 1320, dur: 0.12, vol: 0.26, delay: 0.08 });
  },
  wave() {
    tone({ type: 'triangle', from: 392, to: 392, dur: 0.14, vol: 0.3 });
    tone({ type: 'triangle', from: 523, to: 523, dur: 0.14, vol: 0.3, delay: 0.14 });
    tone({ type: 'triangle', from: 659, to: 659, dur: 0.22, vol: 0.32, delay: 0.28 });
  },
  gameover() {
    tone({ type: 'sawtooth', from: 330, to: 330, dur: 0.25, vol: 0.3 });
    tone({ type: 'sawtooth', from: 262, to: 262, dur: 0.25, vol: 0.3, delay: 0.25 });
    tone({ type: 'sawtooth', from: 196, to: 98, dur: 0.6, vol: 0.34, delay: 0.5 });
  },
};
