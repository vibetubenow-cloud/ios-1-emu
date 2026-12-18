// App Store (iPhone OS 2.0 style). The catalogue lists apps that are not built into the system; an app's Info page installs it.
import { ui, art, W, H, fill, text, rr, line, gradient, topBar, barHit, textField, recoveredImage, wrapLines, font } from '../ui.js';
import { isInstalled, install } from './installed.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

const TABS = ['Featured', 'Categories', 'Top 25', 'Search', 'Updates'];
const SEGMENTS = { Featured: ['New', "What's Hot"], 'Top 25': ['Top Paid', 'Top Free'] };
const TAB_Y = 431;
let tab = 0;
const seg = { Featured: 0, 'Top 25': 0 };

function segmented(labels, active) {
  const w = 200, h = 30, x = (W - w) / 2, y = 27, c = ui.ctx;
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 6); c.clip();
  labels.forEach((l, i) => {
    const sx = x + i * w / 2;
    fill(i === active ? gradient(y, y + h, [[0, '#5d7fb4'], [.5, '#3d62a0'], [.51, '#2f5594'], [1, '#2c5190']])
      : gradient(y, y + h, [[0, '#a5b5cb'], [.5, '#8299b8'], [.51, '#7189ab'], [1, '#6a83a6']]), sx, y, w / 2, h);
    text(l, sx + w / 4, y + h / 2, 13, '#fff', 'center', '700');
  });
  c.restore();
  line(x + w / 2, y, x + w / 2, y + h, '#3c4f6b');
  rr(x + .5, y + .5, w - 1, h - 1, 6, null, '#3c4f6b');
}

// Firmware tab artwork from YouTube (Featured, Top Rated star, Search); Categories and Updates have none, so they are drawn.
const YT = 'Applications/YouTube.app/';
const TAB_ART = { 0: 'Featured', 2: 'TopRated', 3: 'Search' };

function tabIcon(i, x, y, on) {
  const c = ui.ctx;
  if (TAB_ART[i]) {
    const im = recoveredImage(YT + TAB_ART[i] + (on ? 'Selected' : '') + '.png');
    if (im) c.drawImage(im, Math.round(x - im.width / 2), y - 16);   // native size; the art fills the top of the image
    return;
  }
  c.save();
  const col = on ? gradient(y - 12, y + 12, [[0, '#b9dcff'], [1, '#2a86f2']]) : gradient(y - 12, y + 12, [[0, '#bdbdbd'], [1, '#6e6e6e']]);
  c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  if (i === 1) {          // Categories: an inbox tray
    c.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) { c.moveTo(x - 9 + k, y - 10 + k * 3); c.lineTo(x + 9 - k, y - 10 + k * 3); }
    c.stroke(); c.beginPath(); c.roundRect(x - 12, y - 2, 24, 13, 2); c.fill();
  } else {                // Updates: circled down arrow
    c.lineWidth = 2.4; c.arc(x, y, 11.5, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(x - 2.5, y - 7); c.lineTo(x + 2.5, y - 7); c.lineTo(x + 2.5, y); c.lineTo(x + 6.5, y);
    c.lineTo(x, y + 7.5); c.lineTo(x - 6.5, y); c.lineTo(x - 2.5, y); c.closePath(); c.fill();
  }
  c.restore();
}

function drawTabs() {
  fill(gradient(TAB_Y, H, [[0, '#3a3a3a'], [.48, '#1d1d1d'], [.5, '#0b0b0b'], [1, '#000']]), 0, TAB_Y, W, H - TAB_Y);
  const w = W / TABS.length;
  TABS.forEach((l, i) => {
    if (i === tab) rr(i * w + 3, TAB_Y + 3, w - 6, H - TAB_Y - 6, 4, 'rgba(255,255,255,.16)');
    tabIcon(i, i * w + w / 2, TAB_Y + 18, i === tab);
    text(l, i * w + w / 2, TAB_Y + 40, 9, i === tab ? '#fff' : '#999', 'center', '700');
  });
}

