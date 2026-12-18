// YouTube video page: the player on top, then About / Suggested / Comments.
// Comments you post are signed with your Apple account name and saved on this device.
import { ui, W, H, base, fill, text, line, rr, gradient, textField, load, save, showAlert, wrapLines, font } from '../ui.js';
import { packedImage } from '../packs.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';
import { accountName } from '../account.js';
import { player } from './youtube-player.js';
import { drawThumb, wrap, thumbsUp, isFav, toggleFav, related, addHistory } from './youtube.js';

const VID_Y = 64, VID_H = 180, SEG_Y = 250, SEG_H = 30, LIST_Y = 288, SROW = 78;
const SEGS = ['About', 'Suggested', 'Comments'];
let video = null, seg = 1, scroll = 0, composing = false, draft = '', onBack = null, onSearch = null;
let posted = load('ytComments', {});

const bug = packedImage('Applications/YouTube.app/YouTubeBug.png');
const commas = n => n.toLocaleString('en-US');

// Deterministic sample comments for each video.
const NAMES = ['applefan2007', 'ipodkid', 'MacUser88', 'jenny_sk8', 'tubewatcher', 'CupertinoCal', 'retrotech', 'musiclover42', 'dj_spinz', 'gadgetgeek', 'sunsetstrip', 'pixelpusher'];
const LINES = ['this never gets old', 'Watching this on my iPhone right now!!', 'who else is here in 2007?', 'classic.', 'I can\'t stop watching this lol', 'the quality on Wi-Fi is amazing', '5 stars', 'brings back memories', 'one of the best videos on YouTube', 'my favorite part is at the end', 'sent this to all my friends', 'how does this only have this many views'];
function sample(id) {
  let s = 0; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
  return Array.from({ length: 6 }, (_, i) => ({ name: NAMES[Math.floor(rnd() * NAMES.length)], text: LINES[Math.floor(rnd() * LINES.length)], ago: (i + 1) * 3 + Math.floor(rnd() * 20) + ' days ago' }));
}
const comments = v => [...(posted[v[2]] || []).map(c => ({ ...c, ago: agoText(c.t) })), ...sample(v[2])];
function agoText(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' minutes ago' : m < 1440 ? Math.floor(m / 60) + ' hours ago' : Math.floor(m / 1440) + ' days ago'; }

