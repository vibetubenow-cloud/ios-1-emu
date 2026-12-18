// YouTube: the classic iPhone YouTube list (thumbnail, two-line title, rating, views, length,
// channel, blue disclosure button) with the original firmware tab icons. Videos play inside the screen.
import { ui, base, font, W, H, fill, text, line, rr, topBar, barHit, gradient, textField, load, save } from '../ui.js';
import { packedImage } from '../packs.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';
import { accountName } from '../account.js';
import { watch } from './youtube-watch.js';

// [title, channel, video id, length, views, rating %] — ids checked against YouTube.
const V = {
  jobs: ['Steve Jobs introduces iPhone in 2007', 'Macworld 2007', 'MnrJzXM7a6o', '10:20', 12784530, 99],
  keynote: ['Apple WWDC iPhone keynote (full)', 'Macworld 2007', 'VQKMoT-6XSg', '1:20:44', 3911204, 98],
  blend: ['Will It Blend? - iPad', 'Blendtec', 'lAl28d6tbko', '1:52', 18522617, 97],
  okgo: ['OK Go - This Too Shall Pass - Rube Goldberg Machine', 'OK Go', 'qybUFnY7Y8w', '3:55', 62870214, 99],
  despacito: ['Luis Fonsi - Despacito ft. Daddy Yankee', 'LuisFonsiVEVO', 'kJQP7kiw5Fk', '4:41', 8519337912, 96],
  gangnam: ['PSY - GANGNAM STYLE (강남스타일) M/V', 'officialpsy', '9bZkp7q19f0', '4:12', 5302114877, 95],
  queen: ['Queen – Bohemian Rhapsody (Official Video Remastered)', 'Queen Official', 'fJ9rUzIMcZQ', '6:00', 1879102551, 99],
  funk: ['Mark Ronson - Uptown Funk (Official Video) ft. Bruno Mars', 'MarkRonsonVEVO', 'OPf0YbXqDm0', '4:30', 5201447330, 98],
  stars: ['OneRepublic - Counting Stars', 'OneRepublicVEVO', 'hT_nvWreIhg', '4:43', 4102853006, 98],
  shape: ['Ed Sheeran - Shape of You (Official Music Video)', 'Ed Sheeran', 'JGwWNGJdvx8', '4:23', 6390115482, 97],
  hello: ['Adele - Hello (Official Music Video)', 'Adele', 'YQHsXMglC9A', '6:07', 3378221409, 98],
  dance: ['Evolution of Dance', 'Judson Laipply', 'dMH0bHeiRNg', '6:00', 305118624, 97],
  charlie: ['Charlie bit my finger - again !', 'HDCYT', '_OBlgSz8sSM', '0:56', 885337461, 96],
  zoo: ['Me at the zoo', 'jawed', 'jNQXAC9IVRw', '0:19', 349502216, 98],
  rain: ['Chocolate Rain', 'Tay Zonday', 'EwTZ2xpQwpA', '5:11', 135880420, 95],
  rick: ['Rick Astley - Never Gonna Give You Up (Official Music Video)', 'Rick Astley', 'dQw4w9WgXcQ', '3:33', 1702266937, 99],
};
const ALL = Object.values(V);
const FEATURED = [V.jobs, V.okgo, V.queen, V.funk, V.blend, V.hello, V.stars, V.keynote];
const MOST_VIEWED = [...ALL].sort((a, b) => b[4] - a[4]);
const TOP_RATED = [...ALL].sort((a, b) => b[5] - a[5] || b[4] - a[4]);
const MOST_RECENT = [V.shape, V.despacito, V.hello, V.funk, V.stars, V.gangnam, V.okgo, V.blend];

// Tabs (original firmware icons).
const TABS = [['Featured', 'Featured'], ['Most Viewed', 'MostViewed'], ['Search', 'Search'], ['Favorites', 'Bookmarks'], ['More', 'More']];
const MORE = [['Most Recent', 'MostRecentMore'], ['Top Rated', 'TopRatedMore'], ['History', 'HistoryMore']];
const icons = {};
function icon(name) {
  let im = icons[name];
  if (!im) im = icons[name] = packedImage('Applications/YouTube.app/' + name + '.png');
  return im.complete && im.naturalWidth ? im : null;
}

