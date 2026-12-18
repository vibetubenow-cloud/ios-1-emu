// Clock (MobileTimer): World Clock, Alarm, Stopwatch and Timer — all live.
import { ui, W, H, fill, text, rr, line, topBar, barHit, tabBar, tabHit, gradient, drawSwitch, load, save, settings, showAlert, playSound, stopSound } from '../ui.js';
import { RINGTONES } from './ringtones.js';

const TABS = ['World Clock', 'Alarm', 'Stopwatch', 'Timer'];
const CITIES = [['Cupertino', 'America/Los_Angeles'], ['New York', 'America/New_York'], ['London', 'Europe/London'], ['Paris', 'Europe/Paris'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']];
let tab = 0, alarms = load('alarms', []), editing = null; // editing: { h, m, index }
let sw = { running: false, start: 0, acc: 0, laps: [] };
let timer = { h: 0, m: 5, running: false, end: 0 };
let lastFired = '';

const ringPath = () => (RINGTONES.find(r => r.id === settings.ringtone) || RINGTONES[0]).path;
const two = n => String(n).padStart(2, '0');
const fmt12 = (h, m) => settings.clock24 ? two(h) + ':' + two(m) : (h % 12 || 12) + ':' + two(m) + (h < 12 ? ' AM' : ' PM');

function partsIn(tz) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date());
  const g = t => p.find(x => x.type === t)?.value;
  return { h: +g('hour'), m: +g('minute'), s: +g('second'), day: g('weekday') };
}
function analog(cx, cy, r, h, m, s, night) {
  const c = ui.ctx;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = night ? '#222' : '#fff'; c.fill(); c.strokeStyle = '#888'; c.lineWidth = 1.5; c.stroke();
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; line(cx + Math.sin(a) * r * .8, cy - Math.cos(a) * r * .8, cx + Math.sin(a) * r * .92, cy - Math.cos(a) * r * .92, night ? '#bbb' : '#333', 1.5); }
  const hand = (a, len, w, col) => { line(cx, cy, cx + Math.sin(a) * len, cy - Math.cos(a) * len, col, w); };
  hand(((h % 12) + m / 60) * Math.PI / 6, r * .5, 3, night ? '#fff' : '#000');
  hand((m + s / 60) * Math.PI / 30, r * .75, 2, night ? '#fff' : '#000');
  hand(s * Math.PI / 30, r * .82, 1, '#d33');
  c.beginPath(); c.arc(cx, cy, 2.5, 0, Math.PI * 2); c.fillStyle = '#d33'; c.fill();
}
function swTime() { return sw.acc + (sw.running ? Date.now() - sw.start : 0); }
function fmtSw(ms) { const t = Math.floor(ms / 100); return two(Math.floor(t / 600)) + ':' + two(Math.floor(t / 10) % 60) + '.' + (t % 10); }
function bigButton(x, y, w, label, color) {
  rr(x, y, w, 46, 8, gradient(y, y + 46, color === 'green' ? [[0, '#7fdc7f'], [.5, '#3dbb3d'], [1, '#1f9a1f']] : color === 'red' ? [[0, '#f37b75'], [.5, '#d9372f'], [1, '#b8221b']] : [[0, '#e8e8e8'], [.5, '#bdbdbd'], [1, '#a3a3a3']]), 'rgba(0,0,0,.5)');
  text(label, x + w / 2, y + 23, 18, color ? '#fff' : '#333', 'center', '700');
}
function stepper(cx, cy, val, label) {
  rr(cx - 42, cy - 70, 84, 140, 8, '#fff', '#8d939b');
  text('▲', cx, cy - 50, 20, '#4a6aa0', 'center'); text('▼', cx, cy + 50, 20, '#4a6aa0', 'center');
  text(val, cx, cy, 36, '#000', 'center', '700'); text(label, cx, cy + 82, 13, '#ccc', 'center', '700');
}

