// Action sheet (UIAlertSheet): a dark panel slides up from the bottom with a column of buttons
// and a Cancel button, as in Photos ("Use As Wallpaper", "Email Photo"…) and Settings › Reset.
import { ui, W, H, fill, text, rr, gradient, wrapLines, font } from './ui.js';

const BTN_H = 46, GAP = 8, SLIDE_MS = 240;
let closing = null;

// buttons: ['Label', …] or [{ label, destructive }]; onDone(label | null) — null for Cancel.
export function showSheet({ title = '', buttons = [], cancel = 'Cancel' }, onDone) {
  ui.sheet = { title, buttons: buttons.map(b => typeof b === 'string' ? { label: b } : b), cancel, onDone, at: performance.now(), rects: [] };
}

function layout(s) {
  const titles = s.title ? wrapLines(s.title, 270, font(14)) : [];
  const th = titles.length ? titles.length * 18 + 14 : 0;
  const h = 14 + th + s.buttons.length * (BTN_H + GAP) + 6 + BTN_H + 18;
  return { titles, th, h };
}

function button(x, y, w, label, kind) {
  const c = ui.ctx;
  const g = kind === 'cancel' ? gradient(y, y + BTN_H, [[0, '#6a6a6a'], [.5, '#3b3b3b'], [.51, '#262626'], [1, '#1c1c1c']])
    : kind === 'destructive' ? gradient(y, y + BTN_H, [[0, '#f59a95'], [.5, '#e0463d'], [.51, '#cf2a20'], [1, '#c0281f']])
    : gradient(y, y + BTN_H, [[0, '#ffffff'], [.5, '#ececec'], [.51, '#dcdcdc'], [1, '#d2d2d2']]);
  rr(x, y, w, BTN_H, 8, g, 'rgba(0,0,0,.75)');
  c.save(); if (kind !== 'plain') { c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowOffsetY = -1; }
  text(label, x + w / 2, y + BTN_H / 2 + 1, 18, kind === 'plain' ? '#000' : '#fff', 'center', '700', w - 16);
  c.restore();
}

export function drawSheet() {
  const now = performance.now();
  if (closing && now - closing.at > SLIDE_MS) closing = null;
  const s = ui.sheet || closing?.s; if (!s) return;
  const { titles, th, h } = layout(s);
  const t = ui.sheet ? Math.min(1, (now - s.at) / SLIDE_MS) : 1 - (now - closing.at) / SLIDE_MS;
  const e = 1 - Math.pow(1 - t, 3);
  fill('rgba(0,0,0,' + (.4 * e) + ')');
  const y0 = H - h * e;
  fill(gradient(y0, y0 + h, [[0, 'rgba(70,74,82,.92)'], [.02, 'rgba(40,43,50,.92)'], [1, 'rgba(12,13,16,.95)']]), 0, y0, W, h);
  fill('rgba(255,255,255,.35)', 0, y0, W, 1);
  titles.forEach((l, i) => text(l, 160, y0 + 22 + i * 18, 14, '#fff', 'center'));
  let y = y0 + 14 + th;
  const rects = [];
  s.buttons.forEach(b => { button(20, y, W - 40, b.label, b.destructive ? 'destructive' : 'plain'); rects.push([y, b.label]); y += BTN_H + GAP; });
  y += 6;
  button(20, y, W - 40, s.cancel, 'cancel'); rects.push([y, null]);
  if (ui.sheet) s.rects = rects;
}

// Returns true while a sheet is up (it takes every tap).
export function sheetTap(x, y) {
  const s = ui.sheet; if (!s) return false;
  if (performance.now() - s.at < SLIDE_MS) return true;
  const hit = s.rects.find(([by]) => y >= by && y < by + BTN_H && x >= 20 && x <= W - 20);
  if (hit) { ui.sheet = null; closing = { s, at: performance.now() }; s.onDone?.(hit[1]); }
  return true;
}