export const watch = {
  get open() { return !!video; },
  show(v, { tab = 1, autoplay = true, back, search } = {}) {
    video = v; seg = tab; scroll = 0; composing = false; draft = ''; onBack = back; onSearch = search;
    if (autoplay) play(v); else player.stop();
  },
  close() { video = null; composing = false; player.stop(); },
  draw() {
    if (player.open) { player.draw(); return; }
    const v = video, c = ui.ctx;
    // header: back arrow, logo, search
    fill(gradient(20, 64, [[0, '#4a4a4a'], [.5, '#2a2a2a'], [.51, '#1c1c1c'], [1, '#111']]), 0, 20, W, 44);
    line(0, 63.5, W, 63.5, '#000');
    c.save(); c.strokeStyle = '#bbb'; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(34, 42); c.lineTo(14, 42); c.moveTo(23, 33); c.lineTo(14, 42); c.lineTo(23, 51); c.stroke();
    c.beginPath(); c.arc(W - 27, 38, 7, 0, Math.PI * 2); c.moveTo(W - 22, 43); c.lineTo(W - 15, 50); c.stroke(); c.restore();
    if (bug.complete && bug.naturalWidth) c.drawImage(bug, 160 - 38, 28, 76, 28);
    // player
    {
      drawThumb(v[2], 0, VID_Y, W, VID_H, 'hq');
      c.save(); c.beginPath(); c.arc(160, VID_Y + VID_H / 2, 26, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.6)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(152, VID_Y + 77); c.lineTo(172, VID_Y + 90); c.lineTo(152, VID_Y + 103); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.restore();
    }
    // segmented control
    fill(gradient(VID_Y + VID_H, LIST_Y, [[0, '#3a3a3a'], [1, '#262626']]), 0, VID_Y + VID_H, W, LIST_Y - VID_Y - VID_H);
    rr(6, SEG_Y, W - 12, SEG_H, 5, '#2c2c2c', '#111');
    const sw = (W - 12) / 3;
    SEGS.forEach((s, i) => {
      if (i === seg) rr(6 + i * sw, SEG_Y, sw, SEG_H, 5, gradient(SEG_Y, SEG_Y + SEG_H, [[0, '#141414'], [1, '#222']]), '#000');
      else if (i) line(6 + i * sw + .5, SEG_Y + 1, 6 + i * sw + .5, SEG_Y + SEG_H - 1, '#111');
      text(s, 6 + i * sw + sw / 2, SEG_Y + SEG_H / 2, 15, i === seg ? '#fff' : '#9a9a9a', 'center', '400');
    });
    // content
    fill('#e8e8e8', 0, LIST_Y, W, H - LIST_Y);
    c.save(); c.beginPath(); c.rect(0, LIST_Y, W, H - LIST_Y); c.clip();
    let end = 0;
    if (seg === 0) end = drawAbout(v);
    else if (seg === 1) end = drawSuggested(v);
    else end = drawComments(v);
    c.restore();
    scroll = Math.max(0, Math.min(scroll, end - (H - LIST_Y)));
    if (composing) {
      fill('#d4d8de', 0, KB_Y - 44, W, 44);
      textField(8, KB_Y - 38, 248, 32, draft, 'Add a comment…', true, { radius: 16 });
      rr(262, KB_Y - 37, 52, 30, 6, draft.trim() ? gradient(KB_Y - 37, KB_Y - 7, [[0, '#6f9cf3'], [1, '#2a62d6']]) : '#9aa6b8', 'rgba(0,0,0,.3)');
      text('Post', 288, KB_Y - 22, 14, '#fff', 'center', '700');
      drawKeyboard();
    }
  },
  tap(x, y) {
    const v = video;
    if (player.open) { player.tap(x, y); return; }
    if (composing) {
      if (y >= KB_Y) { const a = keyboardTap(x, y); if (a === 'return') post(); else if (a && a !== true) draft = applyAction(draft, a, { multiline: false }); }
      else if (y >= KB_Y - 44 && x >= 258) post();
      else if (y < KB_Y - 44) composing = false;
      return;
    }
    if (y < 64) { if (x < 60) { video = null; onBack?.(); } else if (x > W - 60) { video = null; onSearch?.(); } return; }
    if (y < VID_Y + VID_H) { play(v); return; }
    if (y < LIST_Y) { if (y >= SEG_Y && y < SEG_Y + SEG_H) { seg = Math.max(0, Math.min(2, Math.floor((x - 6) / ((W - 12) / 3)))); scroll = 0; } return; }
    const cy = y - LIST_Y + scroll;
    if (seg === 0) {
      for (const b of aboutButtons) if (cy >= b.y && cy < b.y + 36 && x >= b.x && x < b.x + b.w) b.act();
    } else if (seg === 1) {
      const r = related(v)[Math.floor((cy - 6) / SROW)]; if (r) watch.show(r, { back: onBack, search: onSearch });
    } else if (cy >= 6 && cy < 46) { composing = true; resetKeyboard(true); }
  },
  drag(dy) { if (!composing && !player.open) scroll -= dy; },
  press(x, y) { return player.open && player.press(x, y); },
  move(x, y) { if (player.open) player.move(x, y); },
  key(e) {
    if (!composing) return false;
    const a = keyAction(e); if (!a) return false;
    if (a === 'return') post(); else draft = applyAction(draft, a, { multiline: false });
    return true;
  },
};

// Videos play full screen, sideways. Done comes back to this page.
function play(v) {
  addHistory(v);
  player.start(v, {
    done: () => player.stop(),
    next: () => { const r = related(video)[0]; if (r) watch.show(r, { back: onBack, search: onSearch }); else player.stop(); },
    bookmark: () => toggleFav(video),
    share: () => share(video),
  });
}

function post() {
  const t = draft.trim(); if (!t) return;
  (posted[video[2]] ||= []).unshift({ name: accountName() || 'You', text: t, t: Date.now() });
  save('ytComments', posted); draft = ''; composing = false; scroll = 0;
}

