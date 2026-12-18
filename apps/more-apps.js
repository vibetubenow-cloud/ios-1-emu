// Stocks and Weather. (Maps is in maps.js.)
import { ui, HELV, W, H, fill, text, line, rr, topBar, barHit, tabBar, tabHit, gradient, glyph } from '../ui.js';
import { packedImage } from '../packs.js';


// ---------------- Stocks ----------------
const STOCKS = [['AAPL', 125.09, 1.32], ['GOOG', 522.70, -3.12], ['YHOO', 27.65, .21], ['^DJI', 13639.48, 51.08], ['^IXIC', 2639.16, -7.45]];
let stockSel = 0, stockRange = 2;
const RANGES = ['1d', '1w', '1m', '3m', '6m', '1y', '2y'];
function series(sym, range) { let s = 0; for (const ch of sym + range) s = (s * 31 + ch.charCodeAt(0)) % 9973; const out = []; let v = 50; for (let i = 0; i < 40; i++) { s = (s * 1103 + 12345) % 9973; v += (s / 9973 - .48) * 9; out.push(v); } return out; }
export const stocks = {
  draw() {
    fill('#000');
    STOCKS.forEach(([sym, price, chg], i) => {
      const y = 24 + i * 46;
      rr(6, y, W - 12, 42, 8, i === stockSel ? gradient(y, y + 42, [[0, '#7c9dd6'], [1, '#2f5bb4']]) : gradient(y, y + 42, [[0, '#4a4a4a'], [1, '#262626']]));
      text(sym, 18, y + 21, 18, '#fff', 'left', '700');
      text(price.toLocaleString('en-US', { minimumFractionDigits: 2 }), 200, y + 21, 18, '#fff', 'right', '700');
      rr(214, y + 7, 92, 28, 6, chg >= 0 ? gradient(y + 7, y + 35, [[0, '#8de08d'], [1, '#2a9a2a']]) : gradient(y + 7, y + 35, [[0, '#f08a85'], [1, '#c02a22']]));
      text((chg >= 0 ? '+' : '') + chg.toFixed(2), 260, y + 21, 15, '#fff', 'center', '700');
    });
    const top = 262, c = ui.ctx;
    rr(6, top, W - 12, 210, 8, gradient(top, top + 210, [[0, '#f7f7f7'], [1, '#cfcfcf']]));
    RANGES.forEach((r, i) => text(r, 30 + i * 44, top + 18, 13, i === stockRange ? '#1f5ad1' : '#777', 'center', '700'));
    const d = series(STOCKS[stockSel][0], RANGES[stockRange]), mn = Math.min(...d), mx = Math.max(...d);
    c.beginPath(); d.forEach((v, i) => { const x = 20 + i * (280 / 39), y = top + 190 - (v - mn) / (mx - mn || 1) * 140; i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.strokeStyle = '#1f5ad1'; c.lineWidth = 2; c.stroke();
    text(STOCKS[stockSel][0], 20, top + 40, 13, '#333', 'left', '700');
  },
  tap(x, y) {
    if (y >= 24 && y < 24 + STOCKS.length * 46) stockSel = Math.floor((y - 24) / 46);
    else if (y >= 262 && y < 295) stockRange = Math.max(0, Math.min(6, Math.floor((x - 8) / 44)));
  },
};

// ---------------- Weather (live data from Open-Meteo) ----------------
const CITIES = [['Cupertino', 37.32, -122.03], ['New York', 40.71, -74.01], ['London', 51.51, -.13], ['Tokyo', 35.68, 139.69]];
const wx = {}; let wxIndex = 0;
// Original Weather.app artwork from the iPhone OS 1.0 firmware.
const WX_DIR = 'Applications/Weather.app/';
const wxArt = {};
function wxImg(name) {
  if (!(name in wxArt)) wxArt[name] = packedImage(WX_DIR + name + '.png');
  const im = wxArt[name]; return im.complete && im.naturalWidth ? im : null;
}
// WMO weather code -> [big image, mini image]
function wxArtFor(c, isDay = 1) {
  if (c === 0) return [isDay ? 'sun' : 'moon', 'mini-sun'];
  if (c <= 2) return [isDay ? 'partlycloudy' : 'partlycomboclouds', 'mini-suncloud'];
  if (c === 3) return ['clouds', 'mini-clouds'];
  if (c <= 48) return ['fog', 'mini-fog'];
  if (c <= 57) return ['rain&clouds', 'mini-cloudrain'];
  if (c === 66 || c === 67) return ['ice', 'mini-ice'];
  if (c <= 65) return ['rain', 'mini-rain'];
  if (c === 77) return ['flurries', 'mini-flurries'];
  if (c <= 75) return ['snow', 'mini-snow'];
  if (c <= 82) return [isDay ? 'rain&sun' : 'rain', 'mini-sunrain'];
  if (c <= 86) return ['flurries', 'mini-flurries'];
  if (c === 96 || c === 99) return ['hail', 'mini-hail'];
  return ['lightening', 'mini-lightening'];
}
const DESC = c => c === 0 ? 'Sunny' : c <= 3 ? 'Partly Cloudy' : c <= 48 ? 'Cloudy' : c <= 67 || (c >= 80 && c <= 82) ? 'Rain' : c <= 77 || c >= 85 && c <= 86 ? 'Snow' : 'Thunderstorms';
function loadWeather(i) {
  const [, lat, lon] = CITIES[i];
  if (wx[i] === 'loading' || (wx[i]?.current && Date.now() - wx[i].at < 10 * 60e3)) return;   // refresh after 10 minutes
  if (!wx[i]?.current) wx[i] = 'loading';
  fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,weather_code&temperature_unit=fahrenheit&timezone=auto&forecast_days=6`)
    .then(r => r.json()).then(d => { if (d?.current) { d.at = Date.now(); wx[i] = d; } else if (!wx[i]?.current) wx[i] = 'error'; }).catch(() => { if (!wx[i]?.current) wx[i] = 'error'; });
}
// Draws an image scaled to fit (never up) inside a box centred on cx, cy.
function fitImg(im, cx, cy, maxW, maxH) {
  const k = Math.min(1, maxW / im.width, maxH / im.height), w = im.width * k, h = im.height * k;
  ui.ctx.drawImage(im, cx - w / 2, cy - h / 2, w, h);
}
const CARD_X = 16, CARD_Y = 52, ROW_Y = 116, ROW_H = 38;
export const weather = {
  open() { CITIES.forEach((_, i) => loadWeather(i)); },
  draw() {
    const c = ui.ctx, d = wx[wxIndex], day = d?.current ? d.current.is_day : 1;
    fill('#000');
    const card = wxImg(day ? 'weather_day_bkgd' : 'weather_night_bkgd');
    if (card) c.drawImage(card, CARD_X, CARD_Y);
    if (!d?.current) text(d === 'error' ? 'Weather unavailable' : 'Loading…', 160, CARD_Y + 200, 16, '#fff', 'center', '700');
    else {
      const [big] = wxArtFor(d.current.weather_code, day), bim = wxImg(big);
      if (bim) fitImg(bim, CARD_X + 72, CARD_Y + 50, 150, 104);
      c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowOffsetY = -1;
      text(CITIES[wxIndex][0], CARD_X + 12, CARD_Y + 96, 20, '#fff', 'left', '700', 150);
      c.font = '58px ' + HELV; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.fillText(String(Math.round(d.current.temperature_2m)), CARD_X + 262, CARD_Y + 72);
      c.restore();
      const deg = wxImg('degree'); if (deg) c.drawImage(deg, CARD_X + 264, CARD_Y + 52);
      d.daily.time.slice(0, 6).forEach((t, i) => {
        const y = CARD_Y + ROW_Y + i * ROW_H + ROW_H / 2;
        const name = i === 0 ? 'Today' : new Date(t + 'T12:00').toLocaleDateString('en-US', { weekday: 'long' });
        text(name, CARD_X + 12, y, 17, '#fff', 'left', '700');
        const mini = wxImg(wxArtFor(d.daily.weather_code[i], 1)[1]); if (mini) c.drawImage(mini, CARD_X + 140, y - 18, 40, 36);
        text(Math.round(d.daily.temperature_2m_max[i]) + '°', CARD_X + 236, y, 17, '#fff', 'right', '700');
        text(Math.round(d.daily.temperature_2m_min[i]) + '°', CARD_X + 276, y, 17, 'rgba(255,255,255,.55)', 'right', '700');
      });
    }
    const yahoo = wxImg('yahoo'); if (yahoo) c.drawImage(yahoo, CARD_X + 10, CARD_Y + 345, 159 * .62, 48 * .62);
    CITIES.forEach((_, i) => { c.beginPath(); c.arc(160 - (CITIES.length - 1) * 6 + i * 12, 450, 3, 0, Math.PI * 2); c.fillStyle = i === wxIndex ? '#fff' : 'rgba(255,255,255,.35)'; c.fill(); });
  },
  tap(x) { wxIndex = (wxIndex + (x < 160 ? -1 : 1) + CITIES.length) % CITIES.length; loadWeather(wxIndex); },
};
