// Safari, laid out like iPhone OS 1.0 Safari with its original firmware artwork:
// page title, + / address field (reload) / Google search field on top; Back, Forward,
// Bookmarks and Pages at the bottom.
// Most sites refuse to be shown inside another page, so pages open as Internet Archive copies
// (bookmarks: 2007 snapshots; typed addresses and search results: the latest copy).
// Google's home and results pages are drawn here, in their 2007 mobile style; results come
// from the project's backend (/api/search).
import { ui, base, W, H, fill, text, line, rr, gradient, wrapLines, font, recoveredImage, load, save, caretOn, showAlert } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';
import { showWeb, webLoaded } from '../webview.js';

const ART = 'Applications/MobileSafari.app/';
const ARCHIVE = 'https://web.archive.org/web/20070701/';
const LATEST = 'https://web.archive.org/web/' + new Date().getFullYear() + 'if_/';
const FRAMEABLE = /^https:\/\/(wiby\.me\/|web\.archive\.org\/)/;
const GOOGLE = 'google:home';
const STATIC = [   // the firmware's own default bookmarks (StaticBookmarks.json), plus a few
  ['Google', GOOGLE],
  ['Apple', ARCHIVE + 'http://www.apple.com/iphone/'],
  ['Yahoo!', ARCHIVE + 'http://www.yahoo.com/'],
  ['Wikipedia', ARCHIVE + 'http://en.wikipedia.org/wiki/IPhone'],
  ['YouTube', ARCHIVE + 'http://www.youtube.com/'],
  ['Wiby', 'https://wiby.me/'],
];

const BAR_H = 60, CONTENT_Y = 20 + BAR_H, TOOL_Y = H - 44;
const HOME_SEARCH_Y = 50, URL_X = 34, URL_W = 188, SEARCH_X = 228, SEARCH_W = 86, FIELD_Y = 42, FIELD_H = 31;

// ---------- state ----------
let back = [], fwd = [], cur = { kind: 'home' };   // entries: { kind: 'home' | 'search' | 'page', q?, url? }
let editing = null, draft = '';                    // editing: 'url' | 'search'
let sheet = null;                                  // 'bookmarks' | 'history' | 'add'
let userBookmarks = load('safariBookmarks', []), history = load('safariHistory', []);
let scroll = 0, loadStart = 0;
const searches = {};                               // q -> { results, loading, error }

