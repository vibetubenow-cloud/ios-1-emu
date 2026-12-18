// Photos: Camera Roll (photos from Camera, videos from Talking Tom) and the firmware's Photo Library (wallpapers).
import { ui, W, H, art, fill, text, line, topBar, barHit, gradient, rr, showAlert, glyph, drawRecovered, load, save } from '../ui.js';
import { showSheet } from '../sheet.js';
import { wallpapers } from './settings.js';
import { rollImages, deleteShot } from './camera-roll.js';
import { rollVideos, posterOf, videoUrl, deleteVideo, durationText, exportVideo } from './video-roll.js';

let wallIds = [], view = 'albums', album = 0, index = 0, scroll = 0, chrome = true;
let slideshow = null;   // { at, prev, fadeAt } while the slideshow plays
const SLIDE_MS = 3000, FADE_MS = 600;
export function setWallpapers(ids) { wallIds = ids; }
// Items: { im } for a photo, { im: poster, video } for a video. Videos come first (they're the newest).
const albums = () => [
  { name: 'Camera Roll', items: [...rollVideos().map(v => ({ im: posterOf(v), video: v })), ...rollImages().map(im => ({ im, key: 'photo:' + im.src }))] },
  { name: 'Photo Library', items: wallIds.filter(id => art['wall' + id]).map(id => ({ im: art['wall' + id], key: 'wall' + id })) },
];
const TILE = 75, GAP = 4;

// The <video> for the item on screen.
let player = null;   // { v, el }
function playerFor(v) {
  if (player?.v === v) return player.el;
  stopPlayer();
  const el = document.createElement('video');
  el.src = videoUrl(v);
  el.playsInline = true;
  el.preload = 'auto';
  el.addEventListener('ended', () => { el.currentTime = 0; chrome = true; });
  player = { v, el };
  return el;
}
function stopPlayer() {
  if (!player) return;
  player.el.pause();
  player.el.removeAttribute('src');
  player.el.load();
  player = null;
}

function open(target) { stopPlayer(); slideshow = null; view = 'albums'; scroll = 0; if (target === 'roll') { album = 0; view = 'grid'; } }
function close() { stopPlayer(); slideshow = null; }

