// iPod: plays the 24 tones recovered from the firmware, with Now Playing controls.
import { ui, W, H, base, fill, text, line, rr, topBar, barHit, tabBar, tabHit, gradient, glyph } from '../ui.js';
import { RINGTONES } from './ringtones.js';

const TABS = ['Playlists', 'Artists', 'Songs', 'Videos'];
const songs = [...RINGTONES].sort((a, b) => a.name.localeCompare(b.name));
const audio = new Audio(); audio.preload = 'none';
let tab = 2, view = 'tab', sub = null, now = -1, scroll = 0;
audio.addEventListener('ended', () => next(1));

export const isPlaying = () => !audio.paused;
function play(i) { now = (i + songs.length) % songs.length; audio.src = base + songs[now].path; audio.volume = .6; audio.play().catch(() => {}); view = 'now'; }
function next(d) { if (now >= 0) play(now + d); }
function toggle() { if (now < 0) return; if (audio.paused) audio.play().catch(() => {}); else audio.pause(); }
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function songList(top) {
  const c = ui.ctx; c.save(); c.beginPath(); c.rect(0, top, W, 431 - top); c.clip();
  scroll = Math.max(0, Math.min(scroll, songs.length * 44 - (431 - top)));
  songs.forEach((s, i) => {
    const y = top + i * 44 - scroll; if (y < top - 44 || y > 431) return;
    fill(i === now ? '#e6efff' : '#fff', 0, y, W, 44);
    text(s.name, 14, y + 15, 17, '#000', 'left', '700'); text('iPhone', 14, y + 33, 12, '#777');
    if (i === now) glyph(audio.paused ? 'pause' : 'play', W - 22, y + 22, 13, '#2c6bd8');
    line(0, y + 43.5, W, y + 43.5, '#ddd');
  });
  c.restore();
}
function draw() {
  if (view === 'now' && now >= 0) {
    fill('#000'); topBar('Now Playing', { left: '‹ Back' });
    const c = ui.ctx, y = 76;
    rr(30, y, 260, 230, 4, gradient(y, y + 230, [[0, '#3c4a63'], [1, '#0c1018']]));
    text('♫', 160, y + 112, 110, 'rgba(255,255,255,.75)', 'center');
    text(songs[now].name, 160, 330, 19, '#fff', 'center', '700'); text('iPhone · Ringtones', 160, 352, 13, '#aaa', 'center');
    const d = audio.duration || 0, t = audio.currentTime || 0;
    rr(40, 372, 240, 6, 3, '#444'); rr(40, 372, d ? 240 * t / d : 0, 6, 3, '#9fc3ff');
    text(fmt(t), 34, 375, 11, '#aaa', 'right'); text(d ? '-' + fmt(d - t) : '', 286, 375, 11, '#aaa');
    fill(gradient(392, H, [[0, '#3a3a3a'], [1, '#000']]), 0, 392, W, H - 392);
    glyph('prev', 70, 436, 26, '#fff');
    glyph(audio.paused ? 'play' : 'pause', 160, 436, 30, '#fff');
    glyph('next', 250, 436, 26, '#fff');
    return;
  }
  fill('#fff');
  if (sub) { topBar(sub, { left: '‹ ' + TABS[tab], right: now >= 0 ? 'Now Playing' : null }); songList(64); }
  else if (tab === 2) { topBar('Songs', { right: now >= 0 ? 'Now Playing' : null }); songList(64); }
  else if (tab === 0 || tab === 1) {
    topBar(TABS[tab], { right: now >= 0 ? 'Now Playing' : null });
    const label = tab === 0 ? 'Ringtones' : 'iPhone';
    text(label, 14, 86, 18, '#000', 'left', '700'); text(songs.length + ' songs', W - 30, 86, 13, '#777', 'right'); text('›', W - 12, 86, 26, '#9a9a9a', 'right', '300'); line(0, 108.5, W, 108.5, '#ddd');
  } else { topBar('Videos'); text('No Videos', 160, 200, 17, '#999', 'center', '700'); }
  tabBar(TABS, tab);
}
function tap(x, y) {
  const hit = barHit(x, y);
  if (view === 'now') {
    if (hit === 'left') { view = 'tab'; return; }
    if (y > 400) { if (x < 115) next(-1); else if (x > 205) next(1); else toggle(); }
    return;
  }
  const t = tabHit(x, y, 4); if (t >= 0) { tab = t; sub = null; scroll = 0; return; }
  if (hit === 'right' && now >= 0) { view = 'now'; return; }
  if (sub && hit === 'left') { sub = null; return; }
  if ((tab === 0 || tab === 1) && !sub) { if (y >= 64 && y < 109) { sub = tab === 0 ? 'Ringtones' : 'iPhone'; scroll = 0; } return; }
  if (sub || tab === 2) { const i = Math.floor((y - 64 + scroll) / 44); if (y >= 64 && songs[i]) play(i); }
}
function drag(dy) { scroll -= dy; }

// Leaving iPod stops the music.
export default { open() { view = 'tab'; }, close() { audio.pause(); }, draw, tap, drag };