// The store's catalogue: apps that are not built into the system.
const CATALOG = [{
  name: 'Cydia', by: 'Jay Freeman (saurik)', category: 'Utilities', stars: 4, reviews: 512,
  about: 'Cydia is a package manager for your iPhone. Browse sections, check what has changed and manage the packages you install.',
}, {
  name: 'The', by: 'The', category: 'Entertainment', stars: 5, reviews: 1,
  about: 'The.',
}, {
  name: 'Cookie Clicker', by: 'Orteil', category: 'Games', stars: 5, reviews: 2048,
  about: 'Bake cookies. Click the big cookie to make more.',
}, {
  name: 'Talking Tom Cat', by: 'Outfit7', category: 'Entertainment', stars: 5, reviews: 1024,
  about: 'Talking Tom Cat.',
}, {
  name: 'Hatsune Miku', by: 'Hatsune Miku', category: 'Entertainment', stars: 5, reviews: 39,
  about: 'A picture of Hatsune Miku.',
}, {
  name: 'Bart Simpson', by: 'Bart Simpson', category: 'Entertainment', stars: 5, reviews: 42,
  about: 'A picture of Bart Simpson.',
}, {
  name: "Baldi's Basics", by: 'Basically Games', category: 'Games', stars: 5, reviews: 123,
  about: "Baldi's Basics.",
}, {
  name: 'Stickman', by: 'Stickman', category: 'Entertainment', stars: 5, reviews: 314,
  about: 'Press Start and a stickman moves onto your screen. He stays even after you close the app: he walks, jumps, climbs, reaches for things, hides inside apps and throws them around.',
}, {
  name: 'Roblox', by: 'Roblox Corporation', category: 'Games', stars: 5, reviews: 256,
  about: 'Explore a classic 2014-inspired Roblox place in a browser-built 3D scene.',
}];
const ROW_Y = 64, ROW_H = 71, CAT_H = 44, INSTALL_MS = 1800;
const state = {};   // name -> 'confirm' | 'installing'
// Pushed screens on the current tab: [{ category }] and/or [{ app }]; the last one is shown.
let stack = [];
let scroll = 0;   // how far the current list is dragged up (px)
const top = () => stack[stack.length - 1];
const categories = () => [...new Set(CATALOG.map(a => a.category))].sort();
// Which apps a list screen shows. Top 25 only has free apps, so Top Paid stays empty.
// Search: matches names, developers, categories and descriptions as you type.
let query = '', typing = false;
const SEARCH_Y = 108;
function searchResults() {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return CATALOG.filter(a => [a.name, a.by, a.category, a.about].some(f => f.toLowerCase().includes(q)));
}
// How far a list can scroll: until its last row sits just above the tab bar.
function maxScroll(name, view) {
  const rowsH = !view && name === 'Categories' ? categories().length * CAT_H : appsFor(name, view).length * ROW_H;
  return Math.max(0, listY(name, view) + rowsH - TAB_Y);
}
const listY = (name, view) => !view && name === 'Search' ? SEARCH_Y : ROW_Y;
function appsFor(name, view) {
  if (!view && name === 'Search') return searchResults();
  if (view?.category) return CATALOG.filter(a => a.category === view.category);
  if (name === 'Featured' || (name === 'Top 25' && seg['Top 25'] === 1)) return CATALOG;
  return [];
}

function buttonState(app) {
  if (isInstalled(app.name)) return 'INSTALLED';
  const st = state[app.name];
  if (st === 'installing') return 'INSTALLING';
  return st === 'confirm' ? 'INSTALL' : 'FREE';
}

// Firmware rating stars (YouTube's).
function stars(n, x, y) {
  for (let i = 0; i < 5; i++) {
    const im = recoveredImage('Applications/YouTube.app/' + (i < n ? 'RatingStar' : 'RatingNoStar') + '.png');
    if (im) ui.ctx.drawImage(im, x + i * 13, y - 6);
  }
}
function chevron(x, y) {
  const c = ui.ctx; c.save(); c.strokeStyle = '#3c3c3c'; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 3, y - 5); c.lineTo(x + 2, y); c.lineTo(x - 3, y + 5); c.stroke(); c.restore();
}
// Alternating grey list rows, as in the 2.0 store.
function rowBg(y, h, i) {
  fill(gradient(y, y + h, i % 2 ? [[0, '#b3b3b3'], [1, '#a5a5a5']] : [[0, '#c6c6c6'], [1, '#b7b7b7']]), 0, y, W, h);
  line(0, y + .5, W, y + .5, 'rgba(255,255,255,.35)'); line(0, y + h - .5, W, y + h - .5, '#8a8a8a');
}

