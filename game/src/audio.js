// Tumbleworks — audio.js
// All sounds are synthesised with WebAudio: no audio files, no network.
// The context is created on the first user gesture (browsers require it);
// demo/screenshot runs stay silent, which is fine.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function noiseBuffer(duration) {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return buf;
}

// A low thud: sine drop + filtered noise burst. Volume scales with impact.
export function playThud(strength = 0.5) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const vol = Math.min(1, strength);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120 + vol * 60, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.6 * vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.18);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.08);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  const ngain = ctx.createGain();
  ngain.gain.setValueAtTime(0.4 * vol, t);
  ngain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  src.connect(filter).connect(ngain).connect(master);
  src.start(t);
}

// A wooden snap when a beam breaks: short bright noise crack.
export function playSnap() {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.06);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  filter.Q.value = 1.2;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.5, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

// A creak for a straining beam: slow sawtooth wobble, quiet.
export function playCreak() {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(90, t);
  osc.frequency.linearRampToValueAtTime(70, t + 0.25);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(filter).connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.28);
}

// A soft UI click when a tool is picked or a part placed.
export function playClick() {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(660, t);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.08);
}

// A rising chime when a challenge is passed.
export function playFanfare() {
  if (!ctx || !master) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.11;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.34);
  });
}

// A low descending buzz when a build collapses.
export function playCollapse() {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.5);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  osc.connect(filter).connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.6);
}
