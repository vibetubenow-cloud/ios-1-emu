import { asset } from './paths.js';
// Small Web Audio player for the game's original sound files (audio/*.mp3).
const ctx = new (window.AudioContext || window.webkitAudioContext)();
const buffers = new Map();
const master = ctx.createGain();
master.connect(ctx.destination);

export function unlock() { if (ctx.state !== 'running') ctx.resume(); }

function load(name) {
  if (!buffers.has(name)) {
    buffers.set(name, fetch(asset('audio/' + name + '.mp3')).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(() => null));
  }
  return buffers.get(name);
}
export function preload(names) { return Promise.all(names.map(load)); }

// play(name, {volume, loop}) -> handle with stop(); resolves `ended` when done.
export function play(name, { volume = 1, loop = false } = {}) {
  const h = { src: null, gain: ctx.createGain(), stopped: false, ended: null };
  h.gain.gain.value = volume;
  h.gain.connect(master);
  h.ended = load(name).then(buf => new Promise(res => {
    if (!buf || h.stopped) return res();
    const s = ctx.createBufferSource();
    s.buffer = buf; s.loop = loop; s.connect(h.gain); s.onended = res; s.start();
    h.src = s;
  }));
  h.stop = () => { h.stopped = true; try { h.src && h.src.stop(); } catch {} };
  h.setVolume = v => { h.gain.gain.value = v; };
  return h;
}

// Voice lines that play one after another (Baldi's math lessons).
export class Queue {
  constructor() { this.items = []; this.cur = null; this.busy = false; }
  add(...names) { this.items.push(...names); if (!this.busy) this.next(); }
  clear() { this.items = []; if (this.cur) this.cur.stop(); this.cur = null; this.busy = false; }
  get talking() { return this.busy; }
  async next() {
    const n = this.items.shift();
    if (!n) { this.busy = false; return; }
    this.busy = true;
    const h = this.cur = play(n);
    await h.ended;
    if (this.cur === h) this.next();
  }
}