let tab = 0, more = null, favorites = load('ytFavorites', []), history = load('ytHistory', []);
let query = '', typing = false, results = null, scroll = 0, editing = false, loadingUntil = 0;
const byId = id => ALL.find(v => v[2] === id);
const favList = () => favorites.map(byId).filter(Boolean);
const histList = () => history.map(byId).filter(Boolean);

function list() {
  if (tab === 0) return FEATURED;
  if (tab === 1) return MOST_VIEWED;
  if (tab === 2) return results || [];
  if (tab === 3) return favList();
  if (more === 'Most Recent') return MOST_RECENT;
  if (more === 'Top Rated') return TOP_RATED;
  if (more === 'History') return histList();
  return null;
}
function title() { return tab === 4 ? (more || 'More') : TABS[tab][0]; }
const TOP = () => tab === 2 ? 108 : 64, ROW = 72, BOTTOM = 431;

function openVideo(v, info) {
  watch.show(v, { tab: info ? 0 : 1, autoplay: !info, back: () => {}, search: () => { tab = 2; more = null; typing = true; resetKeyboard(false); } });
}
export function addHistory(v) { history = [v[2], ...history.filter(id => id !== v[2])].slice(0, 30); save('ytHistory', history); }
export const isFav = v => favorites.includes(v[2]);
export function related(v) { const i = ALL.indexOf(v); return [...ALL.slice(i + 1), ...ALL.slice(0, Math.max(0, i))].filter(r => r !== v).slice(0, 10); }
// The original app shows "Loading..." while it fetches a list from YouTube.
function switchTo(t) { tab = t; scroll = 0; editing = false; loadingUntil = performance.now() + 450; }
export function toggleFav(v) {
  favorites = favorites.includes(v[2]) ? favorites.filter(id => id !== v[2]) : [...favorites, v[2]];
  save('ytFavorites', favorites);
}
function search() {
  const q = query.trim().toLowerCase();
  results = q ? ALL.filter(v => (v[0] + ' ' + v[1]).toLowerCase().includes(q)) : null; typing = false; scroll = 0;
}

