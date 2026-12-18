// Shared drawing helpers, saved settings, sounds and alerts for the iPhone OS 1.0 screen.
import { packedImage } from './packs.js';
export const W = 320, H = 480;
export const base = 'iphone-os/';
export const art = {};
export const ui = { ctx: null, locked: false, alert: null, sheet: null, batteryLevel: 1, plugged: false, launch: () => {} };   // launch(app, arg) is set by app.js

// ---------- persistence ----------
export function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem('iphoneos-' + key)); return v ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem('iphoneos-' + key, JSON.stringify(value)); } catch {}
}

export const SETTING_DEFAULTS = {
  airplane: false, wifi: true, network: 'Apple Store', keyClicks: true, lockSounds: true,
  vibrate: true, ringtone: 'old-phone', brightness: 1, clock24: false, autoCap: true,
  ringVibrate: true, volume: .7, soundVoicemail: true, soundSMS: true, soundNewMail: true, soundSentMail: true, soundCalendar: true,
  autoLock: 60, passcode: '', bluetooth: false, vpn: false, setTimeAuto: true,
};
export const settings = Object.assign({}, SETTING_DEFAULTS, load('settings', {}));
export function saveSettings() { save('settings', settings); }

// ---------- sound ----------
// Web Audio: decoded buffers, unlocked on the first touch so later sounds (alarms, unlock) also play.
// The firmware clips are quiet, so they get a boost. audioSession 'playback' lets Safari play them
// even with the iPhone's ring/silent switch on.
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
const AC = window.AudioContext || window.webkitAudioContext;
const actx = AC ? new AC() : null;
const BOOST = 2.6;
const buffers = new Map(), playing = new Map();
const srcOf = name => name.includes('/') ? base + name : base + 'sounds/' + name + '.mp3';
function getBuffer(src) {
  if (!buffers.has(src)) buffers.set(src, fetch(src).then(r => r.arrayBuffer())
    .then(d => new Promise((ok, no) => actx.decodeAudioData(d, ok, no)))
    .then(buf => { let peak = 0; for (let ch = 0; ch < buf.numberOfChannels; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; } } buf.peak = peak || 1; return buf; })
    .catch(() => null));
  return buffers.get(src);
}
function unlockAudio() {
  if (!actx) return;
  if (actx.state !== 'running') actx.resume().catch(() => {});
  const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0);
}
// iPhone only accepts the unlock on a finished touch (touchend / pointerup / click), and can pause
// ("interrupt") the audio again later, so every tap tries.
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockAudio, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && actx && actx.state !== 'running') actx.resume().catch(() => {}); });
if (actx) ['lock', 'unlock', 'Tock', 'Tink'].forEach(n => getBuffer(srcOf(n)));

export function playSound(name, { volume = 0.36, loop = false } = {}) {
  const src = srcOf(name);
  volume *= Math.max(0, Math.min(1, settings.volume ?? .7)) / .7;   // Settings › Sounds › volume (0.7 = the old loudness)
  if (!actx) { const a = new Audio(src); a.volume = Math.min(1, volume * BOOST); a.loop = loop; a.play().catch(() => {}); playing.set(src, { stop: () => a.pause() }); return; }
  if (actx.state !== 'running') actx.resume().catch(() => {});
  const handle = { stopped: false, node: null, stop() { this.stopped = true; try { this.node?.stop(); } catch {} } };
  playing.get(src)?.stop();
  playing.set(src, handle);
  getBuffer(src).then(buf => {
    if (!buf || handle.stopped) return;
    const s = actx.createBufferSource(), g = actx.createGain();
    s.buffer = buf; s.loop = loop; g.gain.value = Math.min(volume * BOOST, .9 / buf.peak);   // loud, but never past clipping
    s.connect(g).connect(actx.destination); s.start(0); handle.node = s;
  });
}
export function stopSound(name) {
  const src = srcOf(name), h = playing.get(src);
  if (h) { h.stop(); playing.delete(src); }
}