function drawRow(app, y, i, rank) {
  rowBg(y, ROW_H, i);
  if (art[app.name]) ui.ctx.drawImage(art[app.name], 10, y + 7, 57, 57);
  text(app.by, 78, y + 15, 12, '#3a3a3a', 'left', '400', 170);
  text((rank ? rank + '. ' : '') + app.name, 78, y + 34, 16, '#000', 'left', '700', 170);
  stars(app.stars, 78, y + 52);
  text(app.reviews + ' reviews', 145, y + 52, 11, '#3a3a3a');
  text(isInstalled(app.name) ? 'INSTALLED' : 'FREE', W - 22, y + ROW_H / 2, 12, '#333', 'right', '700');
  chevron(W - 12, y + ROW_H / 2);
}
function drawCategories() {
  categories().forEach((cat, i) => {
    const y = ROW_Y + i * CAT_H;
    rowBg(y, CAT_H, i);
    text(cat, 12, y + CAT_H / 2, 17, '#000', 'left', '700');
    const c = ui.ctx; c.save(); c.font = font(17, '700'); const w = c.measureText(cat).width; c.restore();
    text('(' + CATALOG.filter(a => a.category === cat).length + ')', 12 + w + 6, y + CAT_H / 2, 16, '#777');
    chevron(W - 14, y + CAT_H / 2);
  });
}

// Info page: header with the price button (FREE -> INSTALL -> INSTALLING -> INSTALLED), then the description.
const BTN_W = { FREE: 50, INSTALL: 66, INSTALLING: 84, INSTALLED: 78 };
const btnRect = label => ({ x: W - 10 - BTN_W[label], y: ROW_Y + 44, w: BTN_W[label], h: 24 });
function backLabel() { const prev = stack[stack.length - 2]; return '‹ ' + (prev?.category || TABS[tab]); }
function drawInfo(app) {
  topBar('Info', { left: backLabel() });
  fill(gradient(ROW_Y, TAB_Y, [[0, '#bdbdbd'], [1, '#a9a9a9']]), 0, ROW_Y, W, TAB_Y - ROW_Y);
  if (art[app.name]) ui.ctx.drawImage(art[app.name], 10, ROW_Y + 8, 57, 57);
  text(app.name, 78, ROW_Y + 20, 19, '#000', 'left', '700', 230);
  text(app.by, 78, ROW_Y + 39, 12, '#333', 'left', '400', 140);
  stars(app.stars, 78, ROW_Y + 57);
  text(app.reviews + ' reviews', 145, ROW_Y + 57, 10, '#333');
  const label = buttonState(app), b = btnRect(label);
  const busy = label === 'INSTALLING' || label === 'INSTALLED';
  const g = label === 'INSTALL' ? [[0, '#7ad35b'], [.5, '#4cb32e'], [.51, '#3ea223'], [1, '#2f9119']]
    : busy ? [[0, '#d4d4d4'], [1, '#a9a9a9']] : [[0, '#6f8fc0'], [.5, '#4a6ea8'], [.51, '#3d629e'], [1, '#365a93']];
  rr(b.x, b.y, b.w, b.h, 4, gradient(b.y, b.y + b.h, g), busy ? '#8c8c8c' : 'rgba(30,45,65,.8)');
  text(label, b.x + b.w / 2, b.y + b.h / 2 + .5, 12, '#fff', 'center', '700');
  wrapLines(app.about, W - 22, font(13)).forEach((l, i) => text(l, 11, ROW_Y + 88 + i * 16, 13, '#111'));
}
function infoTap(app, x, y) {
  if (barHit(x, y) === 'left') { stack.pop(); if (state[app.name] === 'confirm') delete state[app.name]; return; }
  const label = buttonState(app), b = btnRect(label);
  const onBtn = x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 8 && y <= b.y + b.h + 8;
  if (label === 'FREE' && onBtn) state[app.name] = 'confirm';
  else if (label === 'INSTALL' && onBtn) {
    state[app.name] = 'installing';
    setTimeout(() => { install(app.name); delete state[app.name]; }, INSTALL_MS);
  }
  else if (label === 'INSTALL') delete state[app.name];   // tapping elsewhere cancels, like the real store
}

