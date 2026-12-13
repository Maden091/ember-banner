// Ember Banner — procedural sound. No audio files: short WebAudio envelopes
// for steps, steel, arrows, embers, mending, specials and the turn banner.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, freq = 1200, delay = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noise(0.06, 0.035, 500); },
  move() { tone(300, 0.12, 'triangle', 0.05, 420); },
  sword() { noise(0.14, 0.14, 2600); tone(180, 0.12, 'square', 0.05, 90); },
  bow() { noise(0.1, 0.08, 3400); tone(900, 0.14, 'sine', 0.05, 1400); },
  ember() { noise(0.3, 0.12, 700); tone(140, 0.3, 'sawtooth', 0.05, 60); },
  spit() { tone(500, 0.16, 'sine', 0.07, 180); },
  heal() { tone(523, 0.18, 'sine', 0.07); tone(784, 0.24, 'sine', 0.07, null, 0.1); },
  hurt() { tone(220, 0.12, 'square', 0.06, 140); },
  death() { tone(320, 0.4, 'triangle', 0.09, 70); noise(0.3, 0.06, 400); },
  coin() { tone(1180, 0.09, 'square', 0.045); tone(1560, 0.14, 'square', 0.045, null, 0.07); },
  banner() { tone(392, 0.22, 'triangle', 0.09); tone(523, 0.3, 'triangle', 0.09, null, 0.14); },
  foeBanner() { tone(196, 0.28, 'triangle', 0.09); tone(147, 0.36, 'triangle', 0.09, null, 0.16); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.14)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.18)); },
  deny() { tone(160, 0.12, 'square', 0.05, 120); },
  // v2 specials and events
  shield() { tone(220, 0.25, 'triangle', 0.1, 330); noise(0.12, 0.06, 900); },
  pierce() { noise(0.16, 0.1, 4200); tone(1200, 0.2, 'sine', 0.06, 2000); },
  nova() { noise(0.45, 0.16, 500); tone(90, 0.45, 'sawtooth', 0.08, 45); },
  sanctuary() { [440, 554, 659].forEach((f, i) => tone(f, 0.4, 'sine', 0.06, null, i * 0.09)); },
  enrage() { tone(110, 0.5, 'sawtooth', 0.1, 220); noise(0.4, 0.08, 300); },
  arrive() { tone(147, 0.3, 'triangle', 0.09); tone(110, 0.4, 'triangle', 0.09, null, 0.15); },
};
