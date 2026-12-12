// Tiny synthesized sound: footsteps, keys, coins, the gate, and a low
// lantern hum that quickens as the light dies. No audio files, no network.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (ctx || typeof AudioContext === 'undefined') return;
  try { ctx = new AudioContext(); } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, seconds, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.02); },
  bump() { tone(90, 0.09, 'square', 0.03, 60); },
  coin() { tone(1320, 0.09, 'sine', 0.05); tone(1760, 0.14, 'sine', 0.05, null, 0.06); },
  key() { [660, 880, 1320].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, null, i * 0.07)); },
  gateOpen() { tone(220, 0.5, 'sawtooth', 0.04, 440); tone(440, 0.6, 'triangle', 0.05, 880, 0.15); },
  hint() { tone(1046, 0.2, 'sine', 0.04, 1568); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, null, i * 0.11)); },
  lose() { tone(392, 0.5, 'triangle', 0.06, 196); tone(196, 0.8, 'sine', 0.06, 98, 0.3); },
  tick() { tone(1568, 0.04, 'square', 0.015); },
};