let aboutButtons = [];
function drawAbout(v) {
  const [t, by, id, len, views, rating] = v;
  let y = LIST_Y + 8 - scroll;
  const lines = wrap(t, 17, '700', 296, 3);
  rr(6, y, W - 12, 112 + lines.length * 20, 6, '#fff', '#d0d0d0');
  lines.forEach((l, i) => text(l, 14, y + 16 + i * 20, 17, '#000', 'left', '700'));
  y += 10 + lines.length * 20;
  text(by, 14, y + 6, 14, '#555', 'left', '700', 290);
  text(commas(views) + ' views', 14, y + 26, 13, '#777');
  text(len, W - 14, y + 26, 13, '#000', 'right', '700');
  thumbsUp(14, y + 40, '#4a9a2a'); text(rating + '% of viewers liked this', 30, y + 47, 13, '#3f8f22', 'left', '700');
  const by0 = y + 64, fav = isFav(v), bw = (W - 36) / 2;
  aboutButtons = [
    { x: 14, y: by0 - LIST_Y + scroll, w: bw, act: () => toggleFav(v) },
    { x: 22 + bw, y: by0 - LIST_Y + scroll, w: bw, act: () => share(v) },
  ];
  for (const [i, label] of [fav ? 'Favorited' : 'Add to Favorites', 'Share'].entries()) {
    const bx = i ? 22 + bw : 14;
    rr(bx, by0, bw, 36, 7, gradient(by0, by0 + 36, [[0, '#fff'], [1, '#e3e6ea']]), '#a7adb7');
    text((i === 0 && fav ? '★ ' : '') + label, bx + bw / 2, by0 + 18, 15, '#2a4b80', 'center', '700');
  }
  return by0 + 50 - (LIST_Y - scroll);
}
function share(v) {
  const url = 'https://www.youtube.com/watch?v=' + v[2];
  navigator.clipboard?.writeText(url).catch(() => {});
  showAlert('Share', 'Check out this video on YouTube:\n' + url + '\n\nThe link was copied.');
}
function drawSuggested(v) {
  const list = related(v);
  list.forEach((r, i) => {
    const y = LIST_Y + 6 + i * SROW - scroll;
    if (y < LIST_Y - SROW || y > H) return;
    rr(6, y, W - 12, SROW - 6, 3, '#fff', '#d6d6d6');
    drawThumb(r[2], 10, y + 4, 112, SROW - 14);
    const c = ui.ctx; c.save(); c.font = font(12, '700'); const dw = c.measureText(r[3]).width + 8; c.restore();
    rr(122 - dw - 3, y + SROW - 28, dw, 15, 2, 'rgba(0,0,0,.75)'); text(r[3], 122 - dw / 2 - 3, y + SROW - 20.5, 12, '#fff', 'center', '700');
    const tl = wrap(r[0], 14, '400', 176, 2), ty = y + (tl.length === 1 ? 21 : 13);
    tl.forEach((l, j) => text(l, 130, ty + j * 17, 14, '#111', 'left', '400'));
    text(r[1], 130, ty + tl.length * 17 + 1, 12, '#666', 'left', '400', 176);
    text(commas(r[4]) + ' views', 130, ty + tl.length * 17 + 16, 12, '#888', 'left', '400', 176);
  });
  return 6 + list.length * SROW;
}
function drawComments(v) {
  let y = LIST_Y + 6 - scroll;
  rr(6, y, W - 12, 40, 6, '#fff', '#d0d0d0');
  text(accountName() ? 'Add a comment as ' + accountName() + '…' : 'Add a comment…', 16, y + 20, 14, '#999', 'left', '400', 286);
  y += 48;
  const c = ui.ctx;
  for (const cm of comments(v)) {
    const lines = wrapLines(cm.text, 286, font(14));
    const h = 34 + lines.length * 17;
    if (y < H && y + h > LIST_Y) {
      rr(6, y, W - 12, h, 6, '#fff', '#d6d6d6');
      text(cm.name, 16, y + 14, 13, '#2a4b80', 'left', '700', 180);
      text(cm.ago, W - 16, y + 14, 11, '#999', 'right');
      lines.forEach((l, i) => text(l, 16, y + 33 + i * 17, 14, '#222'));
    }
    y += h + 6;
  }
  return y + scroll - LIST_Y;
}
