// Text (MobileSMS): conversation list, new message, and threads with the on-screen keyboard.
import { ui, W, H, fill, text, rr, line, topBar, barHit, textField, wrapLines, font, playSound, load, save, relTime, gradient } from '../ui.js';
import { randomName } from '../random.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

let convos = load('messages', []); // [{ to, msgs: [{ me, text, t }] }]
let view = 'list', current = null, toField = '', body = '', focus = 'body', scroll = 0;
const INPUT_Y = KB_Y - 40;

function persist() { save('messages', convos); }
const markRead = cv => { if (cv?.msgs.some(m => m.unread)) { cv.msgs.forEach(m => { m.unread = false; }); persist(); } };
// arg: { to } opens that conversation (Reply on a new-message alert).
function open(arg) {
  view = 'list'; current = null;
  const cv = arg?.to && convos.find(c => c.to === arg.to);
  if (cv) { current = cv; view = 'thread'; focus = 'body'; scroll = 0; markRead(cv); resetKeyboard(); }
}
export const textBadge = () => convos.reduce((n, c) => n + c.msgs.filter(m => m.unread).length, 0);
function send() {
  const msg = body.trim(); if (!msg) return;
  if (view === 'compose') {
    const to = toField.trim(); if (!to) return;
    current = convos.find(c => c.to.toLowerCase() === to.toLowerCase());
    if (!current) { current = { to, msgs: [] }; convos.unshift(current); }
    view = 'thread';
  }
  current.msgs.push({ me: true, text: msg, t: Date.now() });
  convos = [current, ...convos.filter(c => c !== current)];
  body = ''; scroll = 0; persist(); playSound('SentMessage', { volume: .5 }); resetKeyboard();
}

function bubbleLayout() {
  const f = font(15), out = [];
  for (const m of current.msgs) { const lines = wrapLines(m.text, 190, f); out.push({ m, lines, h: lines.length * 19 + 16 }); }
  return out;
}

function draw() {
  const c = ui.ctx;
  if (view === 'list') {
    fill('#fff'); topBar('Text Messages', { right: '✎' });
    if (!convos.length) { text('No Messages', 160, 200, 17, '#999', 'center', '700'); return; }
    convos.forEach((cv, i) => {
      const y = 64 + i * 64; if (y > H) return;
      const last = cv.msgs[cv.msgs.length - 1];
      if (cv.msgs.some(m => m.unread)) { c.beginPath(); c.arc(9, y + 18, 4.5, 0, Math.PI * 2); c.fillStyle = '#3d82e8'; c.fill(); }
      text(cv.to, 20, y + 18, 17, '#000', 'left', '700', 190);
      text(last ? relTime(last.t) : '', W - 14, y + 18, 13, '#385487', 'right', '700');
      text(last ? last.text.replace(/\n/g, ' ') : '', 14, y + 42, 14, '#777', 'left', '400', 280);
      line(0, y + 63.5, W, y + 63.5, '#d9d9d9');
    });
    return;
  }
  // thread / compose share the bubble area, input bar and keyboard
  fill('#dbe2ed');
  let top = 64;
  if (view === 'compose') {
    topBar('New Message', { left: 'Cancel' });
    fill('#fff', 0, 64, W, 40); line(0, 103.5, W, 103.5, '#c0c0c0');
    text('To:', 10, 84, 15, '#777');
    textField(40, 69, 196, 30, toField, '', focus === 'to', { radius: 4 });
    rr(242, 69, 70, 30, 6, gradient(69, 99, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
    text('Random', 277, 84, 13, '#fff', 'center', '700');
    top = 104;
  } else {
    topBar(current.to, { left: '‹ Messages' });
    const items = bubbleLayout();
    const total = items.reduce((s, b) => s + b.h + 8, 8);
    const area = INPUT_Y - top;
    scroll = Math.max(0, Math.min(scroll, Math.max(0, total - area)));
    let y = top + 8 - Math.max(0, total - area - scroll); // newest at the bottom; drag down to see older
    c.save(); c.beginPath(); c.rect(0, top, W, area); c.clip();
    for (const b of items) {
      const w = Math.max(...b.lines.map(l => { c.font = font(15); return c.measureText(l).width; })) + 28;
      const x = b.m.me ? W - 10 - w : 10;
      rr(x, y, w, b.h, 14, b.m.me ? gradient(y, y + b.h, [[0, '#c9f3a1'], [1, '#8fdc5a']]) : gradient(y, y + b.h, [[0, '#f2f2f2'], [1, '#d6d6d6']]), 'rgba(0,0,0,.25)');
      b.lines.forEach((l, i) => text(l, x + 14, y + 17 + i * 19, 15, '#000'));
      y += b.h + 8;
    }
    c.restore();
  }
  fill(gradient(INPUT_Y, KB_Y, [[0, '#d4d9e1'], [1, '#aab3c0']]), 0, INPUT_Y, W, 40);
  textField(8, INPUT_Y + 6, 240, 28, body.replace(/\n/g, ' '), '', focus === 'body', { radius: 14 });
  const can = body.trim() && (view === 'thread' || toField.trim());
  rr(256, INPUT_Y + 6, 56, 28, 6, can ? gradient(INPUT_Y + 6, INPUT_Y + 34, [[0, '#6f9cf3'], [1, '#2a62d6']]) : '#b7bec9', 'rgba(0,0,0,.3)');
  text('Send', 284, INPUT_Y + 20, 14, '#fff', 'center', '700');
  drawKeyboard();
}

function type(action) {
  if (!action || action === true) return;
  if (focus === 'to') {
    if (action === 'return') { focus = 'body'; return; }
    toField = applyAction(toField, action, { multiline: false });
  } else {
    if (action === 'return') { send(); return; }
    body = applyAction(body, action);
  }
}

function tap(x, y) {
  if (view === 'list') {
    if (barHit(x, y) === 'right') { view = 'compose'; toField = ''; body = ''; focus = 'to'; resetKeyboard(false); return; }
    const i = Math.floor((y - 64) / 64);
    if (y >= 64 && convos[i]) { current = convos[i]; view = 'thread'; focus = 'body'; scroll = 0; markRead(current); resetKeyboard(); }
    return;
  }
  const hit = barHit(x, y);
  if (hit === 'left') { view = 'list'; return; }
  if (y >= KB_Y) { type(keyboardTap(x, y)); return; }
  if (y >= INPUT_Y) { if (x >= 250) send(); else focus = 'body'; return; }
  if (view === 'compose' && y >= 64 && y < 104) {
    if (x >= 238) { toField = randomName(); focus = 'body'; resetKeyboard(); return; }
    focus = 'to'; resetKeyboard(false);
  }
}
function key(e) {
  if (view === 'list') return false;
  const a = keyAction(e); if (!a) return false; type(a); return true;
}
function drag(dy) { if (view === 'thread') scroll += dy; }

export default { open, draw, tap, key, drag, badge: textBadge };