// Original firmware artwork from the recovered folder, drawn once loaded.
const recArt = {};
export function recoveredImage(path) {
  let im = recArt[path];
  if (!im) im = recArt[path] = packedImage(path);
  return im.complete && im.naturalWidth ? im : null;
}
export function drawRecovered(path, x, y, w, h) { const im = recoveredImage(path); if (im) ui.ctx.drawImage(im, x, y, w ?? im.width, h ?? im.height); }
// A small solid triangle pointing left (-1) or right (1).
export function arrowHead(cx, cy, size, dir, color) {
  const c = ui.ctx; c.beginPath(); c.moveTo(cx + dir * size * .5, cy); c.lineTo(cx - dir * size * .5, cy - size * .55); c.lineTo(cx - dir * size * .5, cy + size * .55); c.closePath(); c.fillStyle = color; c.fill();
}

// ---------- drawing primitives ----------
export function roundRect(c, x, y, w, h, r, fill, stroke, lw = 1) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function rr(x, y, w, h, r, fill, stroke, lw) { roundRect(ui.ctx, x, y, w, h, r, fill, stroke, lw); }
export function fill(color, x = 0, y = 0, w = W, h = H) { ui.ctx.fillStyle = color; ui.ctx.fillRect(x, y, w, h); }
export function line(x1, y1, x2, y2, color = '#ccc', lw = 1) {
  const c = ui.ctx; c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
// Helvetica from the iPhone OS 1.0 firmware (loaded in style.css), falling back to the system's.
export const HELV = '"iPhone Helvetica",Helvetica,Arial,sans-serif';
if (document.fonts) for (const f of ['400 12px "iPhone Helvetica"', '700 12px "iPhone Helvetica"', '12px LockClock']) document.fonts.load(f).catch(() => {});
export function font(size, weight = '400') { return weight + ' ' + size + 'px ' + HELV; }
export function text(str, x, y, size = 13, color = '#222', align = 'left', weight = '400', maxW) {
  const c = ui.ctx; c.save(); c.font = font(size, weight); c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color;
  if (maxW) str = ellipsize(String(str), maxW);
  c.fillText(str, x, y); c.restore();
}
export function ellipsize(str, maxW) {
  const c = ui.ctx; if (c.measureText(str).width <= maxW) return str;
  while (str.length > 1 && c.measureText(str + '…').width > maxW) str = str.slice(0, -1);
  return str + '…';
}
export function gradient(y1, y2, stops) {
  const g = ui.ctx.createLinearGradient(0, y1, 0, y2); stops.forEach(s => g.addColorStop(s[0], s[1])); return g;
}
const artMissing = new Set();
export function image(name, x, y, w, h) {
  const im = art[name];
  if (im) ui.ctx.drawImage(im, x, y, w, h);
  else if (!artMissing.has(name)) { artMissing.add(name); }
}
export function wrapLines(str, maxWidth, f) {
  const c = ui.ctx; c.save(); if (f) c.font = f;
  const out = [];
  for (const para of String(str).split('\n')) {
    let ln = '';
    for (const ch of para) {
      if (c.measureText(ln + ch).width > maxWidth && ln) {
        const sp = ln.lastIndexOf(' ');
        if (sp > 0) { out.push(ln.slice(0, sp)); ln = ln.slice(sp + 1) + ch; } else { out.push(ln); ln = ch; }
      } else ln += ch;
    }
    out.push(ln);
  }
  c.restore(); return out;
}
export const caretOn = () => Math.floor(performance.now() / 530) % 2 === 0;

// ---------- chrome ----------
export function clockText(ampm = true) {
  const d = new Date();
  if (settings.clock24) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (ampm ? (d.getHours() < 12 ? ' AM' : ' PM') : '');
}
export function statusBar(dark = true) {
  const c = ui.ctx;
  // Original SpringBoard "FSO" (black status bar) artwork from the firmware.
  if (art.statusBg) c.drawImage(art.statusBg, 0, 0, W, 20); else fill('rgba(0,0,0,.6)', 0, 0, W, 20);
  let x = 2;
  if (settings.airplane) { image('airplane', 3, 0, 16, 20); x = 21; }
  else { image('bars', 2, 0, 19, 20); image('carrier', 22, 0, 31, 20); x = 55; }
  if (settings.wifi && !settings.airplane) image('wifi', x, 0, 20, 20);
  if (ui.locked) image('lockIcon', 155, 0, 10, 20); else text(clockText(), 160, 10, 12, '#fff', 'center', '700');
  const bx = W - 23;
  image('battery', bx, 0, 21, 20);
  const level = Math.max(0, Math.min(1, ui.batteryLevel)), fw = Math.max(1, Math.round(15 * level));
  const insides = level <= .2 && art.batteryLow ? art.batteryLow : art.batteryFill;
  if (insides) c.drawImage(insides, bx + 2, 5, fw, 7);
  if (ui.plugged) image(level >= .995 ? 'batteryCharged' : 'batteryCharging', bx, 0, 21, 20);
}

// Navigation bar. Buttons: { left: 'Label' | '‹ Label', right: 'Label', rightBlue: bool }
export function topBar(title, { left, right, rightBlue = false, rightDisabled = false } = {}) {
  const c = ui.ctx;
  fill(gradient(20, 64, [[0, '#b0bccd'], [.04, '#8a9fb9'], [.5, '#6d84a2'], [.51, '#617a9a'], [1, '#56708f']]), 0, 20, W, 44);
  line(0, 63.5, W, 63.5, '#2d3642');
  if (title) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowOffsetY = -1;
    text(title, 160, 42, 19, '#fff', 'center', '700', left || right ? 170 : 280); c.restore();
  }
  if (left) barButton(left, 'left');
  if (right) barButton(right, 'right', rightBlue, rightDisabled);
}
function barButton(label, side, blue = false, disabled = false) {
  const c = ui.ctx; const back = label.startsWith('‹'); const str = back ? label.slice(1).trim() : label;
  c.save(); c.font = font(12, '700'); const tw = str === '✎' ? 22 : Math.min(90, c.measureText(str).width); c.restore();
  const w = tw + (back ? 22 : 18), h = 30, y = 27;
  const x = side === 'left' ? 6 : W - 6 - w;
  const fillC = blue ? gradient(y, y + h, [[0, '#6f9cf3'], [.5, '#3874e4'], [1, '#2a62d6']]) : gradient(y, y + h, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]);
  c.beginPath();
  if (back) {
    c.moveTo(x, y + h / 2); c.lineTo(x + 11, y + 1); c.lineTo(x + w - 5, y + 1); c.quadraticCurveTo(x + w, y + 1, x + w, y + 6);
    c.lineTo(x + w, y + h - 5); c.quadraticCurveTo(x + w, y + h - 1, x + w - 5, y + h - 1); c.lineTo(x + 11, y + h - 1); c.closePath();
  } else c.roundRect(x, y, w, h, 5);
  c.fillStyle = fillC; c.fill(); c.strokeStyle = 'rgba(30,45,65,.85)'; c.lineWidth = 1; c.stroke();
  if (str === '✎') drawRecovered('Applications/MobileSMS.app/compose.png', Math.round(x + w / 2 - 12), Math.round(y + h / 2 - 9.5), 24, 19);
  else text(str, x + w / 2 + (back ? 4 : 0), y + h / 2, 12, disabled ? 'rgba(255,255,255,.45)' : '#fff', 'center', '700', 90);
}
export function barHit(x, y) {
  if (y < 20 || y >= 64) return null;
  if (x < 100) return 'left';
  if (x > 220) return 'right';
  return null;
}