// ---------- drawing ----------
const thumbs = {};
function thumb(id, q = 'mq') {
  let im = thumbs[id + q];
  if (!im) { im = thumbs[id + q] = new Image(); im.src = 'https://i.ytimg.com/vi/' + id + '/' + q + 'default.jpg'; }
  return im.complete && im.naturalWidth ? im : null;
}
export function drawThumb(id, x, y, w, h, q) {
  const im = (q && thumb(id, q)) || thumb(id), c = ui.ctx;
  if (!im) { fill('#1a1a1a', x, y, w, h); return; }
  const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k;
  c.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
export function wrap(str, size, weight, maxW, lines) {
  const c = ui.ctx; c.save(); c.font = font(size, weight);
  const words = str.split(' '), out = []; let i = 0;
  while (i < words.length && out.length < lines) {
    let cur = words[i++];
    while (i < words.length && c.measureText(cur + ' ' + words[i]).width <= maxW) cur += ' ' + words[i++];
    out.push(cur);
  }
  let last = out[out.length - 1];
  if (i < words.length || c.measureText(last).width > maxW) {
    while (last.length && c.measureText(last + '...').width > maxW) last = last.slice(0, -1);
    out[out.length - 1] = last.trimEnd() + '...';
  }
  c.restore(); return out;
}
export function thumbsUp(x, y, color) {
  const c = ui.ctx; c.save(); c.strokeStyle = color; c.lineWidth = 1.2; c.lineJoin = 'round';
  c.strokeRect(x, y + 5, 3, 7);
  c.beginPath(); c.moveTo(x + 4, y + 5.5); c.lineTo(x + 6.5, y + 3); c.lineTo(x + 7, y); c.quadraticCurveTo(x + 9.5, y, x + 9, y + 3.5); c.lineTo(x + 8.5, y + 5);
  c.lineTo(x + 12, y + 5); c.quadraticCurveTo(x + 13.5, y + 5.5, x + 12.8, y + 7.5); c.lineTo(x + 11.5, y + 11.5); c.quadraticCurveTo(x + 11, y + 12, x + 10, y + 12); c.lineTo(x + 4, y + 12); c.stroke();
  c.restore();
}
function disclosure(cx, cy) {
  const c = ui.ctx; c.save();
  c.beginPath(); c.arc(cx, cy, 10.5, 0, Math.PI * 2); c.fillStyle = gradient(cy - 10, cy + 10, [[0, '#6aa6ef'], [.5, '#2f74d8'], [.51, '#1d63cc'], [1, '#2b72d9']]); c.fill();
  c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke();
  c.beginPath(); c.moveTo(cx - 2, cy - 4.5); c.lineTo(cx + 2.5, cy); c.lineTo(cx - 2, cy + 4.5); c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  c.restore();
}
function drawRow(v, y) {
  const [t, by, id, len, views, rating] = v;
  drawThumb(id, 0, y + 1, 106, ROW - 2);
  const lines = wrap(t, 13, '700', 172, 2);
  lines.forEach((l, i) => text(l, 113, y + 12 + i * 16, 13, '#000', 'left', '700'));
  const ry = y + 44;
  thumbsUp(113, ry - 7, '#4a9a2a');
  text(rating + '%', 128, ry, 12, '#3f8f22', 'left', '700');
  const c = ui.ctx; c.save(); c.font = font(12, '700'); const rw = c.measureText(rating + '%').width; c.restore();
  text(views + ' views', 128 + rw + 4, ry, 12, '#777', 'left', '400', 160 - rw);
  text(len, 113, y + 60, 12, '#000', 'left', '700');
  c.save(); c.font = font(12, '700'); const lw = c.measureText(len).width; c.restore();
  text(by, 113 + lw + 8, y + 60, 12, '#777', 'left', '700', 172 - lw - 8);
  disclosure(W - 18, y + ROW / 2);
  line(0, y + ROW - .5, W, y + ROW - .5, '#d9d9d9');
}
function drawTabs() {
  const y = BOTTOM;
  fill(gradient(y, H, [[0, '#3a3a3a'], [.48, '#1d1d1d'], [.5, '#0b0b0b'], [1, '#000']]), 0, y, W, H - y);
  const w = W / TABS.length;
  TABS.forEach(([label, ic], i) => {
    const on = i === tab, cx = i * w + w / 2;
    if (on) rr(i * w + 2, y + 2, w - 4, H - y - 4, 4, 'rgba(255,255,255,.14)');
    const im = icon(ic + (on ? 'Selected' : ''));
    if (im) { const k = .72; ui.ctx.drawImage(im, cx - im.width * k / 2, y + 2, im.width * k, im.height * k); }
    text(label, cx, y + 39, 10, on ? '#fff' : '#999', 'center', '700');
  });
}
function drawLoading() {
  const bg = icon('LoadingBackground'), top = TOP();
  if (bg) ui.ctx.drawImage(bg, 0, top, W, BOTTOM - top); else fill('#fff', 0, top, W, BOTTOM - top);
  const c = ui.ctx, step = Math.floor(performance.now() / 85) % 12; c.save(); c.lineCap = 'round'; c.lineWidth = 2.2;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, k = (i - step + 12) % 12; c.strokeStyle = 'rgba(80,80,80,' + (.2 + .8 * k / 11) + ')'; c.beginPath(); c.moveTo(108 + Math.sin(a) * 5, 240 - Math.cos(a) * 5); c.lineTo(108 + Math.sin(a) * 10, 240 - Math.cos(a) * 10); c.stroke(); }
  c.restore();
  text('Loading...', 124, 240, 17, '#555', 'left', '700');
}
function topRight() {
  if (tab === 3 && favorites.length) return editing ? 'Done' : 'Edit';
  if (tab === 4 && more === 'History' && history.length) return 'Clear';
  return null;
}