// A photo as a JPEG data URL, at most w x h (for mail attachments and contact pictures).
function photoData(im, w, h, crop = false) {
  const s = crop ? Math.max(w / im.naturalWidth, h / im.naturalHeight) : Math.min(1, w / im.naturalWidth, h / im.naturalHeight);
  const cv = document.createElement('canvas');
  cv.width = crop ? w : Math.round(im.naturalWidth * s); cv.height = crop ? h : Math.round(im.naturalHeight * s);
  cv.getContext('2d').drawImage(im, (cv.width - im.naturalWidth * s) / 2, (cv.height - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
  return cv.toDataURL('image/jpeg', .8);
}
// The action button: Use As Wallpaper / Email Photo / Assign To Contact.
function photoActions(item) {
  showSheet({ buttons: ['Use As Wallpaper', 'Email Photo', 'Assign To Contact'] }, b => {
    if (b === 'Use As Wallpaper') {
      showSheet({ buttons: ['Set Lock Screen', 'Set Home Screen', 'Set Both'] }, w => {
        if (!w) return;
        wallpapers().use(item.key, w === 'Set Lock Screen' ? 'lock' : w === 'Set Home Screen' ? 'home' : 'both');
        showAlert('Wallpaper Set', w === 'Set Both' ? 'This photo is now your lock screen and Home Screen wallpaper.' : 'This photo is now your ' + (w === 'Set Lock Screen' ? 'lock screen' : 'Home Screen') + ' wallpaper.');
      });
    } else if (b === 'Email Photo') {
      ui.launch('Mail', { compose: { subject: 'Photo', attachment: photoData(item.im, 640, 640) } });
    } else if (b === 'Assign To Contact') {
      if (!load('contacts', []).length) { showAlert('No Contacts', 'Add a contact in Phone › Contacts first.'); return; }
      picking = item; view = 'contacts';
    }
  });
}
let picking = null;   // the photo being assigned to a contact
function drawContactPicker() {
  fill('#fff'); topBar('All Contacts', { right: 'Cancel' });
  load('contacts', []).slice(0, 9).forEach((ct, i) => {
    const y = 64 + i * 46;
    text(ct.name, 14, y + 23, 17, '#000', 'left', '700', 220);
    text(ct.number, W - 14, y + 23, 13, '#385487', 'right', '700');
    line(0, y + 45.5, W, y + 45.5, '#d9d9d9');
  });
}
function pickContact(x, y) {
  if (barHit(x, y) === 'right') { picking = null; view = 'photo'; return; }
  const list = load('contacts', []), ct = list[Math.floor((y - 64) / 46)];
  if (y < 64 || !ct) return;
  ct.photo = photoData(picking.im, 96, 96, true); save('contacts', list);
  picking = null; view = 'photo';
  showAlert('Photo Assigned', 'This photo now shows when you call ' + ct.name + '.');
}
function fitted(im, x, y, w, h) {
  const c = ui.ctx; if (!im || !im.complete || !im.naturalWidth) { fill('#333', x, y, w, h); return; }
  const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / s, sh = h / s;
  c.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
// A small movie camera, as on the Camera Roll's video thumbnails.
function camGlyph(x, y, s = 1, color = '#fff') {
  const c = ui.ctx; c.save(); c.fillStyle = color;
  c.fillRect(x, y - 3 * s, 8 * s, 6 * s);
  c.beginPath(); c.moveTo(x + 8 * s, y); c.lineTo(x + 12 * s, y - 3 * s); c.lineTo(x + 12 * s, y + 3 * s); c.closePath(); c.fill();
  c.restore();
}
function thumb(item, x, y, w, h) {
  fitted(item?.im, x, y, w, h);
  if (!item?.video) return;
  fill('rgba(0,0,0,.6)', x, y + h - 15, w, 15);
  camGlyph(x + 4, y + h - 7.5);
  text(durationText(item.video.duration), x + w - 4, y + h - 7, 10, '#fff', 'right', '700');
}
function countLabel(items) {
  const v = items.filter(i => i.video).length, p = items.length - v;
  if (!items.length) return 'No Photos';
  const parts = [];
  if (p) parts.push(p + (p === 1 ? ' Photo' : ' Photos'));
  if (v) parts.push(v + (v === 1 ? ' Video' : ' Videos'));
  return parts.join(', ');
}
// Share box with an arrow out of it.
function shareGlyph(x, y) {
  const c = ui.ctx; c.save(); c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 2; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 5, y - 4); c.lineTo(x - 9, y - 4); c.lineTo(x - 9, y + 9); c.lineTo(x + 9, y + 9); c.lineTo(x + 9, y - 4); c.lineTo(x + 5, y - 4); c.stroke();
  c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x, y - 9); c.stroke();
  c.beginPath(); c.moveTo(x - 5, y - 5); c.lineTo(x, y - 11); c.lineTo(x + 5, y - 5); c.closePath(); c.fill();
  c.restore();
}

function draw() {
  const c = ui.ctx, list = albums();
  if (view === 'contacts') { drawContactPicker(); return; }
  if (view === 'albums') {
    fill('#fff'); topBar('Photo Albums');
    list.forEach((a, i) => {
      const y = 64 + i * 60; fitted(a.items[0]?.im, 6, y + 5, 50, 50);
      text(a.name, 68, y + 30, 18, '#000', 'left', '700'); text('(' + a.items.length + ')', 68 + (i ? 120 : 110), y + 30, 16, '#777');
      text('›', W - 12, y + 30, 26, '#9a9a9a', 'right', '300'); line(0, y + 59.5, W, y + 59.5, '#d9d9d9');
    });
    return;
  }
  const a = list[album];
  if (view === 'grid') {
    fill('#fff');
    const rows = Math.ceil(a.items.length / 4), contentH = rows * (TILE + GAP) + GAP + 40;
    scroll = Math.max(0, Math.min(scroll, Math.max(0, contentH - (H - 64))));
    c.save(); c.beginPath(); c.rect(0, 64, W, H - 64); c.clip();
    a.items.forEach((item, i) => thumb(item, GAP + (i % 4) * (TILE + GAP), 64 + GAP + Math.floor(i / 4) * (TILE + GAP) - scroll, TILE, TILE));
    text(countLabel(a.items), 160, 64 + rows * (TILE + GAP) + 24 - scroll + (a.items.length ? 0 : 80), 16, '#777', 'center', '700');
    c.restore();
    topBar(a.name, { left: '‹ Photo Albums' }); return;
  }
  fill('#000');
  const item = a.items[index];
  if (!item) { view = 'grid'; return; }
  if (item.video) {
    const el = playerFor(item.video);
    const src = el.readyState >= 2 && el.videoWidth ? el : item.im;
    const iw = src === el ? el.videoWidth : src?.naturalWidth, ih = src === el ? el.videoHeight : src?.naturalHeight;
    if (iw && (src === el || src.complete)) { const s = Math.min(W / iw, H / ih); c.drawImage(src, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s); }
    if (el.paused) {
      c.save(); c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(160, 240, 30, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.stroke(); c.restore();
      glyph('play', 163, 240, 28, '#fff');
    }
  } else {
    stopPlayer();
    fitWhole(item.im, 1);
  }
  if (slideshow) {
    const now = performance.now(), prev = a.items[slideshow.prev];
    const f = (now - slideshow.fadeAt) / FADE_MS;
    if (prev && f < 1) fitWhole(prev.im, 1 - f);
    if (now - slideshow.at > SLIDE_MS && a.items.length > 1) { slideshow = { at: now, prev: index, fadeAt: now }; index = (index + 1) % a.items.length; }
  }
  if (chrome) {
    const SS = 'Applications/MobileSlideShow.app/';
    c.save(); c.globalAlpha = .85; topBar((index + 1) + ' of ' + a.items.length, { left: '‹ ' + a.name }); c.restore();
    fill('rgba(0,0,0,.55)', 0, H - 44, W, 44);
    if (item.video) shareGlyph(30, H - 22); else drawRecovered(SS + 'action.png', 30 - 11, H - 31.5);
    drawRecovered(SS + 'left.png', 100 - 11.5, H - 31.5);
    drawRecovered(SS + 'play.png', 160 - 11.5, H - 31.5);
    drawRecovered(SS + 'right.png', 220 - 11.5, H - 31.5);
    if (album === 0) glyph('trash', 290, H - 22, 18, '#fff');
  }
}

function fitWhole(im, alpha) {
  if (!im?.complete || !im.naturalWidth) return;
  const c = ui.ctx, s = Math.min(W / im.naturalWidth, H / im.naturalHeight);
  if (alpha < 1) { c.save(); c.globalAlpha = alpha; fill('#000'); }
  c.drawImage(im, (W - im.naturalWidth * s) / 2, (H - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
  if (alpha < 1) c.restore();
}
function step(a, d) { stopPlayer(); index = (index + d + a.items.length) % a.items.length; }
function remove(item) {
  const isVideo = !!item.video;
  showAlert(isVideo ? 'Delete Video' : 'Delete Photo', isVideo ? 'Delete this video?' : 'Delete this photo?', ['Cancel', 'Delete'], b => {
    if (b !== 'Delete') return;
    if (isVideo) { stopPlayer(); deleteVideo(item.video); }
    else deleteShot(index - rollVideos().length);
    const n = albums()[0].items.length;
    if (!n) view = 'grid'; else index = Math.min(index, n - 1);
  });
}

function tap(x, y) {
  const hit = barHit(x, y), list = albums();
  if (view === 'contacts') { pickContact(x, y); return; }
  if (view === 'albums') { const i = Math.floor((y - 64) / 60); if (y >= 64 && list[i]) { album = i; view = 'grid'; scroll = 0; } return; }
  const a = list[album];
  if (view === 'grid') {
    if (hit === 'left') { view = 'albums'; return; }
    if (y < 64) return;
    const i = Math.floor((y - 64 - GAP + scroll) / (TILE + GAP)) * 4 + Math.min(3, Math.floor((x - GAP / 2) / (TILE + GAP)));
    if (a.items[i]) { index = i; view = 'photo'; chrome = true; }
    return;
  }
  const item = a.items[index];
  if (slideshow) { slideshow = null; chrome = true; return; }   // any tap stops the slideshow
  if (chrome && hit === 'left') { stopPlayer(); view = 'grid'; return; }
  if (chrome && y >= H - 44) {
    if (x < 65) { if (item?.video) exportVideo(item.video); else if (item) photoActions(item); }
    else if (x < 130) step(a, -1);
    else if (x < 190) { stopPlayer(); slideshow = { at: performance.now(), prev: -1, fadeAt: 0 }; chrome = false; }
    else if (x < 255) step(a, 1);
    else if (album === 0 && item) remove(item);
    return;
  }
  if (item?.video && Math.hypot(x - 160, y - 240) < 60) {   // the play button
    const el = playerFor(item.video);
    if (el.paused) { el.play().catch(() => {}); chrome = false; } else { el.pause(); chrome = true; }
    return;
  }
  if (x < 80) step(a, -1);
  else if (x > W - 80) step(a, 1);
  else chrome = !chrome;
}
function drag(dy) { if (view === 'grid') scroll -= dy; }

export default { open, close, draw, tap, drag };