// Table row. opts: { detail, toggle, on, chevron, check, h, color, sub }
export function row(y, title, opts = {}) {
  const { detail = '', toggle = false, on = false, chevron = !toggle, check = false, h = 45, color = '#000', sub } = opts;
  fill('#fff', 0, y, W, h); line(0, y + h - .5, W, y + h - .5, '#d9d9d9');
  text(title, 12, sub ? y + h / 2 - 8 : y + h / 2, 17, color, 'left', '700', toggle ? 180 : 230);
  if (sub) text(sub, 12, y + h / 2 + 11, 12, '#777', 'left', '400', 250);
  if (toggle) drawSwitch(W - 106, y + (h - 27) / 2, on);
  else {
    let rx = W - 12;
    if (chevron) { text('›', rx, y + h / 2, 26, '#9a9a9a', 'right', '300'); rx -= 18; }
    if (check) glyph('check', W - 22, y + h / 2, 18, '#385487');
    if (detail) text(detail, rx, y + h / 2, 15, '#385487', 'right', '400', 140);
  }
}
export function drawSwitch(x, y, on) {
  const c = ui.ctx;
  c.save(); c.beginPath(); c.roundRect(x, y, 94, 27, 6); c.clip();
  fill(on ? gradient(y, y + 27, [[0, '#2a63d6'], [.5, '#3c80f0'], [1, '#5e98f5']]) : gradient(y, y + 27, [[0, '#e4e4e4'], [1, '#fff']]), x, y, 94, 27);
  if (on) text('ON', x + 28, y + 14, 15, '#fff', 'center', '700'); else text('OFF', x + 66, y + 14, 15, '#7a7a7a', 'center', '700');
  const kx = on ? x + 55 : x;
  fill(gradient(y, y + 27, [[0, '#cfcfcf'], [1, '#fbfbfb']]), kx, y, 39, 27);
  line(kx + .5, y, kx + .5, y + 27, '#a5a5a5'); line(kx + 38.5, y, kx + 38.5, y + 27, '#a5a5a5');
  c.restore(); rr(x + .5, y + .5, 93, 26, 6, null, '#8f8f8f');
}
export function groupBg() { fill('#c5ccd4'); const c = ui.ctx; c.save(); c.globalAlpha = .18; for (let x = 0; x < W; x += 7) fill('#fff', x, 64, 2, H - 64); c.restore(); }
export function groupRows(y, rows, rowH = 44) {
  // rounded grouped table (Settings style); rows: [{title, detail, toggle, on, chevron, check, color, icon}]
  const c = ui.ctx, x = 9, w = W - 18, h = rows.length * rowH;
  rr(x, y, w, h, 9, '#fff', '#a9abad');
  rows.forEach((r, i) => {
    const ry = y + i * rowH;
    if (i) line(x, ry + .5, x + w, ry + .5, '#d9d9d9');
    const tx = r.icon ? x + 47 : x + 11;   // icon: optional (x, y) => draws a 29x29 Settings icon
    if (r.icon) r.icon(x + 9, ry + (rowH - 29) / 2);
    text(r.title, tx, ry + rowH / 2, 16, r.color || '#000', 'left', '700', r.toggle ? 160 - (tx - x - 11) : 200 - (tx - x - 11));
    if (r.toggle) drawSwitch(x + w - 104, ry + (rowH - 27) / 2, r.on);
    else {
      let rx = x + w - 10;
      if (r.chevron) { text('›', rx, ry + rowH / 2, 24, '#9a9a9a', 'right', '300'); rx -= 16; }
      if (r.check) glyph('check', rx - 8, ry + rowH / 2, 18, '#385487');
      if (r.detail) text(r.detail, rx, ry + rowH / 2, 15, '#385487', 'right', '400', 150);
    }
  });
  return y + h;
}
export function groupHit(y0, n, x, y, rowH = 44) {
  if (x < 9 || x > W - 9 || y < y0) return -1;
  const i = Math.floor((y - y0) / rowH); return i < n ? i : -1;
}

