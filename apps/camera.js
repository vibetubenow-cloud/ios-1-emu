// Camera: live viewfinder from the device camera; the shutter saves to the Camera Roll.
// The firmware's closed iris covers the view until the camera is live, then opens; it snaps shut
// and open again for each photo. Turned sideways (rotate button), the controls move to a silver
// bar on the right, as on the original iPhone.
import { ui, W, H, fill, text, rr, gradient, playSound, showAlert, drawRecovered, recoveredImage } from '../ui.js';
import { addShot, rollImages } from './camera-roll.js';

let video = null, stream = null, status = 'idle', onOpenPhotos = null, liveAt = -1e9, shutterAt = -1e9;
const VIEW_H = 427, LW = H, LH = W, BAR_X = 420;   // landscape: 480 x 320, silver bar from x 420
const PL = 'System/Library/Frameworks/PhotoLibrary.framework/';
const IRIS = PL + 'cameraClosedIris.png';

export function setOpenPhotos(fn) { onOpenPhotos = fn; }

async function open() {
  status = 'starting'; liveAt = -1e9; shutterAt = -1e9;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false });
    if (status !== 'starting') { stream.getTracks().forEach(t => t.stop()); stream = null; return; }   // closed while asking
    video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play(); status = 'live'; liveAt = performance.now() + 150;
  } catch { if (status === 'starting') status = 'denied'; }
}
function close() { stream?.getTracks().forEach(t => t.stop()); stream = null; video = null; status = 'idle'; }

// How closed the iris is: 1 = shut, 0 = fully open.
function irisClosed(now) {
  if (status !== 'live') return 1;
  const ease = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const opening = 1 - ease((now - liveAt) / 550);
  const s = now - shutterAt, snap = s < 0 ? 0 : s < 110 ? s / 110 : s < 560 ? 1 - ease((s - 110) / 450) : 0;
  return Math.max(opening, snap);
}
// The iris over a w x h view: blades spin outward and fade as it opens.
function drawIris(c, w, h, k) {
  if (k <= 0) return;
  const im = recoveredImage(IRIS);
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
  if (!im) { c.fillStyle = 'rgba(30,30,30,' + k + ')'; c.fillRect(0, 0, w, h); c.restore(); return; }
  const open = 1 - k, s = Math.max(w / 320, h / VIEW_H) * (1 + open * 1.8);
  c.globalAlpha = Math.min(1, k * 1.6);
  c.translate(w / 2, h / 2); c.rotate(open * .9);
  c.drawImage(im, 0, 0, 320, VIEW_H, -160 * s, -VIEW_H / 2 * s, 320 * s, VIEW_H * s);
  c.restore();
}
function drawFrame(c, w, h) {
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.max(w / vw, h / vh);
  const dw = vw * s, dh = vh * s; c.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
}
function drawView(c, w, h, now) {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  if (status === 'live' && video?.videoWidth) drawFrame(c, w, h);
  drawIris(c, w, h, irisClosed(now));
  if (status === 'denied') text('Camera unavailable', w / 2, h / 2, 15, '#bbb', 'center', '700');
}
function lastThumb(c, x, y, s) {
  const last = rollImages()[0];
  rr(x, y, s, s, 4, '#222', '#888');
  if (last?.complete && last.naturalWidth) c.drawImage(last, x + 2, y + 2, s - 4, s - 4);
}

function drawPortrait(now) {
  const c = ui.ctx;
  fill('#000');
  c.save(); c.translate(0, 20); drawView(c, W, VIEW_H - 20, now); c.restore();
  fill(gradient(VIEW_H, H, [[0, '#5d5d5d'], [.5, '#2b2b2b'], [1, '#111']]), 0, VIEW_H, W, H - VIEW_H);
  lastThumb(c, 12, VIEW_H + 9, 36);
  drawRecovered(PL + 'camera.png', 110, VIEW_H + 7, 100, 41);
}
function drawLandscape(now) {
  ui.landscape = true;   // no status bar across the turned screen
  const c = ui.ctx;
  c.save(); c.translate(W, 0); c.rotate(Math.PI / 2);
  drawView(c, BAR_X, LH, now);
  c.fillStyle = gradient(0, LH, [[0, '#eef0f3'], [.5, '#c9ced6'], [1, '#aeb4bd']]); c.fillRect(BAR_X, 0, LW - BAR_X, LH);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(BAR_X, 0, 1, LH);
  // the tall capsule shutter button
  c.beginPath(); c.roundRect(BAR_X + 9, 105, 42, 110, 21); c.fillStyle = gradient(105, 215, [[0, '#ffffff'], [1, '#d6dbe2']]); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1; c.stroke();
  const cam = recoveredImage(PL + 'CameraIcon.png');
  if (cam) c.drawImage(cam, BAR_X + 30 - cam.width / 2, 160 - cam.height / 2);
  // Camera Roll: two stacked frames
  c.strokeStyle = '#555'; c.lineWidth = 1.5;
  c.strokeRect(BAR_X + 20, 283, 18, 14); c.strokeRect(BAR_X + 24, 279, 18, 14);
  c.restore();
}
function draw() {
  const now = performance.now();
  if (ui.rotated) drawLandscape(now); else drawPortrait(now);
}

function shoot() {
  if (status !== 'live' || !video?.videoWidth) { showAlert('Camera', 'Allow camera access in your browser to take photos.'); return; }
  if (performance.now() - shutterAt < 560) return;
  playSound('photoShutter', { volume: .5 }); shutterAt = performance.now();
  const land = ui.rotated, cv = document.createElement('canvas'); cv.width = land ? 480 : 320; cv.height = land ? 320 : 480;
  drawFrame(cv.getContext('2d'), cv.width, cv.height);
  addShot(cv.toDataURL('image/jpeg', .72));
}
function tap(x, y) {
  if (ui.rotated) {
    const lx = y, ly = W - x;   // screen point -> landscape point
    if (lx < BAR_X) return;
    if (ly >= 95 && ly <= 225) shoot();
    else if (ly > 255) onOpenPhotos?.();
    return;
  }
  if (y >= VIEW_H) {
    if (x > 100 && x < 220) shoot();
    else if (x < 60) onOpenPhotos?.();
  }
}

export default { open, close, draw, tap, landscape: true };