export const youtube = {
  keepAwake() { return watch.open; },   // no Auto-Lock while a video is on
  open() { typing = false; editing = false; watch.close(); },
  draw() {
    if (watch.open) { watch.draw(); return; }
    fill('#fff');
    const right = topRight();
    topBar(title(), { ...(tab === 4 && more ? { left: '‹ More' } : {}), ...(right ? { right, rightBlue: right === 'Done' } : {}) });
    if (tab === 2) {
      fill(gradient(64, 108, [[0, '#c4ccd6'], [1, '#a5b0bd']]), 0, 64, W, 44);
      textField(8, 71, typing ? 240 : 304, 30, query, 'Search', typing, { radius: 15 });
      if (typing) { rr(254, 72, 60, 28, 5, gradient(72, 100, [[0, '#8ea0b8'], [1, '#4b6283']]), 'rgba(30,45,65,.85)'); text('Cancel', 284, 86, 12, '#fff', 'center', '700'); drawKeyboard(); return; }
    }
    if (performance.now() < loadingUntil) { drawLoading(); drawTabs(); return; }
    const items = list(), top = TOP(), c = ui.ctx;
    if (!items) {   // the More menu
      MORE.forEach(([label, ic], i) => {
        const y = 64 + i * 46, im = icon(ic);
        if (im) c.drawImage(im, 10, y + 23 - im.height / 2);
        text(label, 58, y + 23, 17, '#000', 'left', '700');
        text('›', W - 16, y + 23, 22, '#999', 'center', '400');
        line(0, y + 45.5, W, y + 45.5, '#d9d9d9');
      });
      if (accountName()) text('Signed in as ' + accountName(), 160, 64 + MORE.length * 46 + 24, 13, '#888', 'center', '700', 290);
      drawTabs(); return;
    }
    if (!items.length) text(tab === 3 ? 'No Favorites' : tab === 2 ? (results ? 'No videos' : '') : 'No videos', 160, 220, 17, '#999', 'center', '700');
    c.save(); c.beginPath(); c.rect(0, top, W, BOTTOM - top); c.clip();
    scroll = Math.max(0, Math.min(scroll, items.length * ROW - (BOTTOM - top)));
    items.forEach((v, i) => {
      const y = top + i * ROW - scroll; if (y <= -ROW || y >= BOTTOM) return;
      drawRow(v, y);
      if (editing) {   // delete buttons over the thumbnails
        c.save(); c.beginPath(); c.arc(16, y + ROW / 2, 10, 0, Math.PI * 2); c.fillStyle = gradient(y + 26, y + 46, [[0, '#f37a73'], [1, '#c4241b']]); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#fff'; c.fillRect(10, y + ROW / 2 - 1.5, 12, 3); c.restore();
      }
    });
    c.restore();
    drawTabs();
  },
  tap(x, y) {
    if (watch.open) { watch.tap(x, y); return; }
    if (tab === 2 && typing) {
      if (y >= KB_Y) { const a = keyboardTap(x, y); if (a === 'return') search(); else if (a && a !== true) query = applyAction(query, a, { multiline: false }); }
      else if (y >= 64 && y < 108 && x > 250) { typing = false; query = ''; results = null; }
      else if (y < 64 || y > 108) typing = false;
      return;
    }
    if (y >= BOTTOM) {
      const t = Math.min(TABS.length - 1, Math.floor(x / (W / TABS.length)));
      if (t === tab && tab === 4) more = null;
      if (t !== tab) switchTo(t); return;
    }
    const hit = barHit(x, y);
    if (hit === 'right' && topRight()) {
      if (tab === 3) editing = !editing;
      else { history = []; save('ytHistory', history); }
      return;
    }
    if (tab === 4 && more && hit === 'left') { more = null; scroll = 0; return; }
    if (tab === 2 && y >= 64 && y < 108) { typing = true; resetKeyboard(false); return; }
    if (performance.now() < loadingUntil) return;
    const items = list();
    if (!items) { const i = Math.floor((y - 64) / 46); if (y >= 64 && MORE[i]) { more = MORE[i][0]; scroll = 0; loadingUntil = performance.now() + 450; } return; }
    const top = TOP(), v = items[Math.floor((y - top + scroll) / ROW)];
    if (y < top || !v) return;
    if (editing) { if (x < 40) { toggleFav(v); if (!favorites.length) editing = false; } return; }
    openVideo(v, x > W - 40);
  },
  drag(dy) { if (watch.open) watch.drag(dy); else scroll -= dy; },
  press(x, y) { return watch.open && watch.press(x, y); },
  move(x, y) { if (watch.open) watch.move(x, y); },
  key(e) {
    if (watch.open) return watch.key(e);
    if (tab !== 2) return false;
    const a = keyAction(e); if (!a) return false;
    typing = true; if (a === 'return') search(); else query = applyAction(query, a, { multiline: false });
    return true;
  },
};
