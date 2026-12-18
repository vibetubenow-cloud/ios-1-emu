// Maps (iPhone OS 1-2 look): the map is drawn on the screen from map tiles, with the firmware's
// pin, search bar with Bookmarks button, and the bottom bar (Directions, Map / Satellite / List, Traffic).
// Map tiles: OpenStreetMap; satellite: Esri World Imagery. Search: OpenStreetMap Nominatim.
import { ui, W, H, fill, text, line, rr, gradient, textField, topBar, barHit, showAlert, load, save, font } from '../ui.js';
import { packedImage } from '../packs.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

const MAP_Y = 64, BAR_Y = 436, TILE = 256;
const A = 'Applications/Maps.app/';
const img = {};
for (const n of ['Pin', 'Bookmarks', 'BookmarksPressed', 'Directions', 'Traffic', 'Search']) img[n] = packedImage(A + n + '.png');
const ready = im => im && im.complete && im.naturalWidth;

let center = { lat: 37.3230, lon: -122.0322 }, zoom = 14, mode = 0;   // 0 Map, 1 Satellite, 2 List
let query = '', typing = false, status = '', results = [], selected = null, dropAt = 0;
let recents = load('mapRecents', []), showRecents = false;
let pan = null, lastTap = 0;

// ---------- Web Mercator ----------
const worldSize = z => TILE * 2 ** z;
function project({ lat, lon }, z) {
  const s = Math.sin(lat * Math.PI / 180), n = worldSize(z);
  return { x: (lon + 180) / 360 * n, y: (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}
function unproject(x, y, z) {
  const n = worldSize(z), lon = x / n * 360 - 180;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  return { lat, lon };
}
const MID_Y = (MAP_Y + BAR_Y) / 2;
function toScreen(p) { const c = project(center, zoom), q = project(p, zoom); return { x: W / 2 + q.x - c.x, y: MID_Y + q.y - c.y }; }

// ---------- tiles ----------
const tiles = new Map();
function tile(z, x, y) {
  const key = mode + '/' + z + '/' + x + '/' + y;
  let im = tiles.get(key);
  if (!im) {
    im = new Image(); im.referrerPolicy = 'strict-origin-when-cross-origin';
    im.src = mode === 1 ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x
      : 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
    tiles.set(key, im);
    if (tiles.size > 400) tiles.delete(tiles.keys().next().value);
  }
  return im.complete && im.naturalWidth ? im : null;
}
function drawTiles() {
  const c = ui.ctx, cp = project(center, zoom), n = 2 ** zoom;
  const left = cp.x - W / 2, top = cp.y - (MID_Y - MAP_Y);
  fill(mode === 1 ? '#1d2a1f' : '#ede8dc', 0, MAP_Y, W, BAR_Y - MAP_Y);
  // Loading squares, like the original's grey grid.
  c.save(); c.beginPath(); c.rect(0, MAP_Y, W, BAR_Y - MAP_Y); c.clip();
  for (let ty = Math.floor(top / TILE); ty * TILE < top + BAR_Y - MAP_Y; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(left / TILE); tx * TILE < left + W; tx++) {
      const sx = Math.round(tx * TILE - left), sy = Math.round(MAP_Y + ty * TILE - top);
      const im = tile(zoom, ((tx % n) + n) % n, ty);
      if (im) c.drawImage(im, sx, sy, TILE, TILE);
      else { fill('#e4e2dc', sx, sy, TILE, TILE); c.strokeStyle = '#d2d0c9'; for (let g = 0; g < TILE; g += 16) { c.beginPath(); c.moveTo(sx + g + .5, sy); c.lineTo(sx + g + .5, sy + TILE); c.moveTo(sx, sy + g + .5); c.lineTo(sx + TILE, sy + g + .5); c.stroke(); } }
    }
  }
  c.restore();
}

// ---------- search ----------
function search(q = query) {
  q = q.trim(); typing = false; showRecents = false; if (!q) return;
  query = q; status = 'Searching…';
  recents = [q, ...recents.filter(r => r !== q)].slice(0, 12); save('mapRecents', recents);
  fetch('https://nominatim.openstreetmap.org/search?format=json&limit=8&q=' + encodeURIComponent(q))
    .then(r => r.json()).then(a => {
      results = a.map(r => { const parts = r.display_name.split(', '); return { name: parts.slice(0, 2).join(', '), full: r.display_name, lat: +r.lat, lon: +r.lon }; });
      if (!results.length) { status = 'No results found'; selected = null; return; }
      status = ''; focus(results[0]);
      if (results.length > 1) zoomToFit();
    })
    .catch(() => { status = 'Search unavailable'; });
}
function focus(r) { selected = r; center = { lat: r.lat, lon: r.lon }; if (results.length < 2) zoom = 15; dropAt = performance.now(); }
function zoomToFit() {
  for (zoom = 16; zoom > 3; zoom--) {
    const pts = results.map(r => project(r, zoom)), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    if (Math.max(...xs) - Math.min(...xs) < W - 60 && Math.max(...ys) - Math.min(...ys) < BAR_Y - MAP_Y - 120) break;
  }
  const pts = results.map(r => project(r, zoom));
  center = unproject((Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2, (Math.min(...pts.map(p => p.y)) + Math.max(...pts.map(p => p.y))) / 2, zoom);
}

// ---------- drawing ----------
function drawPin(r, now) {
  const p = toScreen(r), pin = img.Pin;
  const t = r === selected ? Math.min(1, (now - dropAt) / 350) : 1, drop = (1 - t * t) * 120;
  if (p.x < -40 || p.x > W + 40 || p.y < MAP_Y - 10 || p.y > BAR_Y + 40) return;
  if (ready(pin)) ui.ctx.drawImage(pin, Math.round(p.x - 7), Math.round(p.y - 36 - drop));
  else { const c = ui.ctx; c.beginPath(); c.arc(p.x, p.y - 30 - drop, 6, 0, 7); c.fillStyle = '#d0201a'; c.fill(); }
}
// Black glossy callout above the selected pin, with the blue detail arrow.
function drawCallout(r) {
  const c = ui.ctx, p = toScreen(r), name = r.name;
  c.save(); c.font = font(17, '700'); const tw = Math.min(200, c.measureText(name).width); c.restore();
  const w = tw + 58, h = 40, x = Math.max(6, Math.min(W - 6 - w, p.x - w / 2)), y = p.y - 36 - h - 10;
  if (y < MAP_Y) return;
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
  c.beginPath(); c.roundRect(x, y, w, h, 8);
  c.moveTo(p.x - 9, y + h - 1); c.lineTo(p.x, y + h + 10); c.lineTo(p.x + 9, y + h - 1);
  c.fillStyle = 'rgba(20,22,26,.86)'; c.fill(); c.restore();
  c.save(); c.beginPath(); c.roundRect(x + 1, y + 1, w - 2, h / 2 - 1, [7, 7, 0, 0]); c.fillStyle = 'rgba(255,255,255,.16)'; c.fill(); c.restore();
  rr(x + .5, y + .5, w - 1, h - 1, 8, null, 'rgba(255,255,255,.35)');
  text(name, x + 14, y + h / 2, 17, '#fff', 'left', '700', 200);
  const bx = x + w - 22, by = y + h / 2;
  c.save(); c.beginPath(); c.arc(bx, by, 11, 0, 7); c.fillStyle = gradient(by - 11, by + 11, [[0, '#6aa8ff'], [1, '#1e5fd6']]); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  c.beginPath(); c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round'; c.moveTo(bx - 2.5, by - 5); c.lineTo(bx + 2.5, by); c.lineTo(bx - 2.5, by + 5); c.stroke(); c.restore();
  r._callout = { x, y, w, h };
}
function drawSearchBar() {
  fill(gradient(20, 64, [[0, '#b0bccd'], [.04, '#8a9fb9'], [.5, '#6d84a2'], [.51, '#617a9a'], [1, '#56708f']]), 0, 20, W, 44);
  line(0, 63.5, W, 63.5, '#2d3642');
  const fw = typing ? 246 : 304;
  textField(8, 27, fw, 30, query, 'Search', typing, { radius: 15, size: 15, round: true });
  if (!typing) {
    const b = img.Bookmarks;
    if (ready(b)) ui.ctx.drawImage(b, 8 + fw - 42, 27);
  } else {
    rr(260, 28, 54, 28, 5, gradient(28, 56, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
    text('Cancel', 287, 42, 12, '#fff', 'center', '700');
  }
}
const SEG_X = 74, SEG_W = 172;
function drawBottomBar() {
  fill(gradient(BAR_Y, H, [[0, '#b0bccd'], [.04, '#8a9fb9'], [.5, '#6d84a2'], [.51, '#617a9a'], [1, '#56708f']]), 0, BAR_Y, W, H - BAR_Y);
  line(0, BAR_Y + .5, W, BAR_Y + .5, '#2d3642');
  const c = ui.ctx, by = BAR_Y + 7, bh = 30;
  // Directions (left) and Traffic (right) buttons
  for (const [x, name] of [[6, 'Directions'], [W - 50, 'Traffic']]) {
    rr(x, by, 44, bh, 5, gradient(by, by + bh, [[0, '#8ea0b8'], [.5, '#5e7593'], [1, '#4b6283']]), 'rgba(30,45,65,.85)');
    const im = img[name]; if (ready(im)) c.drawImage(im, Math.round(x + 22 - im.naturalWidth / 2), Math.round(by + bh / 2 - im.naturalHeight / 2));
  }
  // Map / Satellite / List
  c.save(); c.beginPath(); c.roundRect(SEG_X, by, SEG_W, bh, 5); c.clip();
  ['Map', 'Satellite', 'List'].forEach((l, i) => {
    const sx = SEG_X + i * SEG_W / 3, on = i === mode;
    fill(on ? gradient(by, by + bh, [[0, '#5d7fb4'], [.5, '#3d62a0'], [.51, '#2f5594'], [1, '#2c5190']])
      : gradient(by, by + bh, [[0, '#a5b5cb'], [.5, '#8299b8'], [.51, '#7189ab'], [1, '#6a83a6']]), sx, by, SEG_W / 3, bh);
    if (i) line(sx + .5, by, sx + .5, by + bh, '#3c4f6b');
    text(l, sx + SEG_W / 6, by + bh / 2, 12, '#fff', 'center', '700');
  });
  c.restore(); rr(SEG_X + .5, by + .5, SEG_W - 1, bh - 1, 5, null, '#3c4f6b');
}
function drawList() {
  fill('#fff', 0, MAP_Y, W, BAR_Y - MAP_Y);
  if (!results.length) { text('No Results', 160, 230, 17, '#999', 'center', '700'); return; }
  results.slice(0, 8).forEach((r, i) => {
    const y = MAP_Y + i * 46;
    text(r.name, 12, y + 16, 16, '#000', 'left', '700', 270);
    text(r.full.split(', ').slice(2, 5).join(', '), 12, y + 34, 12, '#777', 'left', '400', 270);
    text('›', W - 14, y + 23, 22, '#999', 'center', '400');
    line(0, y + 45.5, W, y + 45.5, '#d9d9d9');
  });
}
function drawRecents() {
  fill('#fff'); topBar('Recents', { right: 'Done', rightBlue: true });
  if (!recents.length) text('No Recent Searches', 160, 230, 17, '#999', 'center', '700');
  recents.forEach((q, i) => {
    const y = 64 + i * 44; if (y > H) return;
    const im = img.Search; if (ready(im)) ui.ctx.drawImage(im, 12, y + 13);
    text(q, 40, y + 22, 17, '#000', 'left', '700', 260);
    line(0, y + 43.5, W, y + 43.5, '#d9d9d9');
  });
}

// Pinch and wheel zoom, only while the map is on screen (draw() marks it).
let shownAt = 0, pinch = null;
const mapVisible = () => performance.now() - shownAt < 100 && mode !== 2 && !typing && !showRecents;
function zoomBy(d) { zoom = Math.max(2, Math.min(18, zoom + d)); }
addEventListener('wheel', e => {
  if (!mapVisible() || !e.target.closest?.('canvas')) return;
  e.preventDefault(); if (Math.abs(e.deltaY) > 4) zoomBy(e.deltaY < 0 ? 1 : -1);
}, { passive: false });
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
addEventListener('touchstart', e => { if (mapVisible() && e.touches.length === 2) { pinch = dist(e.touches); pan = null; } }, { passive: true });
addEventListener('touchmove', e => {
  if (!pinch || e.touches.length !== 2) return;
  const r = dist(e.touches) / pinch;
  if (r > 1.35) { zoomBy(1); pinch = dist(e.touches); } else if (r < .74) { zoomBy(-1); pinch = dist(e.touches); }
}, { passive: true });
addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });

export const maps = {
  open() { typing = false; showRecents = false; pan = null; },
  draw() {
    if (showRecents) { drawRecents(); return; }
    const now = performance.now(); shownAt = now;
    if (mode === 2) drawList();
    else {
      drawTiles();
      const c = ui.ctx; c.save(); c.beginPath(); c.rect(0, MAP_Y, W, BAR_Y - MAP_Y); c.clip();
      for (const r of results) if (r !== selected) drawPin(r, now);
      if (selected) { drawPin(selected, now); if (now - dropAt > 350) drawCallout(selected); }
      c.restore();
      text(mode === 1 ? '© Esri' : '© OpenStreetMap', 6, BAR_Y - 9, 10, mode === 1 ? '#fff' : '#555', 'left', '700');
    }
    if (status) { fill('rgba(244,244,244,.92)', 0, MAP_Y, W, 24); text(status, 160, MAP_Y + 12, 13, '#555', 'center', '700'); }
    drawSearchBar();
    if (typing) { drawKeyboard(); return; }
    drawBottomBar();
  },
  tap(x, y) {
    if (showRecents) {
      if (barHit(x, y) === 'right') { showRecents = false; return; }
      const q = recents[Math.floor((y - 64) / 44)]; if (y >= 64 && q) search(q);
      return;
    }
    if (typing) {
      if (y >= KB_Y) { const a = keyboardTap(x, y); if (a === 'return') search(); else if (a && a !== true) query = applyAction(query, a, { multiline: false }); }
      else if (y >= 20 && y < 64 && x >= 256) typing = false;
      else if (y >= 64) typing = false;
      return;
    }
    if (y >= 20 && y < 64) {
      if (x >= W - 52 && x < W - 8) { showRecents = true; return; }
      typing = true; resetKeyboard(false); return;
    }
    if (y >= BAR_Y) {
      if (x < 52) showAlert('Directions', 'Directions aren’t available in this simulator.');
      else if (x > W - 52) showAlert('Traffic', 'Traffic information isn’t available here.');
      else if (x >= SEG_X && x < SEG_X + SEG_W) mode = Math.floor((x - SEG_X) / (SEG_W / 3));
      return;
    }
    if (mode === 2) { const r = results[Math.floor((y - MAP_Y) / 46)]; if (r) { mode = 0; focus(r); zoom = 15; } return; }
    // Map: tap the callout, a pin, or double-tap to zoom in.
    const co = selected?._callout;
    if (co && x >= co.x && x <= co.x + co.w && y >= co.y && y <= co.y + co.h) { showAlert(selected.name, selected.full); return; }
    const hit = results.find(r => { const p = toScreen(r); return Math.abs(x - p.x) < 14 && y > p.y - 42 && y < p.y + 4; });
    if (hit) { selected = hit; dropAt = 0; return; }
    const now = performance.now();
    if (now - lastTap < 320 && zoom < 18) {   // double tap: zoom in on that spot
      const c = project(center, zoom); center = unproject(c.x + (x - W / 2), c.y + (y - MID_Y), zoom); zoom++; lastTap = 0; return;
    }
    lastTap = now;
  },
  // Drag pans. Zoom: double-tap (in), pinch or the mouse wheel (both ways), + / − keys.
  press(x, y) {
    if (showRecents || typing || mode === 2 || y < MAP_Y || y >= BAR_Y) return false;
    pan = { x, y, c: project(center, zoom) }; return true;
  },
  move(x, y) {
    if (!pan || pinch) return;
    center = unproject(pan.c.x - (x - pan.x), Math.max(0, Math.min(worldSize(zoom), pan.c.y - (y - pan.y))), zoom);
  },
  key(e) {
    if (!typing && (e.key === '-' || e.key === '=' || e.key === '+')) { zoomBy(e.key === '-' ? -1 : 1); return true; }
    const a = keyAction(e); if (!a) return false;
    typing = true; if (a === 'return') search(); else query = applyAction(query, a, { multiline: false });
    return true;
  },
};
