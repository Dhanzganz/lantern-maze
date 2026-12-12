// WebAudio synth effects only — no audio files, no network.
let ctx = null;
let muted = false;

function ac() {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  const c = ac();
  if (!c || muted) return;
  try {
    const t0 = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  } catch { /* audio is decoration; never break the game */ }
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() { muted = !muted; return muted; },
  step() { tone(190, 0.06, 'triangle', 0.05); },
  shard() { tone(880, 0.18, 'sine', 0.12); tone(1318, 0.28, 'sine', 0.1, 0.07); },
  key() { tone(660, 0.12, 'square', 0.06); tone(990, 0.2, 'square', 0.05, 0.08); },
  door() { tone(140, 0.35, 'sawtooth', 0.08, 0, 320); },
  flare() { tone(300, 0.5, 'sine', 0.1, 0, 1200); },
  flask() { tone(520, 0.15, 'sine', 0.09); tone(780, 0.2, 'sine', 0.08, 0.06); },
  thud() { tone(90, 0.3, 'sawtooth', 0.16, 0, 55); },
  gate() { tone(392, 0.5, 'sine', 0.1); tone(523, 0.6, 'sine', 0.1, 0.12); tone(784, 0.8, 'sine', 0.09, 0.24); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'sine', 0.11, i * 0.13)); },
};