// Bottom tab bar (black, iPhone OS 1.0 style)
export function tabBar(labels, activeIndex, y = 431) {
  fill(gradient(y, H, [[0, '#3a3a3a'], [.48, '#1d1d1d'], [.5, '#0b0b0b'], [1, '#000']]), 0, y, W, H - y);
  const w = W / labels.length;
  labels.forEach((l, i) => {
    if (i === activeIndex) rr(i * w + 3, y + 3, w - 6, H - y - 6, 4, 'rgba(255,255,255,.16)');
    tabGlyph(l, i * w + w / 2, y + 18, i === activeIndex);
    text(l, i * w + w / 2, y + 39, 9, i === activeIndex ? '#fff' : '#999', 'center', '700');
  });
}
// Original firmware tab icons: [normal, selected].
const P = 'Applications/MobilePhone.app/', T = 'Applications/MobileTimer.app/', M = 'Applications/MobileMusicPlayer.app/';
const bar = (dir, n) => [dir + n + '.png', dir + n + '_Sel.png'], tmr = n => [T + n + '_Off.png', T + n + '_On.png'];
const TAB_ICONS = {
  Favorites: bar(P, 'BarFavorites'), Recents: bar(P, 'BarRecents'), Contacts: bar(P, 'BarAB'), Keypad: bar(P, 'BarDialer'), Voicemail: bar(P, 'BarVM'),
  'World Clock': tmr('worldclock'), Alarm: tmr('alarmclock'), Stopwatch: tmr('stopwatch'), Timer: tmr('timer'),
  Playlists: bar(M, 'BarPlaylists'), Artists: bar(M, 'BarArtists'), Songs: bar(M, 'BarSongs'), Videos: bar(M, 'BarVideos'), Albums: bar(M, 'BarAlbums'), More: bar(M, 'BarMore'),
};
function tabGlyph(label, x, y, on) {
  const paths = TAB_ICONS[label], im = paths && recoveredImage(paths[on ? 1 : 0]);
  if (im) { const k = Math.min(1, 28 / im.height); ui.ctx.drawImage(im, x - im.width * k / 2, y - 14, im.width * k, im.height * k); return; }
  if (paths) return;   // still loading
  const c = ui.ctx; c.save();
  c.fillStyle = on ? gradient(y - 10, y + 10, [[0, '#a8d2ff'], [1, '#1f7af0']]) : '#8a8a8a';
  c.beginPath(); c.roundRect(x - 9, y - 9, 18, 18, 4); c.fill(); c.restore();
}
export function tabHit(x, y, n, top = 431) { return y >= top ? Math.min(n - 1, Math.floor(x / (W / n))) : -1; }