const label = u => !u ? '' : u === GOOGLE ? 'www.google.com' : (u.startsWith(ARCHIVE) ? u.slice(ARCHIVE.length) : u.startsWith(LATEST) ? u.slice(LATEST.length) : u).replace(/^https?:\/\//, '');
const viaArchive = u => FRAMEABLE.test(u) ? u : LATEST + u;
const entryUrl = e => e.kind === 'home' ? GOOGLE : e.kind === 'search' ? 'http://www.google.com/m/search?q=' + encodeURIComponent(e.q) : e.url;
function pageTitle(e) {
  if (e.kind === 'home') return 'Google';
  if (e.kind === 'search') return e.q + ' - Google Search';
  const host = label(e.url).split('/')[0];
  return STATIC.find(b => b[1] === e.url)?.[0] || userBookmarks.find(b => b[1] === e.url)?.[0] || host.replace(/^www\./, '');
}

function navigate(e) {
  back.push(cur); fwd = []; show(e);
}
function show(e) {
  cur = e; scroll = 0; editing = null; sheet = null; loadStart = performance.now();
  if (e.kind === 'search' && !searches[e.q]) runSearch(e.q);
  history = [{ title: pageTitle(e), url: entryUrl(e), t: Date.now() }, ...history.filter(h => h.url !== entryUrl(e))].slice(0, 40);
  save('safariHistory', history);
}
function openUrl(u) {
  if (u === GOOGLE) return navigate({ kind: 'home' });
  const s = u.match(/^http:\/\/www\.google\.com\/m\/search\?q=(.*)$/);
  if (s) return navigate({ kind: 'search', q: decodeURIComponent(s[1]) });
  navigate({ kind: 'page', url: viaArchive(u) });
}
function goTyped(value) {
  let v = value.trim(); if (!v) { editing = null; return; }
  if (/^[a-z]+:\/\//i.test(v)) return openUrl(v);
  if (/\s/.test(v) || !v.includes('.')) return navigate({ kind: 'search', q: v });
  openUrl('https://' + v);
}
async function runSearch(q) {
  const s = searches[q] = { results: [], loading: true, error: false };
  try {
    const res = await fetch('/api/search?q=' + encodeURIComponent(q), { signal: AbortSignal.timeout?.(15000) });
    s.results = (await res.json()).results || [];
  } catch { s.error = true; }
  s.loading = false;
}

// ---------- artwork helpers ----------
const tinted = {};
function icon(name, x, y, color) {
  const im = recoveredImage(ART + name + '.png'); if (!im) return;
  if (!color) { ui.ctx.drawImage(im, x, y); return; }
  const key = name + color;
  let cv = tinted[key];
  if (!cv) {
    cv = tinted[key] = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d'); c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, im.width, im.height);
  }
  ui.ctx.drawImage(cv, x, y);
}
// The address field artwork is a stretchable 17x31 capsule: 8px caps, 1px middle.
function capsule(name, x, y, w, h = FIELD_H) {
  const im = recoveredImage(ART + name + '.png'), c = ui.ctx;
  if (!im) { rr(x, y, w, h, 6, '#fff', '#5a6f8c'); return; }
  c.drawImage(im, 0, 0, 8, 31, x, y, 8, h);
  c.drawImage(im, 8, 0, 1, 31, x + 8, y, w - 16, h);
  c.drawImage(im, 9, 0, 8, 31, x + w - 8, y, 8, h);
}
function clipText(str, x, y, w, size, color, weight = '400') {
  const c = ui.ctx; c.save(); c.beginPath(); c.rect(x, y - 12, w, 24); c.clip();
  c.font = font(size, weight); const tw = c.measureText(str).width;
  text(str, x - Math.max(0, tw - w), y, size, color, 'left', weight);
  c.restore(); return Math.min(tw, w);
}
function magnifier(x, y, color) {
  const c = ui.ctx; c.save(); c.strokeStyle = color; c.lineWidth = 1.8;
  c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.moveTo(x + 3.3, y + 3.3); c.lineTo(x + 7, y + 7); c.stroke(); c.restore();
}

// ---------- chrome ----------
function addressBar() {
  fill(gradient(20, CONTENT_Y, [[0, '#b5c2d3'], [.03, '#9aabc2'], [1, '#6b84a5']]), 0, 20, W, BAR_H);
  line(0, CONTENT_Y - .5, W, CONTENT_Y - .5, '#2d3642');
  if (editing) { editBar(); return; }
  const c = ui.ctx; c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowOffsetY = -1;
  text(pageTitle(cur), 160, 30, 13, '#fff', 'center', '700', 290); c.restore();
  icon('AddressViewAddBookmark', 9, FIELD_Y + 5);
  const loading = cur.kind === 'page' && !webLoaded(cur.url) && performance.now() - loadStart < 45000 || cur.kind === 'search' && searches[cur.q]?.loading;
  capsule('URL', URL_X, FIELD_Y, URL_W);
  if (loading) {   // blue progress fill, like the original
    const p = cur.kind === 'search' ? .6 : .1 + .85 * (1 - Math.exp(-(performance.now() - loadStart) / 8000));   // creeps toward the end until the page arrives
    const im = recoveredImage(ART + 'URLProgress.png');
    if (im) { c.save(); c.beginPath(); c.rect(URL_X, FIELD_Y, URL_W * p, FIELD_H); c.clip(); c.drawImage(im, 0, 0, 8, 31, URL_X, FIELD_Y, 8, 31); c.drawImage(im, 8, 0, 1, 31, URL_X + 8, FIELD_Y, URL_W - 16, 31); c.drawImage(im, 9, 0, 8, 31, URL_X + URL_W - 8, FIELD_Y, 8, 31); c.restore(); }
  }
  text(decodeURIComponent(label(entryUrl(cur))), URL_X + 8, FIELD_Y + 16, 13, '#000', 'left', '400', URL_W - 34);
  icon(loading ? 'AddressViewStop' : 'AddressViewReload', URL_X + URL_W - 23, FIELD_Y + 4, '#6d7480');
  capsule('URL', SEARCH_X, FIELD_Y, SEARCH_W);
  magnifier(SEARCH_X + 14, FIELD_Y + 15, '#888');
  text('Google', SEARCH_X + 25, FIELD_Y + 16, 13, '#a0a0a0');
}
// Typing an address or a search: Share and Cancel on top, then the address field and the Google field.
const EDIT_URL_Y = 62, EDIT_SEARCH_Y = 99, EDIT_BOTTOM = 138;
function barBtn(label, x, w) {
  rr(x, 26, w, 30, 5, gradient(26, 56, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
  text(label, x + w / 2, 41, 12, '#fff', 'center', '700');
}
function editBar() {
  fill(gradient(20, EDIT_BOTTOM, [[0, '#b5c2d3'], [.02, '#9aabc2'], [1, '#6b84a5']]), 0, 20, W, EDIT_BOTTOM - 20);
  line(0, EDIT_BOTTOM - .5, W, EDIT_BOTTOM - .5, '#2d3642');
  barBtn('Share', 6, 54); barBtn('Cancel', W - 66, 60);
  for (const kind of ['url', 'search']) {
    const y = kind === 'url' ? EDIT_URL_Y : EDIT_SEARCH_Y, x = 8, w = W - 16, focused = editing === kind;
    capsule('URL', x, y, w);
    if (kind === 'search') magnifier(x + 15, y + 15, '#888');
    const tx = kind === 'search' ? x + 26 : x + 9;
    if (focused) {
      const tw = clipText(draft, tx, y + 16, w - (tx - x) - 10, 15, '#000');
      if (!draft && kind === 'search') text('Google', tx, y + 16, 15, '#a0a0a0');
      if (caretOn()) fill('#3a78e0', tx + (draft ? tw : 0) + 1, y + 7, 2, FIELD_H - 14);
    } else if (kind === 'search') text(cur.kind === 'search' ? cur.q : 'Google', tx, y + 16, 15, cur.kind === 'search' ? '#000' : '#a0a0a0', 'left', '400', w - 40);
  }
}
function share() {
  const u = entryUrl(cur), link = u === GOOGLE ? 'http://www.google.com/' : u.startsWith('http://www.google.com/') ? u : 'http://' + label(u);
  editing = null;
  ui.launch('Mail', { compose: { subject: pageTitle(cur), body: link } });
}
function toolbar() {
  fill(gradient(TOOL_Y, H, [[0, '#b5c2d3'], [.03, '#9aabc2'], [1, '#6b84a5']]), 0, TOOL_Y, W, 44);
  line(0, TOOL_Y + .5, W, TOOL_Y + .5, '#2d3642');
  const off = 'rgba(255,255,255,.35)';
  icon('NavBack', 32, TOOL_Y + 12, back.length ? null : off);
  icon('NavForward', 112, TOOL_Y + 12, fwd.length ? null : off);
  icon('NavBookmarks', 188, TOOL_Y + 14);
  icon('NavTab', 270, TOOL_Y + 13);
}

// ---------- Google pages (2007 mobile style) ----------
// The 1999–2010 Google logo (with its shadow), drawn w pixels wide with its top-left at x, y.
const logo = new Image(); logo.src = base + 'ui/google-logo.png';
function googleLogo(x, y, w) {
  if (logo.complete && logo.naturalWidth) ui.ctx.drawImage(logo, x, y, w, w * logo.naturalHeight / logo.naturalWidth);
}
// 2007 Google mobile search row: inset rounded field and a capsule "Search" button.
function searchBox(y) {
  const c = ui.ctx;
  rr(8, y, 226, 30, 7, '#fff', '#8d8d8d');
  c.save(); c.beginPath(); c.roundRect(8, y, 226, 30, 7); c.clip();
  fill(gradient(y, y + 6, [[0, 'rgba(0,0,0,.16)'], [1, 'rgba(0,0,0,0)']]), 8, y, 226, 6); c.restore();
  text(cur.kind === 'search' ? cur.q : '', 15, y + 15, 15, '#000', 'left', '400', 212);
  rr(240, y + 1, 74, 28, 14, gradient(y, y + 29, [[0, '#fdfdfd'], [.5, '#ececec'], [.51, '#dedede'], [1, '#e9e9e9']]), '#8d8d8d');
  text('Search', 277, y + 15, 15, '#000', 'center');
}
function link(str, x, y, size, align = 'center') {
  text(str, x, y, size, '#2a2ad0', align);
  const c = ui.ctx; c.font = font(size); const w = c.measureText(str).width, x0 = align === 'center' ? x - w / 2 : x;
  fill('#2a2ad0', x0, y + size / 2 - .5, w, 1);
}
let resLayout = [];
function drawHome() {
  fill('#f8f8f8', 0, CONTENT_Y, W, TOOL_Y - CONTENT_Y);
  const c = ui.ctx;
  googleLogo(160 - 63, CONTENT_Y + 1, 126);
  searchBox(CONTENT_Y + HOME_SEARCH_Y);
  [['Web', 48], ['Images', 116], ['Local', 191], ['News', 255]].forEach(([t, x]) => text(t, x, CONTENT_Y + 101, 15, t === 'News' ? '#000' : '#4646d8', 'center', '700'));
  link('Help & Terms', 160, CONTENT_Y + 142, 12);
  c.save(); c.font = font(12); const a = 'View Google in: ', m = 'Mobile', sep = ' | ', cl = 'Classic';
  const wa = c.measureText(a).width, wsep = c.measureText(sep).width, wc = c.measureText(cl).width; c.font = font(12, '700'); const wm = c.measureText(m).width; c.restore();
  let x = 160 - (wa + wm + wsep + wc) / 2;
  text(a, x, CONTENT_Y + 171, 12, '#000'); x += wa;
  text(m, x, CONTENT_Y + 171, 12, '#000', 'left', '700'); x += wm;
  text(sep, x, CONTENT_Y + 171, 12, '#000'); x += wsep;
  link(cl, x, CONTENT_Y + 171, 12, 'left');
  text('©2007 Google', 160, CONTENT_Y + 199, 12, '#000', 'center');
}
function drawResults() {
  const c = ui.ctx, s = searches[cur.q] || { results: [], loading: true };
  fill('#fff', 0, CONTENT_Y, W, TOOL_Y - CONTENT_Y);
  c.save(); c.beginPath(); c.rect(0, CONTENT_Y, W, TOOL_Y - CONTENT_Y); c.clip();
  let y = CONTENT_Y + 6 - scroll;
  googleLogo(8, y + 1, 92);
  searchBox(y + 40); y += 78;
  fill('#e5ecf9', 0, y, W, 22); line(0, y + .5, W, y + .5, '#3366cc');
  text('Web', 10, y + 11, 13, '#000', 'left', '700');
  if (s.results.length) text('Results 1 - ' + s.results.length, W - 10, y + 11, 12, '#000', 'right');
  y += 30;
  resLayout = [];
  if (s.loading) text('Searching…', 160, y + 30, 14, '#777', 'center');
  else if (s.error) text('Google could not be reached. Try again.', 160, y + 30, 14, '#777', 'center');
  else if (!s.results.length) text('Your search - ' + cur.q + ' - did not match any documents.', 160, y + 30, 13, '#000', 'center', '400', 300);
  for (const r of s.results) {
    const tl = wrapLines(r.title, W - 20, font(15)).slice(0, 2);
    const sl = r.snippet ? wrapLines(r.snippet, W - 20, font(13)).slice(0, 3) : [];
    const h = tl.length * 18 + sl.length * 16 + 24;
    if (y + h > CONTENT_Y && y < TOOL_Y) {
      tl.forEach((l, i) => {
        text(l, 10, y + 8 + i * 18, 15, '#0000cc');
        c.font = font(15); fill('#0000cc', 10, y + 16 + i * 18, c.measureText(l).width, 1);
      });
      sl.forEach((l, i) => text(l, 10, y + tl.length * 18 + 9 + i * 16, 13, '#000'));
      text(r.url.replace(/^https?:\/\//, ''), 10, y + tl.length * 18 + sl.length * 16 + 10, 12, '#008000', 'left', '400', W - 20);
    }
    resLayout.push({ y: y + scroll, h, url: r.url });
    y += h + 8;
  }
  c.restore();
  scroll = Math.max(0, Math.min(scroll, y + scroll - TOOL_Y + 10));
}

// ---------- bookmarks sheet ----------
function sheetRows() {
  if (sheet === 'history') return history.map(h => ({ title: h.title, url: h.url }));
  return [{ title: 'History', folder: true }, ...STATIC.map(([t, u]) => ({ title: t, url: u })), ...userBookmarks.map(([t, u]) => ({ title: t, url: u, mine: true }))];
}
function navBar(title, left, right) {
  fill(gradient(20, 64, [[0, '#b0bccd'], [.04, '#8a9fb9'], [.5, '#6d84a2'], [.51, '#617a9a'], [1, '#56708f']]), 0, 20, W, 44);
  line(0, 63.5, W, 63.5, '#2d3642');
  const c = ui.ctx; c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowOffsetY = -1; text(title, 160, 42, 19, '#fff', 'center', '700', 170); c.restore();
  for (const [lbl, side, blue] of [[left, 'left'], [right, 'right', true]]) {
    if (!lbl) continue;
    c.save(); c.font = font(12, '700'); const w = c.measureText(lbl).width + 20; c.restore();
    const x = side === 'left' ? 6 : W - 6 - w;
    rr(x, 27, w, 30, 5, blue ? gradient(27, 57, [[0, '#6f9cf3'], [.5, '#3874e4'], [1, '#2a62d6']]) : gradient(27, 57, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
    text(lbl, x + w / 2, 42, 12, '#fff', 'center', '700');
  }
}
function drawSheet() {
  fill('#fff');
  navBar(sheet === 'history' ? 'History' : 'Bookmarks', sheet === 'history' ? 'Bookmarks' : null, 'Done');
  const rows = sheetRows();
  if (sheet === 'history' && !rows.length) text('No History', 160, 200, 17, '#999', 'center', '700');
  rows.slice(0, 9).forEach((r, i) => {
    const y = 64 + i * 46;
    icon(r.folder ? 'HistoryFolder' : 'Bookmark', r.folder ? 8 : 8, y + (r.folder ? 7 : 15));
    text(r.title, 50, y + 23, 17, '#000', 'left', '700', 240);
    if (r.folder) text('›', W - 16, y + 23, 22, '#999', 'center');
    line(0, y + 45.5, W, y + 45.5, '#d9d9d9');
  });
}

// ---------- app ----------
function draw() {
  if (sheet) { drawSheet(); return; }
  addressBar();
  if (editing) { fill('#1c1f24', 0, EDIT_BOTTOM, W, KB_Y - EDIT_BOTTOM); drawKeyboard(); return; }
  if (cur.kind === 'home') drawHome();
  else if (cur.kind === 'search') drawResults();
  else {
    fill('#fff', 0, CONTENT_Y, W, TOOL_Y - CONTENT_Y);
    if (performance.now() - loadStart < 45000) {
      text('Loading ' + label(cur.url).split('/')[0] + '…', 160, 210, 15, '#999', 'center', '700', 290);
      text('Pages come from the Internet Archive and', 160, 236, 12, '#aaa', 'center');
      text('can take up to 30 seconds.', 160, 252, 12, '#aaa', 'center');
    } else {
      text('Safari can’t open the page.', 160, 210, 16, '#555', 'center', '700');
      text('The Internet Archive didn’t answer, or has', 160, 236, 12, '#888', 'center');
      text('no saved copy of this page. Tap reload to try again.', 160, 252, 12, '#888', 'center', '400', 300);
    }
    showWeb(cur.url, 0, CONTENT_Y, W, TOOL_Y - CONTENT_Y);
  }
  toolbar();
}
function startEdit(kind) {
  editing = kind; draft = kind === 'search' ? (cur.kind === 'search' ? cur.q : '') : ''; resetKeyboard(false, kind === 'url' ? 'url' : 'text');
}
function tap(x, y) {
  if (sheet) {
    if (y < 64 && y > 20) {
      if (x > W - 80) sheet = null;
      else if (x < 100 && sheet === 'history') sheet = 'bookmarks';
      return;
    }
    const r = sheetRows()[Math.floor((y - 64) / 46)];
    if (y >= 64 && r) { if (r.folder) sheet = 'history'; else { sheet = null; openUrl(r.url); } }
    return;
  }
  if (editing) {
    if (y >= KB_Y) {
      const a = keyboardTap(x, y);
      if (a === 'return') { if (editing === 'search') { const q = draft.trim(); if (q) navigate({ kind: 'search', q }); else editing = null; } else goTyped(draft); }
      else if (a && a !== true) draft = applyAction(draft, a, { multiline: false });
    } else if (y >= 20 && y < EDIT_URL_Y - 2) { if (x < 70) share(); else if (x > W - 72) editing = null; }
    else if (y < EDIT_SEARCH_Y - 3) { if (editing !== 'url') startEdit('url'); }
    else if (y < EDIT_BOTTOM) { if (editing !== 'search') startEdit('search'); }
    return;
  }
  if (y >= 20 && y < CONTENT_Y) {
    if (x < URL_X) addBookmark();
    else if (x < URL_X + URL_W - 28) startEdit('url');
    else if (x < URL_X + URL_W) reload();
    else startEdit('search');
    return;
  }
  if (y >= TOOL_Y) {
    if (x < 80) { if (back.length) { fwd.push(cur); show(back.pop()); } }
    else if (x < 160) { if (fwd.length) { back.push(cur); show(fwd.pop()); } }
    else if (x < 240) sheet = 'bookmarks';
    else showAlert('Pages', 'Only one page is open.');
    return;
  }
  if (cur.kind === 'home') {
    if (y >= CONTENT_Y + HOME_SEARCH_Y && y < CONTENT_Y + HOME_SEARCH_Y + 30) startEdit('search');
    return;
  }
  if (cur.kind === 'search') {
    const top = CONTENT_Y + 6 - scroll + 40;
    if (y >= top && y < top + 30) { startEdit('search'); return; }
    const r = resLayout.find(r => y + scroll >= r.y && y + scroll < r.y + r.h);
    if (r) openUrl(r.url);
  }
}
function reload() {
  if (cur.kind === 'search') runSearch(cur.q);
  loadStart = performance.now();
  if (cur.kind === 'page') { const u = cur.url; cur = { kind: 'home' }; requestAnimationFrame(() => requestAnimationFrame(() => { cur = { kind: 'page', url: u }; })); }
}
function addBookmark() {
  const u = entryUrl(cur);
  if (STATIC.some(b => b[1] === u) || userBookmarks.some(b => b[1] === u)) { showAlert('Add Bookmark', 'This page is already in your bookmarks.'); return; }
  userBookmarks.push([pageTitle(cur), u]); save('safariBookmarks', userBookmarks);
  showAlert('Bookmark Added', '“' + pageTitle(cur) + '” was added to your bookmarks.');
}
function key(e) {
  if (sheet) return false;
  const a = keyAction(e); if (!a) return false;
  if (!editing) startEdit('url');
  if (a === 'return') { if (editing === 'search') { const q = draft.trim(); if (q) navigate({ kind: 'search', q }); } else goTyped(draft); }
  else draft = applyAction(draft, a, { multiline: false });
  return true;
}

export default {
  open() { editing = null; sheet = null; },
  close() { editing = null; resetKeyboard(false); },   // other apps get the normal keyboard back
  draw, tap, key,
  drag(dy) { if (!sheet && !editing && cur.kind === 'search') scroll -= dy; },
};
