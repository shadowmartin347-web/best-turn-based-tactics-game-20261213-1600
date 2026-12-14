// Tiny WebAudio synth: no audio files, everything is oscillators + noise.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + dur);
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function noise(dur, gain = 0.06, freq = 900) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => noise(0.12, 0.03, 500),
  swing: () => noise(0.16, 0.07, 1600),
  bow: () => { tone(900, 0.18, 'sawtooth', 0.03, -600); noise(0.1, 0.04, 2200); },
  fire: () => { noise(0.4, 0.1, 420); tone(140, 0.35, 'sawtooth', 0.05, -70); },
  hit: () => { tone(180, 0.14, 'square', 0.07, -80); noise(0.1, 0.06, 800); },
  crit: () => { tone(1200, 0.2, 'square', 0.06, -700); noise(0.2, 0.08, 2400); },
  miss: () => noise(0.14, 0.04, 2800),
  heal: () => { tone(523, 0.16, 'sine', 0.06); setTimeout(() => tone(784, 0.22, 'sine', 0.06), 90); },
  death: () => tone(220, 0.45, 'triangle', 0.08, -160),
  turn: () => tone(440, 0.09, 'triangle', 0.045),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.07), i * 130)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.36, 'triangle', 0.07), i * 160)),
  ui: () => tone(520, 0.05, 'triangle', 0.035),
};