export function textField(x, y, w, h, value, placeholder, focused, opts = {}) {
  rr(x, y, w, h, opts.radius ?? 6, '#fff', focused ? '#5b86c9' : '#9aa1aa', focused ? 1.5 : 1);
  const c = ui.ctx; c.save(); c.beginPath(); c.rect(x + 4, y, w - 8, h); c.clip();
  c.font = font(opts.size || 15); const tw = c.measureText(value).width; const avail = w - 20;
  const tx = x + 8 - Math.max(0, tw - avail);
  if (value) text(value, tx, y + h / 2, opts.size || 15, '#000'); else if (placeholder) text(placeholder, x + 8, y + h / 2, opts.size || 15, '#a0a0a0');
  if (focused && caretOn()) fill('#3a78e0', (value ? tx + tw : x + 8) + 1, y + 6, 2, h - 12);
  c.restore();
}

// ---------- alerts ----------
export function showAlert(title, message = '', buttons = ['OK'], onDone) { ui.alert = { title, message, buttons, onDone }; }
// Alerts pop in (zoom past full size, then settle) and shrink/fade out when dismissed, like iPhone OS.
let closingAlert = null;
const alertLayer = document.createElement('canvas');
export function drawAlert() {
  const now = performance.now();
  if (closingAlert && now - closingAlert.at > 200) closingAlert = null;
  const a = ui.alert || closingAlert?.a; if (!a) return;
  a.shownAt ??= now;
  let s, alpha;
  if (ui.alert) {
    const t = Math.min(1, (now - a.shownAt) / 320);
    s = t < .55 ? .6 + .48 * (t / .55) : t < .8 ? 1.08 - .12 * ((t - .55) / .25) : .96 + .04 * ((t - .8) / .2);
    alpha = Math.min(1, t / .35);
  } else {
    const t = (now - closingAlert.at) / 200;
    s = 1 - .15 * t; alpha = 1 - t;
  }
  // Draw the box at full strength on its own layer, then place that layer zoomed and faded,
  // so the box, its text and its buttons all fade together.
  const main = ui.ctx, cw = main.canvas.width, ch = main.canvas.height;
  if (alertLayer.width !== cw || alertLayer.height !== ch) { alertLayer.width = cw; alertLayer.height = ch; }
  const c = alertLayer.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch); c.setTransform(main.getTransform());
  ui.ctx = c; c.save();
  try {
  const titles = wrapLines(a.title, 236, font(18, '700'));
  const lines = a.message ? wrapLines(a.message, 236, font(15)) : [];
  const th = titles.length * 22;
  const h = 34 + th + lines.length * 19 + (lines.length ? 8 : 0) + 64, y = (H - h) / 2, x = 30, w = 260;
  rr(x, y, w, h, 10, gradient(y, y + h, [[0, 'rgba(55,78,125,.96)'], [1, 'rgba(18,34,70,.96)']]), 'rgba(255,255,255,.85)', 2);
  c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowOffsetY = -1;
  titles.forEach((l, i) => text(l, 160, y + 28 + i * 22, 18, '#fff', 'center', '700'));
  lines.forEach((l, i) => text(l, 160, y + 28 + th + 6 + i * 19, 15, '#fff', 'center'));
  c.restore();
  const by = y + h - 56, n = a.buttons.length, bw = (w - 24 - (n - 1) * 8) / n;
  const rects = a.buttons.map((b, i) => {
    const bx = x + 12 + i * (bw + 8);
    rr(bx, by, bw, 43, 7, gradient(by, by + 43, [[0, 'rgba(255,255,255,.42)'], [.5, 'rgba(255,255,255,.18)'], [.51, 'rgba(255,255,255,.06)'], [1, 'rgba(255,255,255,.14)']]), 'rgba(0,0,0,.6)');
    text(b, bx + bw / 2, by + 22, 17, '#fff', 'center', '700', bw - 8);
    return [bx, by, bw, 43];
  });
  if (ui.alert) a.rects = rects;
  } finally { c.restore(); ui.ctx = main; }
  main.save(); main.globalAlpha = alpha;
  fill('rgba(0,0,0,.45)');
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.drawImage(alertLayer, cw / 2 * (1 - s), ch / 2 * (1 - s), cw * s, ch * s);
  main.restore();
}
export function alertTap(x, y) {
  const a = ui.alert; if (!a) return false;
  const i = (a.rects || []).findIndex(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y >= by && y <= by + bh);
  if (i >= 0) { ui.alert = null; closingAlert = { a, at: performance.now() }; a.onDone?.(a.buttons[i], i); }
  return true;
}