export default {
  open() { tab = 0; stack = []; typing = false; scroll = 0; },
  draw() {
    fill('#a7a7a7');
    const name = TABS[tab], view = top();
    if (view?.app) drawInfo(view.app);
    else {
      if (view?.category) topBar(view.category, { left: '‹ ' + name });
      else topBar(SEGMENTS[name] ? '' : name);
      if (!view && SEGMENTS[name]) segmented(SEGMENTS[name], seg[name]);
      if (!view && name === 'Search') {
        fill(gradient(64, 108, [[0, '#b8c1cc'], [1, '#8d99a8']]), 0, 64, W, 44);
        textField(8, 72, typing ? 240 : W - 16, 28, query, 'Search', typing, { round: true });
        if (typing) { rr(254, 72, 60, 28, 5, gradient(72, 100, [[0, '#8ea0b8'], [1, '#4b6283']]), 'rgba(30,45,65,.85)'); text('Cancel', 284, 86, 12, '#fff', 'center', '700'); }
        else if (query.trim() && !searchResults().length) text('No Results Found', W / 2, SEARCH_Y + 40, 16, '#444', 'center', '700');
      }
      // The list scrolls between its header and the tab bar.
      const y0 = listY(name, view), c = ui.ctx;
      scroll = Math.max(0, Math.min(scroll, maxScroll(name, view)));
      c.save(); c.beginPath(); c.rect(0, y0, W, TAB_Y - y0); c.clip(); c.translate(0, -scroll);
      if (!view && name === 'Categories') drawCategories();
      appsFor(name, view).forEach((app, i) => drawRow(app, y0 + i * ROW_H, i, name === 'Top 25' && !view ? i + 1 : 0));
      c.restore();
    }
    drawTabs();
    if (typing && TABS[tab] === 'Search' && !view) drawKeyboard();
  },
  tap(x, y) {
    if (typing && TABS[tab] === 'Search' && !top()) {
      if (y >= KB_Y) { const a = keyboardTap(x, y); if (a === 'return') typing = false; else if (a && a !== true) query = applyAction(query, a, { multiline: false }); }
      else if (y >= 64 && y < SEARCH_Y && x > 250) { typing = false; query = ''; }
      else if (y >= SEARCH_Y) { typing = false; const app = searchResults()[Math.floor((y + scroll - SEARCH_Y) / ROW_H)]; if (app) { stack.push({ app }); } }
      return;
    }
    if (y >= TAB_Y) { tab = Math.min(TABS.length - 1, Math.floor(x / (W / TABS.length))); stack = []; scroll = 0; return; }
    const name = TABS[tab], view = top();
    if (view?.app) { infoTap(view.app, x, y); return; }
    if (view?.category && barHit(x, y) === 'left') { stack.pop(); scroll = 0; return; }
    if (!view && SEGMENTS[name] && y >= 27 && y < 57 && x >= 60 && x < 260) { seg[name] = x < 160 ? 0 : 1; scroll = 0; }
    if (!view && name === 'Search' && y >= 64 && y < SEARCH_Y) { typing = true; resetKeyboard(false); return; }
    if (y < listY(name, view)) return;
    y += scroll;
    if (!view && name === 'Categories') {
      const cat = categories()[Math.floor((y - ROW_Y) / CAT_H)];
      if (cat) { stack.push({ category: cat }); scroll = 0; }
      return;
    }
    const app = appsFor(name, view)[Math.floor((y - listY(name, view)) / ROW_H)];
    if (app) stack.push({ app });
  },
  drag(dy) {
    if (top()?.app || typing) return;
    scroll -= dy;
  },
  key(e) {
    if (TABS[tab] !== 'Search' || top()) return false;
    const a = keyAction(e); if (!a) return false;
    typing = a !== 'return'; if (a !== 'return') query = applyAction(query, a, { multiline: false });
    return true;
  },
};