function draw() {
  fill('#000');
  if (editing) {
    topBar(editing.index >= 0 ? 'Edit Alarm' : 'Add Alarm', { left: 'Cancel', right: 'Save', rightBlue: true });
    fill(gradient(64, 431, [[0, '#2b2f36'], [1, '#101215']]), 0, 64, W, 367);
    stepper(105, 200, settings.clock24 ? two(editing.h) : String(editing.h % 12 || 12), 'Hour');
    stepper(215, 200, two(editing.m), 'Minute');
    if (!settings.clock24) { rr(130, 300, 60, 30, 6, '#fff', '#888'); text(editing.h < 12 ? 'AM' : 'PM', 160, 315, 16, '#000', 'center', '700'); }
    if (editing.index >= 0) bigButton(20, 352, 280, 'Delete Alarm', 'red');
    tabBar(TABS, tab); return;
  }
  if (tab === 0) {
    topBar('World Clock');
    CITIES.forEach(([name, tz], i) => {
      const y = 64 + i * 61, p = partsIn(tz), night = p.h < 6 || p.h >= 18;
      fill(night ? gradient(y, y + 61, [[0, '#26282c'], [1, '#111']]) : gradient(y, y + 61, [[0, '#eef1f5'], [1, '#c9ced6']]), 0, y, W, 61);
      analog(38, y + 30, 25, p.h, p.m, p.s, night);
      text(name, 76, y + 22, 19, night ? '#fff' : '#000', 'left', '700');
      text(p.day, 76, y + 43, 13, night ? '#aaa' : '#555');
      text(fmt12(p.h, p.m), W - 12, y + 31, 19, night ? '#fff' : '#000', 'right', '700');
      line(0, y + 60.5, W, y + 60.5, '#555');
    });
  } else if (tab === 1) {
    topBar('Alarm', { right: '+' });
    fill('#fff', 0, 64, W, 367);
    if (!alarms.length) text('No Alarms', 160, 200, 17, '#999', 'center', '700');
    alarms.forEach((a, i) => {
      const y = 64 + i * 60; text(fmt12(a.h, a.m), 14, y + 30, 26, a.on ? '#000' : '#999', 'left', '700');
      drawSwitch(W - 106, y + 16, a.on); line(0, y + 59.5, W, y + 59.5, '#d9d9d9');
    });
  } else if (tab === 2) {
    topBar('Stopwatch');
    fill(gradient(64, 170, [[0, '#f4f4f4'], [1, '#cfd3d8']]), 0, 64, W, 106);
    text(fmtSw(swTime()), 160, 117, 56, '#000', 'center', '700');
    bigButton(16, 180, 136, sw.running ? 'Lap' : 'Reset');
    bigButton(168, 180, 136, sw.running ? 'Stop' : 'Start', sw.running ? 'red' : 'green');
    fill('#fff', 0, 238, W, 193);
    sw.laps.slice(-4).reverse().forEach((l, i) => { const y = 238 + i * 44, n = sw.laps.length - i; text('Lap ' + n, 14, y + 22, 16, '#000', 'left', '700'); text(fmtSw(l), W - 14, y + 22, 16, '#000', 'right'); line(0, y + 43.5, W, y + 43.5, '#ddd'); });
  } else {
    topBar('Timer');
    fill(gradient(64, 431, [[0, '#2b2f36'], [1, '#101215']]), 0, 64, W, 367);
    if (timer.running) {
      const left = Math.max(0, timer.end - Date.now()), s = Math.ceil(left / 1000);
      text(two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60), 160, 190, 52, '#fff', 'center', '700');
      bigButton(20, 360, 280, 'Cancel', 'red');
    } else {
      stepper(105, 190, String(timer.h), 'hours'); stepper(215, 190, two(timer.m), 'mins');
      text('When Timer Ends: ' + ((RINGTONES.find(r => r.id === settings.ringtone) || RINGTONES[0]).name), 160, 318, 13, '#ccc', 'center');
      bigButton(20, 360, 280, 'Start', 'green');
    }
  }
  tabBar(TABS, tab);
}

function stepHit(x, y, cy) {
  if (Math.abs(x - 105) < 42) return y < cy ? ['h', 1] : ['h', -1];
  if (Math.abs(x - 215) < 42) return y < cy ? ['m', 1] : ['m', -1];
  return null;
}
function tap(x, y) {
  const hit = barHit(x, y);
  const t = tabHit(x, y, 4);
  if (editing) {
    if (hit === 'left') { editing = null; return; }
    if (hit === 'right') { const a = { h: editing.h, m: editing.m, on: true }; if (editing.index >= 0) alarms[editing.index] = a; else alarms.push(a); alarms.sort((p, q) => p.h * 60 + p.m - q.h * 60 - q.m); save('alarms', alarms); editing = null; return; }
    if (y > 130 && y < 270) { const s = stepHit(x, y, 200); if (s) { if (s[0] === 'h') editing.h = (editing.h + s[1] + 24) % 24; else editing.m = (editing.m + s[1] + 60) % 60; } return; }
    if (y > 300 && y < 330 && x > 130 && x < 190 && !settings.clock24) { editing.h = (editing.h + 12) % 24; return; }
    if (editing.index >= 0 && y > 352 && y < 398) { alarms.splice(editing.index, 1); save('alarms', alarms); editing = null; }
    return;
  }
  if (t >= 0) { tab = t; return; }
  if (tab === 1) {
    if (hit === 'right') { const d = new Date(); editing = { h: d.getHours(), m: d.getMinutes(), index: -1 }; return; }
    const i = Math.floor((y - 64) / 60), a = alarms[i];
    if (y >= 64 && a) { if (x > W - 110) { a.on = !a.on; save('alarms', alarms); } else editing = { h: a.h, m: a.m, index: i }; }
  } else if (tab === 2 && y > 180 && y < 226) {
    if (x > 160) { if (sw.running) { sw.acc += Date.now() - sw.start; sw.running = false; } else { sw.start = Date.now(); sw.running = true; } }
    else if (sw.running) sw.laps.push(swTime()); else sw = { running: false, start: 0, acc: 0, laps: [] };
  } else if (tab === 3) {
    if (timer.running) { if (y > 360 && y < 406) timer.running = false; return; }
    if (y > 120 && y < 260) { const s = stepHit(x, y, 190); if (s) { if (s[0] === 'h') timer.h = (timer.h + s[1] + 24) % 24; else timer.m = (timer.m + s[1] + 60) % 60; } return; }
    if (y > 360 && y < 406 && (timer.h || timer.m)) { timer.running = true; timer.end = Date.now() + (timer.h * 3600 + timer.m * 60) * 1000; }
  }
}

function ring(title, msg) {
  const path = ringPath();
  playSound(path, { volume: .6, loop: true });
  if (settings.vibrate) navigator.vibrate?.([400, 200, 400]);
  showAlert(title, msg, ['OK'], () => stopSound(path));
}
// Runs every frame from the core, even when Clock isn't open.
export function clockTick() {
  const d = new Date(), key = d.getHours() + ':' + d.getMinutes();
  if (key !== lastFired) {
    const a = alarms.find(a => a.on && a.h === d.getHours() && a.m === d.getMinutes());
    if (a) { lastFired = key; ring('Alarm', fmt12(a.h, a.m)); }
  }
  if (timer.running && Date.now() >= timer.end) { timer.running = false; ring('Timer Done', ''); }
}

export default { open() { editing = null; }, draw, tap };