export function relTime(ts) {
  const d = new Date(ts), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (d.getMonth() + 1) + '/' + d.getDate() + '/' + String(d.getFullYear()).slice(2);
}

// Small vector glyphs (font-independent): 'pause' | 'play' | 'star' | 'starOutline' | 'trash' | 'reply'
export function glyph(name, x, y, s = 18, color = '#fff') {
  const c = ui.ctx; c.save(); c.fillStyle = color; c.strokeStyle = color; c.lineWidth = 2; c.lineJoin = 'round';
  if (name === 'pause') { c.fillRect(x - s * .35, y - s * .45, s * .25, s * .9); c.fillRect(x + s * .1, y - s * .45, s * .25, s * .9); }
  else if (name === 'play') { c.beginPath(); c.moveTo(x - s * .35, y - s * .45); c.lineTo(x + s * .45, y); c.lineTo(x - s * .35, y + s * .45); c.closePath(); c.fill(); }
  else if (name === 'star' || name === 'starOutline') {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .22 : s * .5, a = -Math.PI / 2 + i * Math.PI / 5; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); if (name === 'star') c.fill(); else { c.lineWidth = 1.5; c.stroke(); }
  } else if (name === 'trash') {
    c.fillRect(x - s * .4, y - s * .4, s * .8, s * .1); c.fillRect(x - s * .12, y - s * .5, s * .24, s * .1);
    c.beginPath(); c.moveTo(x - s * .32, y - s * .25); c.lineTo(x + s * .32, y - s * .25); c.lineTo(x + s * .25, y + s * .5); c.lineTo(x - s * .25, y + s * .5); c.closePath(); c.fill();
  } else if (name === 'next' || name === 'prev') {
    const d = name === 'next' ? 1 : -1;
    for (const off of [-s * .25, s * .25]) { c.beginPath(); c.moveTo(x + off - d * s * .25, y - s * .35); c.lineTo(x + off + d * s * .25, y); c.lineTo(x + off - d * s * .25, y + s * .35); c.closePath(); c.fill(); }
  } else if (name === 'check') {
    c.lineWidth = s * .16; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s * .35, y); c.lineTo(x - s * .08, y + s * .3); c.lineTo(x + s * .38, y - s * .35); c.stroke();
  } else if (name === 'compose') {
    c.lineWidth = 1.5; c.strokeRect(x - s * .45, y - s * .3, s * .7, s * .7);
    c.save(); c.translate(x + s * .1, y - s * .05); c.rotate(-Math.PI / 4); c.fillRect(-s * .08, -s * .55, s * .16, s * .7); c.beginPath(); c.moveTo(-s * .08, s * .17); c.lineTo(s * .08, s * .17); c.lineTo(0, s * .32); c.fill(); c.restore();
  } else if (name === 'reply') {
    c.beginPath(); c.moveTo(x - s * .45, y); c.lineTo(x - s * .05, y - s * .4); c.lineTo(x - s * .05, y - s * .15);
    c.quadraticCurveTo(x + s * .45, y - s * .15, x + s * .45, y + s * .4); c.quadraticCurveTo(x + s * .25, y + s * .1, x - s * .05, y + s * .12); c.lineTo(x - s * .05, y + s * .4); c.closePath(); c.fill();
  }
  c.restore();
}
