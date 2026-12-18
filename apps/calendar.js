// Calendar (MobileCal): real month grid, month navigation, and events you can add per day.
import { ui, W, H, fill, text, rr, line, topBar, barHit, gradient, textField, load, save, arrowHead } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let events = load('events', {}); // { 'YYYY-M-D': ['title', ...] }
let month, year, selected, adding = null;
const dkey = d => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
const GRID_Y = 120, CELL_H = 38, CELL_W = W / 7;

function open() { const n = new Date(); month = n.getMonth(); year = n.getFullYear(); selected = new Date(n.getFullYear(), n.getMonth(), n.getDate()); adding = null; }
open();

function draw() {
  if (adding !== null) {
    fill('#c5ccd4'); topBar('Add Event', { left: 'Cancel', right: 'Done', rightBlue: true });
    text(selected.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), 160, 86, 14, '#4c566c', 'center', '700');
    textField(10, 104, 300, 40, adding, 'Title', true, { size: 17 });
    drawKeyboard(); return;
  }
  fill('#fff'); topBar('Calendar', { right: '+' });
  fill(gradient(64, GRID_Y, [[0, '#f4f4f6'], [1, '#d4d6dc']]), 0, 64, W, GRID_Y - 64);
  arrowHead(26, 82, 11, -1, '#555'); arrowHead(W - 26, 82, 11, 1, '#555');
  text(MONTHS[month] + ' ' + year, 160, 82, 20, '#333', 'center', '700');
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => text(d, CELL_W * i + CELL_W / 2, 109, 10, '#555', 'center', '700'));
  const first = new Date(year, month, 1).getDay(), days = new Date(year, month + 1, 0).getDate(), today = dkey(new Date());
  for (let i = 0; i < 42; i++) {
    const n = i - first + 1, col = i % 7, r = Math.floor(i / 7), x = col * CELL_W, y = GRID_Y + r * CELL_H;
    const d = new Date(year, month, n), inMonth = n >= 1 && n <= days, k = dkey(d);
    const isSel = k === dkey(selected), isToday = k === today;
    fill(isSel ? gradient(y, y + CELL_H, [[0, '#6b97e8'], [1, '#2d62c8']]) : isToday ? '#7c8aa0' : inMonth ? gradient(y, y + CELL_H, [[0, '#f0f1f3'], [1, '#e2e4e8']]) : '#cdd0d6', x, y, CELL_W, CELL_H);
    ui.ctx.strokeStyle = '#a9acb3'; ui.ctx.lineWidth = .5; ui.ctx.strokeRect(x + .25, y + .25, CELL_W, CELL_H);
    text(String(d.getDate()), x + CELL_W / 2, y + CELL_H / 2 - 2, 18, isSel || isToday ? '#fff' : inMonth ? '#3d4452' : '#8d929b', 'center', '700');
    if (events[k]?.length) { ui.ctx.beginPath(); ui.ctx.arc(x + CELL_W / 2, y + CELL_H - 6, 2.2, 0, Math.PI * 2); ui.ctx.fillStyle = isSel || isToday ? '#fff' : '#555'; ui.ctx.fill(); }
  }
  const listY = GRID_Y + 6 * CELL_H;
  fill('#fff', 0, listY, W, 431 - listY);
  const list = events[dkey(selected)] || [];
  if (!list.length) text('No Events', 160, listY + 30, 15, '#999', 'center', '700');
  list.slice(0, 2).forEach((e, i) => { const y = listY + i * 36; text('all-day', 12, y + 18, 11, '#777', 'left', '700'); text(e, 66, y + 18, 16, '#000', 'left', '700', 200); text('✕', W - 16, y + 18, 13, '#b33', 'right', '700'); line(0, y + 35.5, W, y + 35.5, '#ddd'); });
  if (list.length > 2) text('+' + (list.length - 2) + ' more', W - 12, 422, 11, '#777', 'right');
  fill(gradient(431, H, [[0, '#b0bccd'], [.5, '#6d84a2'], [1, '#56708f']]), 0, 431, W, 49);
  rr(10, 440, 64, 30, 5, gradient(440, 470, [[0, '#8ea0b8'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
  text('Today', 42, 455, 13, '#fff', 'center', '700');
}

function type(a) {
  if (!a || a === true) return;
  if (a === 'return') { done(); return; }
  adding = applyAction(adding, a, { multiline: false });
}
function done() {
  if (adding.trim()) { const k = dkey(selected); (events[k] ||= []).push(adding.trim()); save('events', events); }
  adding = null;
}
function tap(x, y) {
  const hit = barHit(x, y);
  if (adding !== null) {
    if (hit === 'left') adding = null; else if (hit === 'right') done(); else if (y >= KB_Y) type(keyboardTap(x, y));
    return;
  }
  if (hit === 'right') { adding = ''; resetKeyboard(); return; }
  if (y >= 64 && y < 100) {
    if (x < 70) { month--; if (month < 0) { month = 11; year--; } }
    else if (x > W - 70) { month++; if (month > 11) { month = 0; year++; } }
    return;
  }
  if (y >= GRID_Y && y < GRID_Y + 6 * CELL_H) {
    const i = Math.floor((y - GRID_Y) / CELL_H) * 7 + Math.floor(x / CELL_W);
    const first = new Date(year, month, 1).getDay();
    selected = new Date(year, month, i - first + 1);
    if (selected.getMonth() !== month) { month = selected.getMonth(); year = selected.getFullYear(); }
    return;
  }
  const listY = GRID_Y + 6 * CELL_H;
  if (y >= listY && y < 431 && x > W - 40) {
    const i = Math.floor((y - listY) / 36), k = dkey(selected);
    if (events[k]?.[i] !== undefined && i < 2) { events[k].splice(i, 1); if (!events[k].length) delete events[k]; save('events', events); }
    return;
  }
  if (y >= 431 && x < 90) open();
}
function key(e) { if (adding === null) return false; const a = keyAction(e); if (!a) return false; type(a); return true; }

export default { open, draw, tap, key };
