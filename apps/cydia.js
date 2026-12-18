// Cydia (classic jailbreak package manager look). Empty for now: the Home welcome and tabs are there, no packages yet.
import { ui, art, W, H, fill, text, line, rr, gradient, topBar, barHit, textField, groupBg, showAlert, font, recoveredImage } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

const TABS = ['Cydia', 'Sections', 'Changes', 'Manage', 'Search'];
const TAB_Y = 431;
let tab = 0;
let query = '', typing = false;   // Search (there are no packages yet, so nothing ever matches)

// Firmware tab artwork (YouTube's Featured, History, Bookmarks and Search icons are the ones Cydia shows).
// Sections has no firmware counterpart, so it is drawn below.
const YT = 'Applications/YouTube.app/';
const TAB_ART = { 0: 'Featured', 2: 'History', 3: 'Bookmarks', 4: 'Search' };

function tabIcon(i, x, y, on) {
  const c = ui.ctx;
  if (TAB_ART[i]) {
    const im = recoveredImage(YT + TAB_ART[i] + (on ? 'Selected' : '') + '.png');
    if (im) c.drawImage(im, Math.round(x - im.width / 2), y - 16);   // native size; the art fills the top of the image
    return;
  }
  c.save();   // Sections: file tray
  const col = on ? gradient(y - 12, y + 12, [[0, '#b9dcff'], [1, '#2a86f2']]) : gradient(y - 12, y + 12, [[0, '#bdbdbd'], [1, '#6e6e6e']]);
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 1.6;
  c.beginPath();
  for (let k = 0; k < 3; k++) { c.moveTo(x - 9 + k, y - 10 + k * 3); c.lineTo(x + 9 - k, y - 10 + k * 3); }
  c.stroke(); c.beginPath(); c.roundRect(x - 12, y - 2, 24, 13, 2); c.fill();
  c.restore();
}

function drawTabs() {
  fill(gradient(TAB_Y, H, [[0, '#3a3a3a'], [.48, '#1d1d1d'], [.5, '#0b0b0b'], [1, '#000']]), 0, TAB_Y, W, H - TAB_Y);
  const w = W / TABS.length;
  TABS.forEach((l, i) => {
    if (i === tab) { ui.ctx.fillStyle = 'rgba(255,255,255,.16)'; ui.ctx.beginPath(); ui.ctx.roundRect(i * w + 3, TAB_Y + 3, w - 6, H - TAB_Y - 6, 4); ui.ctx.fill(); }
    tabIcon(i, i * w + w / 2, TAB_Y + 18, i === tab);
    text(l, i * w + w / 2, TAB_Y + 40, 9, i === tab ? '#fff' : '#999', 'center', '700');
  });
}

function drawWelcome() {
  const c = ui.ctx, x = 16, y = 80, s = 64;
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
  if (art.Cydia) c.drawImage(art.Cydia, x, y, s, s);
  c.restore();
  text('Welcome to Cydia™', 96, 100, 17, '#222');
  c.save(); c.font = font(15); const by = 'by '; const bw = c.measureText(by).width; c.restore();
  text(by, 96, 124, 15, '#222');
  text('Jay Freeman (saurik)', 96 + bw, 124, 15, '#4a6797');
}

export default {
  open() { tab = 0; typing = false; },
  draw() {
    groupBg();
    const name = TABS[tab];
    if (name === 'Cydia') {
      topBar('Home · Cydia', { left: 'About', right: 'Reload' });
      drawWelcome();
    } else {
      topBar(name);
      if (name === 'Search') {
        fill(gradient(64, 108, [[0, '#b8c1cc'], [1, '#8d99a8']]), 0, 64, W, 44);
        line(0, 107.5, W, 107.5, '#6f7a88');
        textField(8, 72, typing ? 240 : W - 16, 28, query, 'Package Names & Descriptions', typing, { round: true });
        if (typing) { rr(254, 72, 60, 28, 5, gradient(72, 100, [[0, '#8ea0b8'], [1, '#4b6283']]), 'rgba(30,45,65,.85)'); text('Cancel', 284, 86, 12, '#fff', 'center', '700'); }
        else if (query.trim()) text('No Matching Packages', W / 2, 150, 16, '#555', 'center', '700');
      }
    }
    drawTabs();
    if (typing && TABS[tab] === 'Search') drawKeyboard();
  },
  tap(x, y) {
    if (typing && TABS[tab] === 'Search') {
      if (y >= KB_Y) { const a = keyboardTap(x, y); if (a === 'return') typing = false; else if (a && a !== true) query = applyAction(query, a, { multiline: false }); }
      else if (y >= 64 && y < 108 && x > 250) { typing = false; query = ''; }
      else if (y >= 108) typing = false;
      return;
    }
    if (TABS[tab] === 'Search' && y >= 64 && y < 108) { typing = true; resetKeyboard(false); return; }
    if (y >= TAB_Y) { tab = Math.min(TABS.length - 1, Math.floor(x / (W / TABS.length))); return; }
    if (TABS[tab] === 'Cydia' && barHit(x, y) === 'left') showAlert('About Cydia', 'Cydia by Jay Freeman (saurik). No packages yet.', ['OK']);
  },
  key(e) {
    if (TABS[tab] !== 'Search') return false;
    const a = keyAction(e); if (!a) return false;
    typing = a !== 'return'; if (a !== 'return') query = applyAction(query, a, { multiline: false });
    return true;
  },
};
