// Notes: yellow legal-pad notes list and editor, saved in the browser.
import { ui, W, H, fill, text, line, topBar, barHit, wrapLines, font, load, save, relTime, caretOn, showAlert, rr, gradient , glyph } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

let notes = load('notes', []); // [{ text, t }]
let view = 'list', current = null, editing = false, scroll = 0, listScroll = 0;
const LINE = 27;

const title = n => (n.text.split('\n').find(l => l.trim()) || 'New Note').trim();
function persist() { notes = notes.filter(n => n.text.trim() || n === current); save('notes', notes.filter(n => n.text.trim())); }
function open() { view = 'list'; current = null; editing = false; }
function paper(top, offset = 0) {
  fill('#fdf4a6', 0, top, W, H - top);
  for (let y = top + LINE - (offset % LINE); y < H; y += LINE) line(0, y + .5, W, y + .5, '#e2d68f');
  line(32.5, top, 32.5, H, 'rgba(195,120,90,.45)'); line(35.5, top, 35.5, H, 'rgba(195,120,90,.45)');
}

function draw() {
  const c = ui.ctx;
  if (view === 'list') {
    topBar('Notes (' + notes.filter(n => n.text.trim()).length + ')', { right: '+' });
    paper(64);
    const list = notes.filter(n => n.text.trim());
    if (!list.length) { text('No Notes', 160, 140, 17, '#a09060', 'center', '700'); return; }
    c.save(); c.beginPath(); c.rect(0, 64, W, H - 64); c.clip();
    list.forEach((n, i) => {
      const y = 64 + i * 44 - listScroll;
      text(title(n), 44, y + 22, 18, '#3d3216', 'left', '400', 190);
      text(relTime(n.t), W - 26, y + 22, 13, '#8b7a45', 'right', '700');
      text('›', W - 10, y + 22, 22, '#8b7a45', 'right');
      line(0, y + 43.5, W, y + 43.5, '#d6c97f');
    });
    c.restore(); return;
  }
  topBar(title(current), { left: '‹ Notes', right: editing ? 'Done' : null, rightBlue: true });
  const bottom = editing ? KB_Y : H - 44;
  const lines = wrapLines(current.text, 268, font(18));
  const contentH = (lines.length + 1) * LINE + 20, area = bottom - 64;
  if (editing) scroll = Math.max(0, contentH - area);
  scroll = Math.max(0, Math.min(scroll, Math.max(0, contentH - area)));
  paper(64, scroll);
  c.save(); c.beginPath(); c.rect(0, 64, W, area); c.clip();
  const dateY = 64 + 14 - scroll;
  text(new Date(current.t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + '  ' + relTime(current.t), W - 10, dateY, 11, '#8b7a45', 'right', '700');
  lines.forEach((l, i) => text(l, 44, 64 + LINE * (i + 2) - 10 - scroll, 18, '#2c230e'));
  if (editing && caretOn()) {
    c.font = font(18); const last = lines[lines.length - 1] || '';
    fill('#2c5fc0', 44 + c.measureText(last).width + 1, 64 + LINE * (lines.length + 1) - 20 - scroll, 2, 20);
  }
  c.restore();
  if (editing) drawKeyboard();
  else {
    fill(gradient(H - 44, H, [[0, '#8a9fb9'], [1, '#56708f']]), 0, H - 44, W, 44);
    rr(140, H - 38, 40, 32, 5, 'rgba(255,255,255,.15)', 'rgba(0,0,0,.35)');
    glyph('trash', 160, H - 22, 18, '#fff');
  }
}

function tap(x, y) {
  const hit = barHit(x, y);
  if (view === 'list') {
    if (hit === 'right') { current = { text: '', t: Date.now() }; notes.unshift(current); view = 'note'; editing = true; resetKeyboard(); return; }
    const list = notes.filter(n => n.text.trim()); const i = Math.floor((y - 64 + listScroll) / 44);
    if (y >= 64 && list[i]) { current = list[i]; view = 'note'; editing = false; scroll = 0; }
    return;
  }
  if (hit === 'left') { persist(); view = 'list'; current = null; return; }
  if (hit === 'right' && editing) { editing = false; persist(); return; }
  if (editing && y >= KB_Y) { const a = keyboardTap(x, y); if (a && a !== true) { current.text = applyAction(current.text, a); current.t = Date.now(); } return; }
  if (!editing && y >= H - 44) {
    if (x > 130 && x < 190) showAlert('Delete Note', 'Delete this note?', ['Cancel', 'Delete'], b => { if (b === 'Delete') { notes = notes.filter(n => n !== current); persist(); view = 'list'; current = null; } });
    return;
  }
  if (!editing && y >= 64) { editing = true; resetKeyboard(!current.text); }
}
function key(e) {
  if (view !== 'note') return false;
  const a = keyAction(e); if (!a) return false;
  editing = true; current.text = applyAction(current.text, a); current.t = Date.now(); return true;
}
function drag(dy) { if (view === 'list') listScroll = Math.max(0, listScroll - dy); else if (!editing) scroll -= dy; }
function close() { if (current) persist(); }

export default { open, draw, tap, key, drag, close };
